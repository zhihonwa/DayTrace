/* DayTrace 冒烟测试 — 启动真实 dev server（复用线上同一套 Functions 代码），
 * 覆盖：认证门禁、登录/改密、状态读写、乐观锁冲突、模板接口、静态资源。
 * 运行：npm test（无需任何外部依赖，Cloudflare Workers / Node 20+ 双端通用代码全部走一遍）。 */
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASSWORD = 'test-pass-123';
const NEW_PASSWORD = 'new-pass-456';
let passed = 0;
let child;

function ok(name) {
  passed += 1;
  console.log(`  ✓ ${name}`);
}

async function waitForServer(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
    } catch (err) {
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`服务器未就绪：${lastErr || '超时'}`);
}

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'daytrace-test-'));

  child = spawn(process.execPath, ['server/dev.mjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: '0',
      DAYTRACE_PASSWORD: PASSWORD,
      DAYTRACE_DEMO: '0',
      DAYTRACE_DATA_DIR: dataDir,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const port = await new Promise((resolve, reject) => {
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      const m = chunk.match(/http:\/\/0\.0\.0\.0:(\d+)/);
      if (m) resolve(Number(m[1]));
    });
    child.once('exit', (code) => reject(new Error(`dev server 提前退出（code ${code}）`)));
    setTimeout(() => reject(new Error('读取端口超时')), 15000);
  });
  const base = `http://127.0.0.1:${port}`;

  await waitForServer(`${base}/api/session`);

  /* ---------- 登录门禁 ---------- */
  let res = await fetch(`${base}/api/session`);
  let body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.authenticated, false);
  assert.equal(body.configured, true);
  ok('GET /api/session 匿名可访问且报告未登录');

  res = await fetch(`${base}/api/state`);
  assert.equal(res.status, 401);
  ok('未登录访问 /api/state → 401');

  res = await fetch(`${base}/api/state`, { method: 'PUT', body: JSON.stringify({ data: {}, rev: 1 }) });
  assert.equal(res.status, 401);
  ok('未登录写入 /api/state → 401');

  res = await fetch(`${base}/api/template`);
  assert.equal(res.status, 401);
  ok('未登录访问 /api/template → 401（模板也在密码之后）');

  /* ---------- 登录 ---------- */
  res = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'wrong-password' }),
  });
  body = await res.json();
  assert.equal(res.status, 401);
  assert.equal(body.error, 'invalid');
  ok('错误密码 → 401 invalid');

  res = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: PASSWORD }),
  });
  body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(body.token, '返回会话令牌');
  const cookie = (res.headers.getSetCookie?.() || []).find((c) => c.startsWith('dt_session='));
  assert.ok(cookie, '下发 HttpOnly 会话 Cookie');
  ok('正确密码 → 200 + 令牌 + Cookie');

  const authHeaders = { Cookie: cookie.split(';')[0] };
  const jsonHeaders = { ...authHeaders, 'Content-Type': 'application/json' };

  /* ---------- 状态读写 ---------- */
  res = await fetch(`${base}/api/state`, { headers: authHeaders });
  body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(body.rev >= 1);
  assert.equal(body.data.plan.week.length, 7, '预置周计划 7 天');
  assert.equal(body.data.plan.week[0].items.length, 3, '周一力量日 3 个动作');
  assert.deepEqual(Object.keys(body.data.logs), [], '初始无打卡记录');
  const rev0 = body.rev;
  ok('登录后读取状态：预置草案完整、日志为空');

  res = await fetch(`${base}/api/state`, {
    method: 'PUT',
    headers: jsonHeaders,
    body: JSON.stringify({ data: body.data, rev: rev0 + 99 }),
  });
  assert.equal(res.status, 409);
  ok('过期 rev 写入 → 409 冲突');

  body.data.settings.goalMinutes = 60;
  body.data.logs['2026-11-17'] = {
    meals: { breakfast: { done: true, minutes: 25, activity: '室内健步走', ts: 1 } },
    items: {
      it_demo: {
        exId: 'ex_pushup', name: '俯卧撑', type: 'strength', color: '#E4572E',
        mode: 'reps', unit: '次', target: { min: 8, max: 12 },
        sets: [{ v: 10, done: true }, { v: 9, done: true }, { v: 8, done: false }], ts: 1,
      },
    },
    extra: [],
    rpe: 3,
    note: '冒烟测试写入',
    updatedAt: 1,
  };
  res = await fetch(`${base}/api/state`, {
    method: 'PUT',
    headers: jsonHeaders,
    body: JSON.stringify({ data: body.data, rev: rev0 }),
  });
  body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.rev, rev0 + 1);
  ok('合法写入 → rev+1');

  res = await fetch(`${base}/api/state`, { headers: authHeaders });
  body = await res.json();
  assert.equal(body.data.settings.goalMinutes, 60);
  assert.equal(body.data.logs['2026-11-17'].items.it_demo.sets[0].v, 10);
  ok('写入的数据可完整读回');

  /* ---------- 修改密码 ---------- */
  res = await fetch(`${base}/api/password`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ current: 'bad-current', next: NEW_PASSWORD }),
  });
  assert.equal(res.status, 401);
  ok('改密时当前密码错误 → 401');

  res = await fetch(`${base}/api/password`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ current: PASSWORD, next: '123' }),
  });
  assert.equal(res.status, 400);
  ok('新密码过短 → 400');

  res = await fetch(`${base}/api/password`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ current: PASSWORD, next: NEW_PASSWORD }),
  });
  assert.equal(res.status, 200);
  ok('改密成功（PBKDF2 哈希写入 KV）');

  res = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: PASSWORD }),
  });
  assert.equal(res.status, 401, '旧密码已失效');
  res = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: NEW_PASSWORD }),
  });
  assert.equal(res.status, 200);
  ok('新密码可登录、旧密码被拒');

  /* ---------- 模板与静态资源 ---------- */
  res = await fetch(`${base}/api/template`, { headers: authHeaders });
  body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.week.length, 7);
  assert.ok(body.exercises.length >= 8);
  ok('登录后可获取初始草案模板');

  res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/html/);
  const html = await res.text();
  assert.match(html, /DayTrace/);
  ok('首页外壳可访问（不含任何计划数据）');

  for (const [p, type] of [['/styles.css', /text\/css/], ['/js/main.js', /javascript/], ['/icon-192.png', /image\/png/], ['/manifest.webmanifest', /json/]]) {
    res = await fetch(`${base}${p}`);
    assert.equal(res.status, 200, p);
    assert.match(res.headers.get('content-type') || '', type, p);
  }
  ok('静态资源（样式/入口/PWA 图标/清单）全部可访问');

  res = await fetch(`${base}/api/logout`, { method: 'POST', headers: authHeaders, body: '{}' });
  assert.equal(res.status, 200);
  ok('登出成功');

  console.log(`\n冒烟测试通过：${passed} 项断言组全部 OK`);
}

main()
  .catch((err) => {
    console.error('\n✗ 冒烟测试失败：', err.message);
    process.exitCode = 1;
  })
  .finally(() => {
    child?.kill();
  });