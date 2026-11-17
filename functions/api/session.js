export async function onRequestGet({ env, data }) {
  const custom = env.DAYTRACE_KV ? Boolean(await env.DAYTRACE_KV.get('auth:password')) : false;
  return new Response(
    JSON.stringify({
      authenticated: Boolean(data.session),
      expiresAt: data.session ? data.session.exp * 1000 : null,
      customPassword: custom,
      configured: custom || Boolean(env.DAYTRACE_PASSWORD),
      hint: env.DAYTRACE_HINT || '',
      app: 'DayTrace',
      version: 1,
    }),
    { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } },
  );
}
