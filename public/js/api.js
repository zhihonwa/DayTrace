/* DayTrace — API 客户端 */

const TOKEN_KEY = 'daytrace.token.v1';

export const auth = {
  get token() {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  },
  set token(v) {
    try {
      if (v) localStorage.setItem(TOKEN_KEY, v);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* 隐私模式下忽略 */
    }
  },
};

export class ApiError extends Error {
  constructor(message, status, code, payload) {
    super(message);
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

async function request(path, { method = 'GET', body, signal } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    throw new ApiError('网络不可用', 0, 'network', null);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new ApiError(data?.message || `请求失败（${res.status}）`, res.status, data?.error || 'error', data);
  }
  return data;
}

export const api = {
  session: () => request('/api/session'),
  login: (password) => request('/api/login', { method: 'POST', body: { password } }),
  logout: () => request('/api/logout', { method: 'POST', body: {} }),
  getState: () => request('/api/state'),
  putState: (data, rev) => request('/api/state', { method: 'PUT', body: { data, rev } }),
  resetState: () => request('/api/state', { method: 'DELETE' }),
  template: () => request('/api/template'),
  changePassword: (current, next) => request('/api/password', { method: 'POST', body: { current, next } }),
};
