/**
 * Generated SDK
 * Auto-generated from backend routes
 * DO NOT EDIT - regenerate with Lynq
 */

import * as React from 'react';

const API_URL = 'http://localhost:3002';
const LYNQ_API_URL = typeof window !== 'undefined'
  ? ((window as unknown as { __LYNQ_PLATFORM_URL?: string }).__LYNQ_PLATFORM_URL || 'http://localhost:7130')
  : 'http://localhost:7130';
const LYNQ_PROJECT_ID = '18b36c1f-37f9-4c62-9904-d7a4a6ea349a';

// Type definitions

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

// API client
class APIClient {
  private baseURL: string;
  private accessToken: string | null = null;
  private refreshToken: string | null = null;

  constructor(baseURL: string) {
    this.baseURL = baseURL;
  }

  setSession(session: { accessToken: string; refreshToken?: string | null }) {
    this.accessToken = session.accessToken;
    this.refreshToken = session.refreshToken ?? this.refreshToken;
  }

  clearSession() {
    this.accessToken = null;
    this.refreshToken = null;
  }

  getAccessToken() {
    return this.accessToken;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await fetch(`${this.baseURL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
  }

  private getProjectId(projectId?: string): string {
    const resolved = projectId || LYNQ_PROJECT_ID;
    if (!resolved) {
      throw new Error('LYNQ projectId is required for auth methods');
    }
    return resolved;
  }

  async signUp(input: { email: string; password: string; profile?: Record<string, unknown> }, projectId?: string) {
    const resolvedProjectId = this.getProjectId(projectId);
    const response = await fetch(`${LYNQ_API_URL}/api/lynq/platform/projects/${resolvedProjectId}/auth/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        email: input.email,
        password: input.password,
        profile: input.profile ?? {},
        emailVerified: false,
      }),
    });
    if (!response.ok) throw new Error(`Auth error: ${response.statusText}`);
    return response.json();
  }

  async signInWithPassword(input: { email: string; password: string }, projectId?: string) {
    const resolvedProjectId = this.getProjectId(projectId);
    const response = await fetch(`${LYNQ_API_URL}/api/lynq/platform/projects/${resolvedProjectId}/auth/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error(`Auth error: ${response.statusText}`);
    const result = await response.json();
    this.setSession(result.session);
    return result.session;
  }

  async signInWithGoogle(credential: string, projectId?: string) {
    const resolvedProjectId = this.getProjectId(projectId);
    const response = await fetch(`${LYNQ_API_URL}/api/lynq/platform/projects/${resolvedProjectId}/auth/oauth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ credential }),
    });
    if (!response.ok) throw new Error(`Auth error: ${response.statusText}`);
    const result = await response.json();
    this.setSession(result.session);
    return result.session;
  }

  signInWithOAuthRedirect(provider: 'google', redirectTo: string, projectId?: string) {
    const resolvedProjectId = this.getProjectId(projectId);
    const url = `${LYNQ_API_URL}/api/lynq/platform/projects/${resolvedProjectId}/auth/oauth/${provider}/authorize?redirectTo=${encodeURIComponent(redirectTo)}`;
    if (typeof window === 'undefined') {
      return url;
    }
    window.location.href = url;
    return url;
  }

  consumeOAuthCallback(search = typeof window !== 'undefined' ? window.location.search : '') {
    const params = new URLSearchParams(search);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    if (!accessToken) return null;
    this.setSession({ accessToken, refreshToken });
    return { accessToken, refreshToken };
  }

  async getCurrentUser(projectId?: string) {
    const resolvedProjectId = this.getProjectId(projectId);
    if (!this.accessToken) return null;
    const response = await fetch(`${LYNQ_API_URL}/api/lynq/platform/projects/${resolvedProjectId}/auth/session`, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
      credentials: 'include',
    });
    if (!response.ok) return null;
    const result = await response.json();
    return result.session.user;
  }

  async sendVerificationEmail(input: { email: string; redirectTo?: string }, projectId?: string) {
    const resolvedProjectId = this.getProjectId(projectId);
    const response = await fetch(`${LYNQ_API_URL}/api/lynq/platform/projects/${resolvedProjectId}/auth/email/send-verification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error(`Auth error: ${response.statusText}`);
    return response.json();
  }

  async verifyEmail(input: { email: string; code: string }, projectId?: string) {
    const resolvedProjectId = this.getProjectId(projectId);
    const response = await fetch(`${LYNQ_API_URL}/api/lynq/platform/projects/${resolvedProjectId}/auth/email/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error(`Auth error: ${response.statusText}`);
    const result = await response.json();
    this.setSession(result.session);
    return result.session;
  }

  async sendPasswordResetEmail(input: { email: string; redirectTo?: string }, projectId?: string) {
    const resolvedProjectId = this.getProjectId(projectId);
    const response = await fetch(`${LYNQ_API_URL}/api/lynq/platform/projects/${resolvedProjectId}/auth/email/send-reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error(`Auth error: ${response.statusText}`);
    return response.json();
  }

  async exchangeResetPasswordCode(input: { email: string; code: string }, projectId?: string) {
    const resolvedProjectId = this.getProjectId(projectId);
    const response = await fetch(`${LYNQ_API_URL}/api/lynq/platform/projects/${resolvedProjectId}/auth/email/exchange-reset-password-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error(`Auth error: ${response.statusText}`);
    return response.json();
  }

  async resetPassword(input: { token: string; newPassword: string }, projectId?: string) {
    const resolvedProjectId = this.getProjectId(projectId);
    const response = await fetch(`${LYNQ_API_URL}/api/lynq/platform/projects/${resolvedProjectId}/auth/email/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error(`Auth error: ${response.statusText}`);
    return response.json();
  }

  async refreshSession(projectId?: string) {
    const resolvedProjectId = this.getProjectId(projectId);
    if (!this.refreshToken) return null;
    const response = await fetch(`${LYNQ_API_URL}/api/lynq/platform/projects/${resolvedProjectId}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ refreshToken: this.refreshToken }),
    });
    if (!response.ok) {
      this.clearSession();
      return null;
    }
    const result = await response.json();
    this.setSession(result.session);
    return result.session;
  }

  signOut() {
    this.clearSession();
  }

  async getCartItems(): Promise<unknown> {
    return this.request('GET', '/cart_items');
  }

  async createCartItem(data: unknown): Promise<unknown> {
    return this.request('POST', '/cart_items', data);
  }

  async getCartItemById(id: string): Promise<unknown> {
    return this.request('GET', `/cart_items/${id}`);
  }

  async updateCartItem(id: string, data: unknown): Promise<unknown> {
    return this.request('PUT', `/cart_items/${id}`, data);
  }

  async deleteCartItem(id: string): Promise<void> {
    return this.request('DELETE', `/cart_items/${id}`);
  }

  async getProducts(): Promise<unknown> {
    return this.request('GET', '/products');
  }

  async createProduct(data: unknown): Promise<unknown> {
    return this.request('POST', '/products', data);
  }

  async getProductById(id: string): Promise<unknown> {
    return this.request('GET', `/products/${id}`);
  }

  async updateProduct(id: string, data: unknown): Promise<unknown> {
    return this.request('PUT', `/products/${id}`, data);
  }

  async deleteProduct(id: string): Promise<void> {
    return this.request('DELETE', `/products/${id}`);
  }

}

export const api = new APIClient(API_URL);
export default api;

// React hooks

export function useGetCartItems() {
  const [data, setData] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<Error | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await api.getCartItems();
        if (!cancelled) {
          setData(result);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error('Unknown error'));
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const refetch = async () => {
    setLoading(true);
    try {
      const result = await api.getCartItems();
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, refetch };
}

export function useCreateCartItem(input: unknown) {
  const [data, setData] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<Error | null>(null);

  const execute = async () => {
    setLoading(true);
    try {
      const result = await api.createCartItem(input);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, execute };
}

export function useGetCartItemById(id: string) {
  const [data, setData] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<Error | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await api.getCartItemById(id);
        if (!cancelled) {
          setData(result);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error('Unknown error'));
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const refetch = async () => {
    setLoading(true);
    try {
      const result = await api.getCartItemById(id);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, refetch };
}

export function useUpdateCartItem(id: string, input: unknown) {
  const [data, setData] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<Error | null>(null);

  const execute = async () => {
    setLoading(true);
    try {
      const result = await api.updateCartItem(id, input);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, execute };
}

export function useDeleteCartItem(id: string) {
  const [data, setData] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<Error | null>(null);

  const execute = async () => {
    setLoading(true);
    try {
      const result = await api.deleteCartItem(id);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, execute };
}

export function useGetProducts() {
  const [data, setData] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<Error | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await api.getProducts();
        if (!cancelled) {
          setData(result);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error('Unknown error'));
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const refetch = async () => {
    setLoading(true);
    try {
      const result = await api.getProducts();
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, refetch };
}

export function useCreateProduct(input: unknown) {
  const [data, setData] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<Error | null>(null);

  const execute = async () => {
    setLoading(true);
    try {
      const result = await api.createProduct(input);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, execute };
}

export function useGetProductById(id: string) {
  const [data, setData] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<Error | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await api.getProductById(id);
        if (!cancelled) {
          setData(result);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error('Unknown error'));
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const refetch = async () => {
    setLoading(true);
    try {
      const result = await api.getProductById(id);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, refetch };
}

export function useUpdateProduct(id: string, input: unknown) {
  const [data, setData] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<Error | null>(null);

  const execute = async () => {
    setLoading(true);
    try {
      const result = await api.updateProduct(id, input);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, execute };
}

export function useDeleteProduct(id: string) {
  const [data, setData] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<Error | null>(null);

  const execute = async () => {
    setLoading(true);
    try {
      const result = await api.deleteProduct(id);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, execute };
}
