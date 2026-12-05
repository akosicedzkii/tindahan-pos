import type {
  AdminDashboardData,
  AdminUserRecord,
  AuthUser,
  DashboardData,
  Expense,
  IssueReport,
  Product,
  Sale,
  ServiceTransaction,
  UtangRecord,
} from './types';

const TOKEN_KEY = 'tindahan_auth_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    setStoredToken(null);
    window.dispatchEvent(new CustomEvent('tindahan:unauthorized'));
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  auth: {
    me: () => request<{ user: AuthUser }>('/api/auth/me'),
    register: async (body: { email: string; password: string; store_name: string }) => {
      const res = await request<{
        user?: AuthUser;
        token?: string;
        pending_activation?: boolean;
        message?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (res.token) setStoredToken(res.token);
      return res;
    },
    login: async (body: { email: string; password: string }) => {
      const res = await request<{ user: AuthUser; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setStoredToken(res.token);
      return res;
    },
    logout: async () => {
      try {
        await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
      } finally {
        setStoredToken(null);
      }
    },
    forgotPassword: (email: string) =>
      request<{ ok: boolean; message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
    resetPassword: (body: { email: string; code: string; new_password: string }) =>
      request<{ ok: boolean; message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  admin: {
    getDashboard: () => request<AdminDashboardData>('/api/admin/dashboard'),
    getIssues: (status?: string) => {
      const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
      return request<IssueReport[]>(`/api/admin/issues${qs}`);
    },
    updateIssue: (id: number, body: { status: 'open' | 'in_progress' | 'resolved'; admin_note?: string }) =>
      request<IssueReport>(`/api/admin/issues/${id}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    getUsers: () => request<AdminUserRecord[]>('/api/admin/users'),
    activateUser: (id: number) =>
      request<{ ok: boolean }>(`/api/admin/users/${id}/activate`, { method: 'POST' }),
    deactivateUser: (id: number) =>
      request<{ ok: boolean }>(`/api/admin/users/${id}/deactivate`, { method: 'POST' }),
    resetUserPassword: (id: number, new_password?: string) =>
      request<{ ok: boolean; mode: 'direct' | 'code'; reset_code?: string }>(
        `/api/admin/users/${id}/reset-password`,
        {
          method: 'POST',
          body: JSON.stringify(new_password ? { new_password } : {}),
        }
      ),
    deleteUser: (id: number) =>
      request<{ ok: boolean }>(`/api/admin/users/${id}`, { method: 'DELETE' }),
  },

  issues: {
    list: () => request<IssueReport[]>('/api/issues'),
    create: (body: { category: string; subject: string; description: string }) =>
      request<IssueReport>('/api/issues', { method: 'POST', body: JSON.stringify(body) }),
  },

  getDashboard: (params?: { year?: string; month?: string }) => {
    const q = new URLSearchParams();
    if (params?.year) q.set('year', params.year);
    if (params?.month) q.set('month', params.month);
    const qs = q.toString();
    return request<DashboardData>(`/api/dashboard${qs ? `?${qs}` : ''}`);
  },

  getProducts: (params?: { search?: string; category?: string; lowStock?: boolean }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.category && params?.category !== 'All') q.set('category', params.category);
    if (params?.lowStock) q.set('lowStock', 'true');
    const qs = q.toString();
    return request<Product[]>(`/api/products${qs ? `?${qs}` : ''}`);
  },

  getProductByBarcode: (code: string) =>
    request<Product>(`/api/products/barcode/${encodeURIComponent(code)}`),

  createProduct: (body: Partial<Product>) =>
    request<Product>('/api/products', { method: 'POST', body: JSON.stringify(body) }),

  updateProduct: (id: number, body: Partial<Product>) =>
    request<Product>(`/api/products/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  deleteProduct: (id: number) =>
    request<{ ok: boolean }>(`/api/products/${id}`, { method: 'DELETE' }),

  adjustStock: (id: number, body: { type: 'in' | 'out' | 'adjustment'; qty: number; note?: string }) =>
    request<Product>(`/api/products/${id}/stock`, { method: 'POST', body: JSON.stringify(body) }),

  getSales: (params?: { paymentType?: string; status?: string; year?: string; month?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.paymentType && params?.paymentType !== 'all') q.set('paymentType', params.paymentType);
    if (params?.status && params?.status !== 'all') q.set('status', params.status);
    if (params?.year && params?.year !== 'all') q.set('year', params.year);
    if (params?.month && params?.month !== 'all') q.set('month', params.month);
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return request<Sale[]>(`/api/sales${qs ? `?${qs}` : ''}`);
  },

  cancelSale: (id: number, reason?: string) =>
    request<Sale>(`/api/sales/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  createSale: (body: {
    items: { product_id: number; qty: number }[];
    payment_type: 'cash' | 'utang' | 'gcash' | 'maya';
    payment_ref?: string;
    cash_received?: number;
    customer_name?: string;
    customer_phone?: string;
    notes?: string;
  }) => request<Sale>('/api/sales', { method: 'POST', body: JSON.stringify(body) }),

  getUtang: (params?: { status?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (params?.status && params?.status !== 'all') q.set('status', params.status);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString();
    return request<UtangRecord[]>(`/api/utang${qs ? `?${qs}` : ''}`);
  },

  createUtang: (body: { customer_name: string; phone?: string; total_owed: number; notes?: string }) =>
    request<UtangRecord>('/api/utang', { method: 'POST', body: JSON.stringify(body) }),

  payUtang: (id: number, amount: number) =>
    request<UtangRecord>(`/api/utang/${id}/payments`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),

  deleteUtang: (id: number) =>
    request<{ ok: boolean }>(`/api/utang/${id}`, { method: 'DELETE' }),

  expenses: {
    list: (params?: { year?: string; month?: string }) => {
      const q = new URLSearchParams();
      if (params?.year && params.year !== 'all') q.set('year', params.year);
      if (params?.month && params.month !== 'all') q.set('month', params.month);
      const qs = q.toString();
      return request<Expense[]>(`/api/expenses${qs ? `?${qs}` : ''}`);
    },
    create: (body: { category: string; description: string; amount: number }) =>
      request<Expense>('/api/expenses', { method: 'POST', body: JSON.stringify(body) }),
    delete: (id: number) => request<{ ok: boolean }>(`/api/expenses/${id}`, { method: 'DELETE' }),
  },

  services: {
    list: (params?: { year?: string; month?: string; type?: string }) => {
      const q = new URLSearchParams();
      if (params?.type && params.type !== 'all') q.set('type', params.type);
      if (params?.year && params.year !== 'all') q.set('year', params.year);
      if (params?.month && params.month !== 'all') q.set('month', params.month);
      const qs = q.toString();
      return request<ServiceTransaction[]>(`/api/services${qs ? `?${qs}` : ''}`);
    },
    create: (body: {
      service_type: 'eload' | 'gcash_in' | 'gcash_out';
      provider_or_customer: string;
      amount: number;
      fee: number;
      reference_no?: string;
    }) => request<ServiceTransaction>('/api/services', { method: 'POST', body: JSON.stringify(body) }),
    delete: (id: number) => request<{ ok: boolean }>(`/api/services/${id}`, { method: 'DELETE' }),
  },

  downloadCsv: async (type: 'sales' | 'products' | 'utang' | 'expenses' | 'services') => {
    const token = getStoredToken();
    const res = await fetch(`/api/export/${type}`, {
      credentials: 'same-origin',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tindahan-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
