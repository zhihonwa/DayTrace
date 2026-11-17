import { readState, sanitize, writeState } from '../../shared/store.js';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export async function onRequestGet({ env }) {
  const state = await readState(env);
  return json(state);
}

export async function onRequestPut({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: '请求格式错误' }, 400);
  }
  if (!body || typeof body !== 'object' || !body.data) {
    return json({ error: 'bad_request', message: '缺少 data 字段' }, 400);
  }

  const current = await readState(env);
  const clientRev = Number(body.rev ?? -1);
  // 首次写入（服务端还没有数据）允许 rev = 0
  if (!current.fresh && clientRev !== current.rev) {
    return json(
      { error: 'conflict', message: '数据已在其它设备更新', state: current },
      409,
    );
  }

  let data;
  try {
    data = sanitize(body.data);
  } catch (err) {
    return json({ error: 'invalid', message: err.message || '数据不合法' }, 400);
  }
  data.meta = { ...(data.meta || {}), updatedAt: Date.now() };
  const next = await writeState(env, data, current.rev);
  return json({ rev: next.rev, updatedAt: next.updatedAt });
}

export async function onRequestDelete({ env }) {
  const current = await readState(env);
  const { seedState } = await import('../../shared/seed.js');
  const next = await writeState(env, seedState(), current.rev);
  return json({ rev: next.rev, updatedAt: next.updatedAt, reset: true });
}
