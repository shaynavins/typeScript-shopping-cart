/**
 * LYNQ Supabase compatibility client
 *
 * This is generated for UI repos that were prototyped with Supabase. It maps
 * the common supabase.from(...).select/insert/update/delete and auth methods
 * onto the LYNQ-generated backend and project auth runtime.
 */

const API_URL = "http://localhost:3002";
const LYNQ_PROJECT_ID = "18b36c1f-37f9-4c62-9904-d7a4a6ea349a";
const LYNQ_PLATFORM_URL = typeof window !== 'undefined' ? ((window as unknown as { __LYNQ_PLATFORM_URL?: string }).__LYNQ_PLATFORM_URL || 'http://localhost:7130') : 'http://localhost:7130';

type JsonRecord = Record<string, unknown>;

async function readJson(response: Response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

function unwrapDataPayload(payload: unknown) {
  if (payload && typeof payload === 'object' && Array.isArray((payload as JsonRecord).data)) {
    return (payload as JsonRecord).data;
  }
  return payload;
}

async function request(method: string, path: string, body?: unknown) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await readJson(response);
  if (!response.ok) {
    return { data: null, error: { message: (payload as JsonRecord)?.error || response.statusText, status: response.status } };
  }
  return { data: unwrapDataPayload(payload), error: null };
}

function normalizeResource(resource: string) {
  return String(resource || '').replace(/^\/+|\/+$/g, '');
}

class LynqQueryBuilder {
  private filters: Array<{ column: string; value: unknown }> = [];
  private mutation: { method: string; body?: unknown } | null = null;

  constructor(private readonly table: string) {}

  select(_columns = '*') {
    this.mutation = null;
    return this;
  }

  insert(values: unknown) {
    const body = Array.isArray(values) ? values[0] : values;
    this.mutation = { method: 'POST', body };
    return this;
  }

  update(values: unknown) {
    this.mutation = { method: 'PUT', body: values };
    return this;
  }

  upsert(values: unknown) {
    const body = Array.isArray(values) ? values[0] : values;
    this.mutation = { method: 'POST', body };
    return this;
  }

  delete() {
    this.mutation = { method: 'DELETE' };
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push({ column, value });
    return this;
  }

  single() {
    return this.execute(true);
  }

  maybeSingle() {
    return this.execute(true);
  }

  then(resolve: (value: unknown) => void, reject?: (reason: unknown) => void) {
    return this.execute(false).then(resolve, reject);
  }

  private async execute(single: boolean) {
    const resource = normalizeResource(this.table);
    const idFilter = this.filters.find((filter) => filter.column === 'id');
    if (this.mutation?.method === 'POST') {
      return request('POST', `/${resource}`, this.mutation.body);
    }
    if (this.mutation?.method === 'PUT') {
      if (!idFilter) return { data: null, error: { message: 'LYNQ update compatibility requires .eq("id", value).' } };
      return request('PUT', `/${resource}/${encodeURIComponent(String(idFilter.value))}`, this.mutation.body);
    }
    if (this.mutation?.method === 'DELETE') {
      if (!idFilter) return { data: null, error: { message: 'LYNQ delete compatibility requires .eq("id", value).' } };
      return request('DELETE', `/${resource}/${encodeURIComponent(String(idFilter.value))}`);
    }
    const result = idFilter
      ? await request('GET', `/${resource}/${encodeURIComponent(String(idFilter.value))}`)
      : await request('GET', `/${resource}`);
    if (single && Array.isArray(result.data)) {
      return { data: result.data[0] ?? null, error: result.error };
    }
    return result;
  }
}

async function authRequest(path: string, body?: unknown) {
  const response = await fetch(`${LYNQ_PLATFORM_URL}/api/lynq/platform/projects/${LYNQ_PROJECT_ID}/auth${path}`, {
    method: path === '/session' ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: path === '/session' ? undefined : JSON.stringify(body || {}),
  });
  const payload = await readJson(response);
  if (!response.ok) return { data: null, error: { message: (payload as JsonRecord)?.error || response.statusText } };
  return { data: payload, error: null };
}

export const supabase = {
  from(table: string) {
    return new LynqQueryBuilder(table);
  },
  auth: {
    signUp: (input: { email: string; password: string; options?: { data?: JsonRecord } }) =>
      authRequest('/users', { email: input.email, password: input.password, profile: input.options?.data, emailVerified: true }),
    signInWithPassword: (input: { email: string; password: string }) =>
      authRequest('/sessions', input),
    getUser: () => authRequest('/session'),
    getSession: () => authRequest('/session'),
    signOut: async () => ({ error: null }),
  },
  storage: {
    from(bucket: string) {
      return {
        upload: async (path: string) => ({ data: { bucket, path }, error: { message: 'LYNQ storage upload requires storage provisioning.' } }),
        getPublicUrl: (path: string) => ({ data: { publicUrl: path } }),
      };
    },
  },
};

export function createClient() {
  return supabase;
}

export default supabase;
