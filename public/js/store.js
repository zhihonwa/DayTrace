/* DayTrace — 单一数据源：乐观更新 + 自动同步 + 冲突合并 + 撤销 */
import { api, auth, ApiError } from './api.js';
import { clone, dateKey, weekdayIndex } from './util.js';

const CACHE_KEY = 'daytrace.cache.v1';
const SAVE_DELAY = 650;

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(state, rev) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ state, rev, at: Date.now() }));
  } catch {
    /* 配额不足时忽略 */
  }
}

export const store = {
  state: null,
  rev: 0,
  status: 'idle', // idle | saving | saved | offline | error | locked
  lastSavedAt: 0,
  message: '',
  ui: {
    view: 'today',
    date: dateKey(),
    month: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    planDay: weekdayIndex(new Date()),
  },
  _listeners: new Set(),
  _undo: [],
  _timer: null,
  _inflight: false,
  _dirty: false,
  _retry: null,

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  },
  emit(reason = 'state') {
    for (const fn of this._listeners) fn(reason, this);
  },

  async load() {
    try {
      const res = await api.getState();
      this.state = res.data;
      this.rev = res.rev;
      this.status = 'saved';
      this.lastSavedAt = res.updatedAt || Date.now();
      writeCache(this.state, this.rev);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        this.status = 'locked';
        return { ok: false, locked: true };
      }
      const cache = readCache();
      if (cache?.state) {
        this.state = cache.state;
        this.rev = cache.rev || 0;
        this.status = 'offline';
        this.message = '离线模式：改动已保存在本机，联网后自动同步';
        return { ok: true, offline: true };
      }
      this.status = 'error';
      this.message = err.message || '加载失败';
      return { ok: false, error: err };
    }
  },

  /** 修改状态并触发渲染 + 自动保存 */
  mutate(fn, { silent = false, reason = 'state' } = {}) {
    if (!this.state) return;
    fn(this.state);
    this.state.meta = { ...(this.state.meta || {}), updatedAt: Date.now() };
    this._dirty = true;
    writeCache(this.state, this.rev);
    if (!silent) this.emit(reason);
    this.scheduleSave();
  },

  /** 记录一个可撤销的破坏性操作 */
  checkpoint(label) {
    this._undo.push({ label, state: clone(this.state), rev: this.rev, at: Date.now() });
    if (this._undo.length > 12) this._undo.shift();
  },
  get undoLabel() {
    return this._undo.length ? this._undo[this._undo.length - 1].label : '';
  },
  undo() {
    const snap = this._undo.pop();
    if (!snap) return null;
    this.state = snap.state;
    this._dirty = true;
    writeCache(this.state, this.rev);
    this.emit('state');
    this.scheduleSave();
    return snap.label;
  },

  scheduleSave() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), SAVE_DELAY);
  },

  async flush() {
    if (!this.state || this._inflight || !this._dirty) return;
    this._inflight = true;
    this._dirty = false;
    this.status = 'saving';
    this.emit('status');
    try {
      const res = await api.putState(this.state, this.rev);
      this.rev = res.rev;
      this.status = 'saved';
      this.lastSavedAt = res.updatedAt;
      this.message = '';
      writeCache(this.state, this.rev);
    } catch (err) {
      if (err.status === 409 && err.payload?.state) {
        const server = err.payload.state;
        this.state = mergeStates(this.state, server.data);
        this.rev = server.rev;
        this._dirty = true;
        this.message = '已合并其它设备的更新';
        this._inflight = false;
        this.emit('state');
        return this.flush();
      }
      if (err.status === 401) {
        this.status = 'locked';
        this._inflight = false;
        this.emit('locked');
        return;
      }
      this._dirty = true;
      this.status = err.status === 0 ? 'offline' : 'error';
      this.message = err.status === 0 ? '离线：改动已存本机，稍后自动重试' : err.message;
      clearTimeout(this._retry);
      this._retry = setTimeout(() => this.flush(), 15000);
    }
    this._inflight = false;
    this.emit('status');
  },
};

/** 冲突合并：日志按天取较新的一份，计划/设置以本地为准（本机刚刚编辑过）。 */
export function mergeStates(local, server) {
  const out = clone(local);
  out.logs = { ...(server.logs || {}) };
  for (const [key, value] of Object.entries(local.logs || {})) {
    const other = out.logs[key];
    if (!other || (value?.updatedAt || 0) >= (other?.updatedAt || 0)) out.logs[key] = value;
  }
  return out;
}

export function logoutLocal() {
  auth.token = '';
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    /* ignore */
  }
}

window.addEventListener('online', () => {
  if (store.status === 'offline') store.flush();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && store._dirty) store.flush();
});
window.addEventListener('beforeunload', (e) => {
  if (store._dirty && store.status !== 'saved') {
    store.flush();
    e.preventDefault();
    e.returnValue = '';
  }
});
