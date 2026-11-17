/**
 * DayTrace — 认证工具（Web Crypto，Cloudflare Workers / Node 20+ 通用）
 * 会话令牌 = base64url(payload) + "." + base64url(HMAC-SHA256)
 * 同时支持 Cookie 与 Authorization: Bearer 两种携带方式。
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

export const COOKIE_NAME = 'dt_session';
export const SESSION_TTL = 60 * 60 * 24 * 30; // 30 天
export const PBKDF2_ITERATIONS = 100000; // Workers WebCrypto 上限

function bytesToB64url(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlToBytes(str) {
  const pad = str.length % 4 ? '='.repeat(4 - (str.length % 4)) : '';
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function toHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

/** 会话签名密钥：优先 SESSION_SECRET，否则由密码派生（改密码即让旧令牌失效）。 */
export async function sessionSecret(env) {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  const base = env.DAYTRACE_PASSWORD || 'daytrace-unconfigured';
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`daytrace.session.v1|${base}`));
  return toHex(new Uint8Array(digest));
}

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return new Uint8Array(sig);
}

export async function createToken(env, ttl = SESSION_TTL) {
  const secret = await sessionSecret(env);
  const now = Math.floor(Date.now() / 1000);
  const payload = { iat: now, exp: now + ttl, jti: bytesToB64url(crypto.getRandomValues(new Uint8Array(8))) };
  const body = bytesToB64url(enc.encode(JSON.stringify(payload)));
  const sig = bytesToB64url(await hmac(secret, body));
  return { token: `${body}.${sig}`, payload };
}

export async function verifyToken(env, token) {
  if (!token || typeof token !== 'string' || token.length > 512) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const secret = await sessionSecret(env);
  const expected = bytesToB64url(await hmac(secret, body));
  if (!timingSafeEqual(expected, sig)) return null;
  try {
    const payload = JSON.parse(dec.decode(b64urlToBytes(body)));
    if (!payload.exp || payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function readCookie(request, name = COOKIE_NAME) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function bearerToken(request) {
  const h = request.headers.get('Authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

export function sessionCookie(token, request, maxAge = SESSION_TTL) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

/* ---------------- 密码 ---------------- */

export async function hashPassword(password, saltBytes) {
  const salt = saltBytes || crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return {
    algo: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToB64url(salt),
    hash: bytesToB64url(new Uint8Array(bits)),
    updatedAt: Date.now(),
  };
}

export async function verifyHash(password, record) {
  if (!record || !record.salt || !record.hash) return false;
  const candidate = await hashPassword(password, b64urlToBytes(record.salt));
  return timingSafeEqual(candidate.hash, record.hash);
}

/** 校验密码：KV 中的自定义密码优先，其次环境变量 DAYTRACE_PASSWORD。 */
export async function checkPassword(env, password) {
  if (typeof password !== 'string' || !password) return { ok: false, reason: 'empty' };
  const stored = env.DAYTRACE_KV ? await env.DAYTRACE_KV.get('auth:password', 'json') : null;
  if (stored) {
    return { ok: await verifyHash(password, stored), source: 'custom' };
  }
  if (!env.DAYTRACE_PASSWORD) return { ok: false, reason: 'unconfigured' };
  return { ok: timingSafeEqual(password, env.DAYTRACE_PASSWORD), source: 'env' };
}

/* ---------------- 登录限流（KV，尽力而为） ---------------- */

const MAX_ATTEMPTS = 8;
const WINDOW = 600; // 秒

export function clientKey(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'local'
  );
}

export async function rateLimit(env, key) {
  if (!env.DAYTRACE_KV) return { blocked: false, left: MAX_ATTEMPTS };
  const raw = await env.DAYTRACE_KV.get(`rl:${key}`, 'json');
  const count = raw?.count || 0;
  return { blocked: count >= MAX_ATTEMPTS, left: Math.max(0, MAX_ATTEMPTS - count), count };
}

export async function recordFailure(env, key) {
  if (!env.DAYTRACE_KV) return;
  const raw = await env.DAYTRACE_KV.get(`rl:${key}`, 'json');
  await env.DAYTRACE_KV.put(`rl:${key}`, JSON.stringify({ count: (raw?.count || 0) + 1 }), {
    expirationTtl: WINDOW,
  });
}

export async function clearFailures(env, key) {
  if (!env.DAYTRACE_KV) return;
  await env.DAYTRACE_KV.delete(`rl:${key}`);
}
