import {
  checkPassword,
  clearFailures,
  clientKey,
  createToken,
  rateLimit,
  recordFailure,
  sessionCookie,
} from '../../shared/auth.js';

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
  const password = typeof body?.password === 'string' ? body.password : '';
  const key = clientKey(request);
  const limit = await rateLimit(env, key);
  if (limit.blocked) {
    return json({ error: 'rate_limited', message: '尝试过于频繁，请 10 分钟后再试' }, 429);
  }

  const result = await checkPassword(env, password);
  if (result.reason === 'unconfigured') {
    return json(
      { error: 'unconfigured', message: '服务端尚未设置 DAYTRACE_PASSWORD，请在 Cloudflare 环境变量中配置访问密码' },
      503,
    );
  }
  if (!result.ok) {
    await recordFailure(env, key);
    const left = Math.max(0, limit.left - 1);
    return json({ error: 'invalid', message: '密码不正确', attemptsLeft: left }, 401);
  }

  await clearFailures(env, key);
  const { token, payload } = await createToken(env);
  return json(
    { token, expiresAt: payload.exp * 1000, passwordSource: result.source },
    200,
    { 'Set-Cookie': sessionCookie(token, request) },
  );
}

export async function onRequestGet() {
  return json({ error: 'method_not_allowed' }, 405);
}
