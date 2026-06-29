(() => {
  const GENERATED_BACKEND_URL = "http://localhost:3002";
  const PROJECT_ID = "18b36c1f-37f9-4c62-9904-d7a4a6ea349a";
  const SESSION_KEY = PROJECT_ID ? `lynq.session.${PROJECT_ID}` : 'lynq.session';
  const platformUrl = () => window.__LYNQ_PLATFORM_URL || 'http://localhost:7130';
  const authBase = () => {
    if (!PROJECT_ID) throw new Error('LYNQ project id is missing.');
    return `${platformUrl()}/api/lynq/platform/projects/${PROJECT_ID}/auth`;
  };

  function readSession() {
    try {
      return JSON.parse(window.localStorage.getItem(SESSION_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function writeSession(session) {
    if (!session) {
      window.localStorage.removeItem(SESSION_KEY);
      return null;
    }
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async function readJson(response) {
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return { message: text };
    }
  }

  async function request(method, path, body, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    const session = readSession();
    if (session?.accessToken || session?.access_token) {
      headers.Authorization = `Bearer ${session.accessToken || session.access_token}`;
    }
    const response = await fetch(`${GENERATED_BACKEND_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: options.credentials || 'include',
    });
    const payload = await readJson(response);
    if (!response.ok) {
      const error = new Error(payload?.error || payload?.message || `Request failed: ${response.status}`);
      error.status = response.status;
      error.payload = payload;
      throw error;
    }
    return payload;
  }

  function normalizeResource(resource) {
    return String(resource || '').replace(/^\/+|\/+$/g, '');
  }

  function unwrapListPayload(payload) {
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.data)) return payload.data;
    return [];
  }

  const data = {
    async list(resource) {
      return unwrapListPayload(await request('GET', `/${normalizeResource(resource)}`));
    },
    get(resource, id) {
      return request('GET', `/${normalizeResource(resource)}/${encodeURIComponent(id)}`);
    },
    create(resource, payload) {
      return request('POST', `/${normalizeResource(resource)}`, payload);
    },
    update(resource, id, payload) {
      return request('PUT', `/${normalizeResource(resource)}/${encodeURIComponent(id)}`, payload);
    },
    delete(resource, id) {
      return request('DELETE', `/${normalizeResource(resource)}/${encodeURIComponent(id)}`);
    },
  };

  async function authRequest(path, body) {
    const response = await fetch(`${authBase()}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body || {}),
    });
    const payload = await readJson(response);
    if (!response.ok) {
      const error = new Error(payload?.error || payload?.message || `Auth failed: ${response.status}`);
      error.status = response.status;
      error.payload = payload;
      throw error;
    }
    return payload;
  }

  const auth = {
    async signUp(input) {
      const payload = await authRequest('/users', {
        email: input.email,
        password: input.password,
        profile: input.profile || { name: input.name },
        emailVerified: input.emailVerified ?? true,
      });
      return payload;
    },
    async signIn(input) {
      const payload = await authRequest('/sessions', {
        email: input.email,
        password: input.password,
      });
      writeSession(payload.session || payload);
      return payload;
    },
    async refresh() {
      const payload = await authRequest('/refresh', {
        refreshToken: readSession()?.refreshToken || readSession()?.refresh_token,
      });
      writeSession(payload.session || payload);
      return payload;
    },
    async currentUser() {
      const response = await fetch(`${authBase()}/session`, {
        method: 'GET',
        credentials: 'include',
        headers: readSession()?.accessToken ? { Authorization: `Bearer ${readSession().accessToken}` } : {},
      });
      const payload = await readJson(response);
      if (!response.ok) return null;
      return payload?.user || payload?.session?.user || null;
    },
    signOut() {
      writeSession(null);
    },
  };

  window.Lynq = {
    projectId: PROJECT_ID,
    backendUrl: GENERATED_BACKEND_URL,
    platformUrl: platformUrl(),
    getSession: readSession,
    request,
    ...data,
    data,
    auth,
  };
})();
