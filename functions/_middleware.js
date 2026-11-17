import { bearerToken, readCookie, verifyToken } from '../shared/auth.js';

const PUBLIC_API = new Set(['/api/login', '/api/session']);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const isApi = url.pathname.startsWith('/api/');

  if (isApi && request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { Allow: 'GET, POST, PUT, OPTIONS' } });
  }

  const token = bearerToken(request) || readCookie(request);
  const session = token ? await verifyToken(env, token) : null;
  context.data.session = session;

  // 所有数据接口都在密码之后。前端外壳不含任何计划/记录数据。
  if (isApi && !session && !PUBLIC_API.has(url.pathname)) {
    return json({ error: 'unauthorized', message: '请先输入访问密码' }, 401);
  }

  const response = await next();
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  if (isApi) headers.set('Cache-Control', 'no-store');
  if (url.pathname === '/sw.js') headers.set('Service-Worker-Allowed', '/');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
