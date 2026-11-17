/**
 * DayTrace 本地预览服务器。
 * 直接复用 Cloudflare Pages Functions 的真实处理函数 + 一个文件持久化的 KV 垫片，
 * 因此本地行为与线上完全一致（含密码、会话、冲突检测）。
 *
 *   node server/dev.mjs           # http://localhost:8787  默认密码 daytrace
 *   DAYTRACE_PASSWORD=xxx node server/dev.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { onRequest as middleware } from '../functions/_middleware.js';
import * as login from '../functions/api/login.js';
import * as logout from '../functions/api/logout.js';
import * as session from '../functions/api/session.js';
import * as state from '../functions/api/state.js';
import * as password from '../functions/api/password.js';
import * as template from '../functions/api/template.js';
import { seedState } from '../shared/seed.js';
import { buildDemoLogs } from '../public/js/demo.js';
import { STATE_KEY } from '../shared/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = path.resolve(ROOT, process.env.DAYTRACE_DATA_DIR || '.data');
const DATA_FILE = path.join(DATA_DIR, 'kv.json');

/* ---------- .dev.vars ---------- */
function loadDevVars() {
  const file = path.join(ROOT, '.dev.vars');
  const out = {};
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
  return out;
}

/* ---------- KV 垫片 ---------- */
function createKV() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  let store = {};
  if (fs.existsSync(DATA_FILE)) {
    try {
      store = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    } catch {
      store = {};
    }
  }
  const persist = () => fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 0));
  const alive = (entry) => !entry.expires || entry.expires > Date.now();
  return {
    async get(key, type) {
      const entry = store[key];
      if (!entry || !alive(entry)) return null;
      return type === 'json' ? JSON.parse(entry.value) : entry.value;
    },
    async put(key, value, opts = {}) {
      store[key] = {
        value: String(value),
        expires: opts.expirationTtl ? Date.now() + opts.expirationTtl * 1000 : 0,
      };
      persist();
    },
    async delete(key) {
      delete store[key];
      persist();
    },
  };
}

const vars = loadDevVars();
const env = {
  DAYTRACE_PASSWORD: process.env.DAYTRACE_PASSWORD || vars.DAYTRACE_PASSWORD || 'daytrace',
  SESSION_SECRET: process.env.SESSION_SECRET || vars.SESSION_SECRET || '',
  DAYTRACE_HINT: process.env.DAYTRACE_HINT || vars.DAYTRACE_HINT || '本地预览密码：daytrace',
  DAYTRACE_KV: createKV(),
};

/* 首次启动时写入计划；开发环境额外注入示例历史，让月历/统计开箱即有内容。 */
if (!(await env.DAYTRACE_KV.get(STATE_KEY))) {
  const data = seedState();
  const demo = process.env.DAYTRACE_DEMO ?? vars.DAYTRACE_DEMO ?? '1';
  if (demo !== '0') data.logs = buildDemoLogs(data, 84);
  await env.DAYTRACE_KV.put(STATE_KEY, JSON.stringify({ rev: 1, updatedAt: Date.now(), data }));
  console.log(`[daytrace] 初始化数据${demo !== '0' ? '（含 12 周示例历史）' : ''}`);
}

const routes = {
  '/api/login': login,
  '/api/logout': logout,
  '/api/session': session,
  '/api/state': state,
  '/api/password': password,
  '/api/template': template,
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

async function serveStatic(pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.join(PUBLIC, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(PUBLIC)) return new Response('Forbidden', { status: 403 });
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // SPA fallback
    const index = path.join(PUBLIC, 'index.html');
    return new Response(fs.readFileSync(index), {
      headers: { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' },
    });
  }
  const ext = path.extname(filePath);
  return new Response(fs.readFileSync(filePath), {
    headers: {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'no-cache',
    },
  });
}

async function handle(request) {
  const url = new URL(request.url);
  const context = {
    request,
    env,
    data: {},
    params: {},
    next: async () => {
      const mod = routes[url.pathname];
      if (mod) {
        const fn = mod[`onRequest${request.method[0]}${request.method.slice(1).toLowerCase()}`] || mod.onRequest;
        if (!fn) return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405 });
        return fn(context);
      }
      if (url.pathname.startsWith('/api/')) {
        return new Response(JSON.stringify({ error: 'not_found' }), { status: 404 });
      }
      return serveStatic(url.pathname);
    },
    waitUntil: () => {},
  };
  return middleware(context);
}

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const url = `http://${req.headers.host || 'localhost'}${req.url}`;
    const request = new Request(url, {
      method: req.method,
      headers: req.headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
    });
    const response = await handle(request);
    const headers = {};
    for (const [k, v] of response.headers) {
      if (k.toLowerCase() === 'set-cookie') continue;
      headers[k] = v;
    }
    const cookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    if (cookies.length) headers['set-cookie'] = cookies;
    res.writeHead(response.status, headers);
    const buf = Buffer.from(await response.arrayBuffer());
    res.end(buf);
  } catch (err) {
    console.error('[daytrace]', err);
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'server_error', message: String(err && err.message) }));
  }
});

const PORT = Number(process.env.PORT || 8787);
server.listen(PORT, '0.0.0.0', () => {
  const actual = server.address()?.port || PORT;
  console.log(`[daytrace] 本地预览 http://0.0.0.0:${actual}`);
  console.log(`[daytrace] 访问密码：${env.DAYTRACE_PASSWORD}`);
});
