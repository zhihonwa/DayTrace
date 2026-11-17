import { checkPassword, createToken, hashPassword, sessionCookie } from '../../shared/auth.js';

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: '请求格式错误' }, 400);
  }
  const current = String(body?.current || '');
  const next = String(body?.next || '');
  if (next.length < 6) return json({ error: 'weak', message: '新密码至少 6 位' }, 400);
  if (next.length > 200) return json({ error: 'weak', message: '新密码过长' }, 400);

  const check = await checkPassword(env, current);
  if (!check.ok) return json({ error: 'invalid', message: '当前密码不正确' }, 401);

  const record = await hashPassword(next);
  await env.DAYTRACE_KV.put('auth:password', JSON.stringify(record));
  const { token, payload } = await createToken(env);
  return json({ ok: true, token, expiresAt: payload.exp * 1000 }, 200, {
    'Set-Cookie': sessionCookie(token, request),
  });
}
