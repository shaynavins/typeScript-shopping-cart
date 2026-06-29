import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import pg from 'pg';

export interface CartItem {
  id: string;
  quantity: number;
  productId: string;
}

export interface Product {
  id: string;
  title: string;
  price: number;
}

const { Pool } = pg;
const app: Express = express();
const PORT = Number(process.env.PORT || 3001);
const DATABASE_URL = process.env.DATABASE_URL;
const API_BEARER_TOKEN = process.env.API_BEARER_TOKEN;
const LYNQ_JWT_SECRET = process.env.LYNQ_JWT_SECRET;
const CORS_ORIGINS = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173,http://localhost:5179,http://127.0.0.1:5179')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const RATE_LIMIT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000);
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 120);
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

if (!DATABASE_URL && process.env.NODE_ENV !== 'test') {
  throw new Error('DATABASE_URL is required. Copy .env.example to .env and set it to your Lynq database URL.');
}

const pool = new Pool(DATABASE_URL ? { connectionString: DATABASE_URL } : undefined);

class HttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    void handler(req, res, next).catch(next);
  };
}

app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.locals.requestId = crypto.randomUUID();
  res.setHeader('X-Request-Id', res.locals.requestId);
  next();
});
app.use((req, res, next) => {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const bucket = rateLimitBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    next();
    return;
  }
  if (bucket.count >= RATE_LIMIT_MAX) {
    res.status(429).json({ error: 'Rate limit exceeded', requestId: res.locals.requestId });
    return;
  }
  bucket.count += 1;
  next();
});
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && CORS_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});
app.use((req, res, next) => {
  if (!API_BEARER_TOKEN) {
    next();
    return;
  }
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (token !== API_BEARER_TOKEN) {
    res.status(401).json({ error: 'Unauthorized', requestId: res.locals.requestId });
    return;
  }
  next();
});

function base64UrlDecode(value: string): Buffer {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - normalized.length % 4) % 4), '=');
  return Buffer.from(padded, 'base64');
}

function base64UrlEncode(value: Buffer): string {
  return value.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function verifyJwt(token: string): Record<string, unknown> | null {
  if (!LYNQ_JWT_SECRET) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  try {
    const [header, payload, signature] = parts;
    const decodedHeader = JSON.parse(base64UrlDecode(header).toString('utf-8')) as { alg?: string };
    if (decodedHeader.alg !== 'HS256') {
      return null;
    }
    const expected = base64UrlEncode(
      crypto.createHmac('sha256', LYNQ_JWT_SECRET).update(`${header}.${payload}`).digest()
    );
    if (
      signature.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    ) {
      return null;
    }
    const claims = JSON.parse(base64UrlDecode(payload).toString('utf-8')) as Record<string, unknown>;
    if (typeof claims.exp === 'number' && claims.exp * 1000 < Date.now()) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

function getAuthenticatedUserId(req: Request): string | null {
  const userId = (req as any).user?.id;
  return typeof userId === 'string' && userId.length > 0 ? userId : null;
}

function redactValue(value: string): string {
  return value
    .replace(/postgres(?:ql)?:\/\/[^\s'"<>]+/gi, '[REDACTED_DATABASE_URL]')
    .replace(/(bearer\s+)[a-z0-9._~+\/-]+=*/gi, '$1[REDACTED_TOKEN]')
    .replace(/((?:api[_-]?key|token|secret|password|database[_-]?url)=)[^\s&]+/gi, '$1[REDACTED]');
}

function sanitizeForLog(value: unknown): unknown {
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactValue(value.message),
      stack: value.stack ? redactValue(value.stack) : undefined,
    };
  }
  if (typeof value === 'string') {
    return redactValue(value);
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeForLog);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        /token|secret|password|api[_-]?key|database[_-]?url/i.test(key) ? '[REDACTED]' : sanitizeForLog(entry),
      ])
    );
  }
  return value;
}

// JWT middleware: verify Lynq session token if configured and present.
app.use((_req: Request, _res: Response, next: NextFunction) => {
  const token = _req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (token) {
    const claims = verifyJwt(token);
    if (claims) {
      const userId = claims.sub || claims.userId || claims.id;
      if (typeof userId === 'string' && userId.length > 0) {
        (_req as any).user = { id: userId };
      }
    }
  }
  next();
});

app.get('/health', async (_req: Request, res: Response) => {
  if (!DATABASE_URL && process.env.NODE_ENV === 'test') {
    res.json({ status: 'ok', service: 'lynq-generated-backend', databaseConfigured: false });
    return;
  }
  await pool.query('select 1');
  res.json({ status: 'ok', service: 'lynq-generated-backend', databaseConfigured: true });
});

function pickAllowed(input: unknown, allowedFields: string[]): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {};
  }
  const data: Record<string, unknown> = {};
  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(input, field)) {
      data[field] = (input as Record<string, unknown>)[field];
    }
  }
  return data;
}

function mapInputToColumns(
  input: unknown,
  fieldMap: Record<string, string>
): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {};
  }
  const source = input as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  for (const [apiField, columnName] of Object.entries(fieldMap)) {
    if (Object.prototype.hasOwnProperty.call(source, apiField)) {
      data[columnName] = source[apiField];
    }
  }
  return data;
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function removeInvalidUuidPrimaryKey(data: Record<string, unknown>, primaryKey: string): Record<string, unknown> {
  if (Object.prototype.hasOwnProperty.call(data, primaryKey) && !isUuid(data[primaryKey])) {
    const next = { ...data };
    delete next[primaryKey];
    return next;
  }
  return data;
}

async function insertRow(
  tableName: string,
  data: Record<string, unknown>,
  returningList = '*'
): Promise<Record<string, unknown>> {
  const columns = Object.keys(data);
  const values = Object.values(data);
  const quotedColumns = columns.map(quoteIdent).join(', ');
  const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
  try {
    const result = await pool.query(
      `INSERT INTO ${quoteIdent(tableName)} (${quotedColumns}) VALUES (${placeholders}) RETURNING ${returningList}`,
      values
    );
    return result.rows[0];
  } catch (error) {
    if (typeof error === 'object' && error && 'code' in error && error.code === '23505') {
      throw new HttpError(409, `${tableName} record already exists`);
    }
    throw error;
  }
}

async function updateRow(
  tableName: string,
  primaryKey: string,
  id: string,
  data: Record<string, unknown>,
  returningList = '*'
): Promise<Record<string, unknown> | null> {
  const columns = Object.keys(data);
  return updateRowWhere(
    tableName,
    data,
    `${quoteIdent(primaryKey)} = $${columns.length + 1}`,
    [id],
    returningList
  );
}

async function updateRowWhere(
  tableName: string,
  data: Record<string, unknown>,
  whereClause: string,
  whereParams: unknown[],
  returningList = '*'
): Promise<Record<string, unknown> | null> {
  const columns = Object.keys(data);
  const values = Object.values(data);
  const assignments = columns.map((column, index) => `${quoteIdent(column)} = $${index + 1}`).join(', ');
  const result = await pool.query(
    `UPDATE ${quoteIdent(tableName)} SET ${assignments} WHERE ${whereClause} RETURNING ${returningList}`,
    [...values, ...whereParams]
  );
  return result.rows[0] || null;
}

function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

// cart_items
app.get('/cart_items', asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, Math.floor(Number(req.query.page ?? 1)));
  const limit = Math.min(Math.max(1, Math.floor(Number(req.query.limit ?? 20))), 100);
  const userId = getAuthenticatedUserId(req);

  // Validate pagination parameters
  if (!isFinite(page) || !isFinite(limit)) {
    res.status(400).json({ error: 'Invalid pagination parameters' });
    return;
  }

  if (false && !userId) {
    res.status(401).json({ error: 'Authentication required', requestId: res.locals.requestId });
    return;
  }

  const offset = (page - 1) * limit;

  let whereClause = '';
  let whereParams: unknown[] = [];

  if (false && userId) {
    whereClause = 'WHERE "id" = $1';
    whereParams = [userId];
  }

  const result = await pool.query(
    `SELECT "id", "quantity", "product_id" AS "productId" FROM "cart_items" ${whereClause} ORDER BY "id" DESC LIMIT $${whereParams.length + 1} OFFSET $${whereParams.length + 2}`,
    [...whereParams, limit, offset]
  );

  const countResult = await pool.query(
    `SELECT COUNT(*)::int as count FROM "cart_items" ${whereClause}`,
    whereParams
  );
  const total = countResult.rows[0]?.count ?? 0;

  res.json({ data: result.rows, total, page, limit });
}));

app.post('/cart_items', asyncHandler(async (req: Request, res: Response) => {
  const fieldMap = {"id":"id","quantity":"quantity","productId":"product_id","product_id":"product_id"};
  const userId = getAuthenticatedUserId(req);
  if (false && !userId) {
    res.status(401).json({ error: 'Authentication required', requestId: res.locals.requestId });
    return;
  }
  let data = removeInvalidUuidPrimaryKey(mapInputToColumns(req.body, fieldMap), 'id');
  if (false && userId) {
    data['id'] = userId;
  }
  if (Object.keys(data).length === 0) {
    res.status(400).json({ error: 'No writable fields provided' });
    return;
  }
  const record = await insertRow('cart_items', data, '"id", "quantity", "product_id" AS "productId"');
  res.status(201).json(record);
}));

app.get('/cart_items/:id', asyncHandler(async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (false && !userId) {
    res.status(401).json({ error: 'Authentication required', requestId: res.locals.requestId });
    return;
  }
  let whereClause = `WHERE "id" = $1`;
  let whereParams: unknown[] = [req.params.id];

  if (false && userId) {
    whereClause = `WHERE "id" = $1 AND "id" = $2`;
    whereParams.push(userId);
  }

  const result = await pool.query(`SELECT "id", "quantity", "product_id" AS "productId" FROM "cart_items" ${whereClause}`, whereParams);
  if (result.rowCount === 0) {
    res.status(404).json({ error: 'cart_items record not found' });
    return;
  }
  res.json(result.rows[0]);
}));

app.put('/cart_items/:id', asyncHandler(async (req: Request, res: Response) => {
  const fieldMap = {"quantity":"quantity","productId":"product_id","product_id":"product_id"};
  const userId = getAuthenticatedUserId(req);
  if (false && !userId) {
    res.status(401).json({ error: 'Authentication required', requestId: res.locals.requestId });
    return;
  }
  const data = mapInputToColumns(req.body, fieldMap);
  if (Object.keys(data).length === 0) {
    res.status(400).json({ error: 'No writable fields provided' });
    return;
  }

  let whereClause = `"id" = $${Object.keys(data).length + 1}`;
  let whereParams: unknown[] = [req.params.id];

  if (false && userId) {
    whereClause = `"id" = $${Object.keys(data).length + 1} AND "id" = $${Object.keys(data).length + 2}`;
    whereParams.push(userId);
  }

  const record = await updateRowWhere('cart_items', data, whereClause, whereParams, '"id", "quantity", "product_id" AS "productId"');
  if (!record) {
    res.status(404).json({ error: 'cart_items record not found' });
    return;
  }

  res.json(record);
}));

app.delete('/cart_items/:id', asyncHandler(async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (false && !userId) {
    res.status(401).json({ error: 'Authentication required', requestId: res.locals.requestId });
    return;
  }
  let whereClause = `WHERE "id" = $1`;
  let whereParams: unknown[] = [req.params.id];

  if (false && userId) {
    whereClause = `WHERE "id" = $1 AND "id" = $2`;
    whereParams.push(userId);
  }

  const result = await pool.query(`DELETE FROM "cart_items" ${whereClause} RETURNING "id"`, whereParams);
  if (result.rowCount === 0) {
    res.status(404).json({ error: 'cart_items record not found' });
    return;
  }
  res.json({ success: true, id: result.rows[0]['id'] });
}));

// products
app.get('/products', asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, Math.floor(Number(req.query.page ?? 1)));
  const limit = Math.min(Math.max(1, Math.floor(Number(req.query.limit ?? 20))), 100);
  const userId = getAuthenticatedUserId(req);

  // Validate pagination parameters
  if (!isFinite(page) || !isFinite(limit)) {
    res.status(400).json({ error: 'Invalid pagination parameters' });
    return;
  }

  if (false && !userId) {
    res.status(401).json({ error: 'Authentication required', requestId: res.locals.requestId });
    return;
  }

  const offset = (page - 1) * limit;

  let whereClause = '';
  let whereParams: unknown[] = [];

  if (false && userId) {
    whereClause = 'WHERE "id" = $1';
    whereParams = [userId];
  }

  const result = await pool.query(
    `SELECT "id", "title", "price" FROM "products" ${whereClause} ORDER BY "id" DESC LIMIT $${whereParams.length + 1} OFFSET $${whereParams.length + 2}`,
    [...whereParams, limit, offset]
  );

  const countResult = await pool.query(
    `SELECT COUNT(*)::int as count FROM "products" ${whereClause}`,
    whereParams
  );
  const total = countResult.rows[0]?.count ?? 0;

  res.json({ data: result.rows, total, page, limit });
}));

app.post('/products', asyncHandler(async (req: Request, res: Response) => {
  const fieldMap = {"id":"id","title":"title","price":"price"};
  const userId = getAuthenticatedUserId(req);
  if (false && !userId) {
    res.status(401).json({ error: 'Authentication required', requestId: res.locals.requestId });
    return;
  }
  let data = removeInvalidUuidPrimaryKey(mapInputToColumns(req.body, fieldMap), 'id');
  if (false && userId) {
    data['id'] = userId;
  }
  if (Object.keys(data).length === 0) {
    res.status(400).json({ error: 'No writable fields provided' });
    return;
  }
  const record = await insertRow('products', data, '"id", "title", "price"');
  res.status(201).json(record);
}));

app.get('/products/:id', asyncHandler(async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (false && !userId) {
    res.status(401).json({ error: 'Authentication required', requestId: res.locals.requestId });
    return;
  }
  let whereClause = `WHERE "id" = $1`;
  let whereParams: unknown[] = [req.params.id];

  if (false && userId) {
    whereClause = `WHERE "id" = $1 AND "id" = $2`;
    whereParams.push(userId);
  }

  const result = await pool.query(`SELECT "id", "title", "price" FROM "products" ${whereClause}`, whereParams);
  if (result.rowCount === 0) {
    res.status(404).json({ error: 'products record not found' });
    return;
  }
  res.json(result.rows[0]);
}));

app.put('/products/:id', asyncHandler(async (req: Request, res: Response) => {
  const fieldMap = {"title":"title","price":"price"};
  const userId = getAuthenticatedUserId(req);
  if (false && !userId) {
    res.status(401).json({ error: 'Authentication required', requestId: res.locals.requestId });
    return;
  }
  const data = mapInputToColumns(req.body, fieldMap);
  if (Object.keys(data).length === 0) {
    res.status(400).json({ error: 'No writable fields provided' });
    return;
  }

  let whereClause = `"id" = $${Object.keys(data).length + 1}`;
  let whereParams: unknown[] = [req.params.id];

  if (false && userId) {
    whereClause = `"id" = $${Object.keys(data).length + 1} AND "id" = $${Object.keys(data).length + 2}`;
    whereParams.push(userId);
  }

  const record = await updateRowWhere('products', data, whereClause, whereParams, '"id", "title", "price"');
  if (!record) {
    res.status(404).json({ error: 'products record not found' });
    return;
  }

  res.json(record);
}));

app.delete('/products/:id', asyncHandler(async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (false && !userId) {
    res.status(401).json({ error: 'Authentication required', requestId: res.locals.requestId });
    return;
  }
  let whereClause = `WHERE "id" = $1`;
  let whereParams: unknown[] = [req.params.id];

  if (false && userId) {
    whereClause = `WHERE "id" = $1 AND "id" = $2`;
    whereParams.push(userId);
  }

  const result = await pool.query(`DELETE FROM "products" ${whereClause} RETURNING "id"`, whereParams);
  if (result.rowCount === 0) {
    res.status(404).json({ error: 'products record not found' });
    return;
  }
  res.json({ success: true, id: result.rows[0]['id'] });
}));


app.use((err: unknown, _req: Request, res: Response, _next: unknown) => {
  const requestId = res.locals.requestId || crypto.randomUUID();
  console.error({ requestId, err: sanitizeForLog(err) });
  const statusCode = err instanceof HttpError ? err.statusCode : 500;
  const message = err instanceof Error && statusCode < 500 ? err.message : 'Internal server error';
  res.status(statusCode).json({ error: message, requestId });
});

process.on('SIGINT', async () => {
  await pool.end();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await pool.end();
  process.exit(0);
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Lynq generated backend listening on http://localhost:${PORT}`);
  });
}

export default app;
