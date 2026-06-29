/**
 * LYNQ Firebase compatibility client
 *
 * This maps common Firestore/Auth calls used by UI prototypes onto the
 * LYNQ-generated backend and project auth runtime.
 */

const API_URL = "http://localhost:3002";
const LYNQ_PROJECT_ID = "18b36c1f-37f9-4c62-9904-d7a4a6ea349a";
const LYNQ_PLATFORM_URL = typeof window !== 'undefined' ? ((window as unknown as { __LYNQ_PLATFORM_URL?: string }).__LYNQ_PLATFORM_URL || 'http://localhost:7130') : 'http://localhost:7130';

type LynqCollectionRef = { __lynqCollection: string };
type LynqDocRef = { __lynqCollection: string; id: string };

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
  if (payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)) {
    return (payload as { data: unknown }).data;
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
  if (!response.ok) throw new Error((payload as { error?: string })?.error || response.statusText);
  return unwrapDataPayload(payload);
}

function resource(name: string) {
  return String(name || '').replace(/^\/+|\/+$/g, '');
}

export function initializeApp(config?: unknown) {
  return { config, lynqProjectId: LYNQ_PROJECT_ID };
}

export function getFirestore() {
  return { lynqProjectId: LYNQ_PROJECT_ID };
}

export function collection(_db: unknown, name: string): LynqCollectionRef {
  return { __lynqCollection: resource(name) };
}

export function doc(dbOrCollection: unknown, collectionOrId: string, id?: string): LynqDocRef {
  if (typeof id === 'string') {
    return { __lynqCollection: resource(collectionOrId), id };
  }
  const collectionRef = dbOrCollection as LynqCollectionRef;
  return { __lynqCollection: collectionRef.__lynqCollection, id: collectionOrId };
}

export function query(collectionRef: LynqCollectionRef) {
  return collectionRef;
}

export function where() {
  return { lynqUnsupportedWhere: true };
}

export function orderBy() {
  return { lynqUnsupportedOrderBy: true };
}

export function limit() {
  return { lynqUnsupportedLimit: true };
}

export async function getDocs(collectionRef: LynqCollectionRef) {
  const rows = await request('GET', `/${collectionRef.__lynqCollection}`);
  const docs = (Array.isArray(rows) ? rows : []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    exists: () => true,
    data: () => row,
  }));
  return { docs, empty: docs.length === 0, size: docs.length };
}

export async function getDoc(docRef: LynqDocRef) {
  const row = await request('GET', `/${docRef.__lynqCollection}/${encodeURIComponent(docRef.id)}`);
  return { id: docRef.id, exists: () => Boolean(row), data: () => row };
}

export async function addDoc(collectionRef: LynqCollectionRef, data: unknown) {
  const row = await request('POST', `/${collectionRef.__lynqCollection}`, data);
  return { id: String((row as { id?: string }).id), path: `${collectionRef.__lynqCollection}/${(row as { id?: string }).id}` };
}

export async function setDoc(docRef: LynqDocRef, data: unknown) {
  return request('PUT', `/${docRef.__lynqCollection}/${encodeURIComponent(docRef.id)}`, data);
}

export async function updateDoc(docRef: LynqDocRef, data: unknown) {
  return request('PUT', `/${docRef.__lynqCollection}/${encodeURIComponent(docRef.id)}`, data);
}

export async function deleteDoc(docRef: LynqDocRef) {
  return request('DELETE', `/${docRef.__lynqCollection}/${encodeURIComponent(docRef.id)}`);
}

export function getAuth() {
  return { lynqProjectId: LYNQ_PROJECT_ID };
}

async function authRequest(path: string, body: unknown) {
  const response = await fetch(`${LYNQ_PLATFORM_URL}/api/lynq/platform/projects/${LYNQ_PROJECT_ID}/auth${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  const payload = await readJson(response);
  if (!response.ok) throw new Error((payload as { error?: string })?.error || response.statusText);
  return payload;
}

export async function createUserWithEmailAndPassword(_auth: unknown, email: string, password: string) {
  const payload = await authRequest('/users', { email, password, emailVerified: true });
  return { user: (payload as { user?: unknown }).user };
}

export async function signInWithEmailAndPassword(_auth: unknown, email: string, password: string) {
  const payload = await authRequest('/sessions', { email, password });
  return { user: (payload as { user?: unknown; session?: { user?: unknown } }).user || (payload as { session?: { user?: unknown } }).session?.user };
}

export async function signOut() {
  return undefined;
}
