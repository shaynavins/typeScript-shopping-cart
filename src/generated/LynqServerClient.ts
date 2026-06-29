/**
 * LYNQ server client for Next.js/Remix loaders/actions.
 */

const API_URL = "http://localhost:3002";

export async function lynqRequest<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`LYNQ request failed: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<T>;
}

export const lynqServer = {
  list: <T = unknown>(resource: string) => lynqRequest<T[]>('GET', `/${resource}`),
  get: <T = unknown>(resource: string, id: string) => lynqRequest<T>('GET', `/${resource}/${encodeURIComponent(id)}`),
  create: <T = unknown>(resource: string, data: unknown) => lynqRequest<T>('POST', `/${resource}`, data),
  update: <T = unknown>(resource: string, id: string, data: unknown) => lynqRequest<T>('PUT', `/${resource}/${encodeURIComponent(id)}`, data),
  delete: (resource: string, id: string) => lynqRequest<void>('DELETE', `/${resource}/${encodeURIComponent(id)}`),
};

export default lynqServer;
