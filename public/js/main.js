/* DayTrace — 应用入口：密码门、路由、顶栏、快捷键、同步状态 */
import { api, auth } from './api.js';
import { store } from './store.js';
import { audio } from './audio.js';
import { icon, logoMark } from './icons.js';
import { initTooltips, toast } from './components.js';
import { timer } from './timer.js';
import { addDays, dateKey, esc, fmtClock, parseKey } from './util.js';
import * as todayView from './views/today.js';
import * as planView from './views/plan.js';
import * as calendarView from './views/calendar.js';
import * as statsView from './views/stats.js';
import { applyTheme, openSettings } from './views/settings.js';

const VIEWS = {
  today: { mod: todayView, label: '今日', icon: 'today' },
  plan: { mod: planView, label: '计划', icon: 'plan' },
  calendar: { mod: calendarView, label: '月历', icon: 'calendar' },
  stats: { mod: statsView, label: '统计', icon: 'chart' },
};

const els = {};
let currentView = null;
let viewEl = null;
let wired = false;

function routeName() {
  const raw = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
  return VIEWS[raw] ? raw : 'today';
}

/* ---------------- 顶栏 ---------------- */

function renderTopbar() {
  els.topbar.innerHTML = `
    <a class="brand" href="#/today" aria-label="DayTrace 首页">
      ${logoMark(34)}
      <span>
        <span class="brand-name">Day<em>Trace</em></span>
        <span class="brand-sub" style="display:block">每日运动轨迹</span>
      </span>
    </a>
    <nav class="nav-tabs" role="tablist">
      ${Object.entries(VIEWS)
        .map(
          ([key, v]) =>
            `<button class="nav-tab" role="tab" data-view="${key}" title="${v.label}">${icon(v.icon, 17)}<span>${v.label}</span></button>`,
        )
        .join('')}
    </nav>
    <div class="topbar-right">
      <div class="sync-pill" id="sync-pill" title="云端同步状态"><i class="led"></i><span>已同步</span></div>
      <button class="icon-btn" id="sound-btn" aria-pressed="true" title="声音反馈"></button>
      <button class="icon-btn" id="theme-btn" title="切换主题"></button>
      <button class="icon-btn" id="settings-btn" title="设置">${icon('settings', 18)}</button>
    </div>`;

  els.topbar.querySelectorAll('[data-view]').forEach((b) =>
    b.addEventListener('click', () => {
      location.hash = `#/${b.dataset.view}`;
    }),
  );
  els.topbar.querySelector('#sound-btn').addEventListener('click', toggleSound);
  els.topbar.querySelector('#theme-btn').addEventListener('click', toggleTheme);
  els.topbar.querySelector('#settings-btn').addEventListener('click', () =>
    openSettings({ onLock: () => showLock() }),
  );
  updateSoundBtn();
  updateThemeBtn();
  updateSync();
  updateTabs();
}

function updateTabs() {
  const name = routeName();
  els.topbar?.querySelectorAll('[data-view]').forEach((b) => {
    const on = b.dataset.view === name;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
}

function updateSync() {
  const pill = document.getElementById('sync-pill');
  if (!pill) return;
  const map = {
    saving: ['saving', '保存中…'],
    saved: ['saved', '已同步'],
    offline: ['offline', '离线缓存'],
    error: ['error', '同步失败'],
    locked: ['error', '未登录'],
    idle: ['saved', '就绪'],
  };
  const [cls, text] = map[store.status] || map.idle;
  pill.className = `sync-pill ${cls}`;
  pill.innerHTML = `<i class="led"></i><span>${text}</span>`;
  pill.title = store.message || (store.lastSavedAt ? `上次同步 ${new Date(store.lastSavedAt).toLocaleTimeString('zh-CN')}` : '云端同步状态');
}

function updateSoundBtn() {
  const btn = document.getElementById('sound-btn');
  if (!btn) return;
  const on = Boolean(store.state?.settings?.sound);
  btn.innerHTML = icon(on ? 'soundOn' : 'soundOff', 18);
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', String(on));
  btn.title = on ? '声音已开启（点击静音）' : '声音已静音（点击开启）';
}

function updateThemeBtn() {
  const btn = document.getElementById('theme-btn');
  if (!btn) return;
  const dark = document.documentElement.dataset.theme === 'dark';
  btn.innerHTML = icon(dark ? 'sun' : 'moon', 18);
  btn.title = dark ? '切换到浅色' : '切换到深色';
}

function toggleSound() {
  const on = !store.state?.settings?.sound;
  store.mutate((s) => (s.settings.sound = on), { silent: true });
  audio.setEnabled(on);
  updateSoundBtn();
  if (on) audio.play('check');
  toast(on ? '声音已开启' : '已静音', { duration: 1800 });
}

function toggleTheme() {
  const dark = document.documentElement.dataset.theme !== 'dark';
  const theme = dark ? 'dark' : 'light';
  store.mutate((s) => (s.settings.theme = theme), { silent: true });
  applyTheme(theme);
  updateThemeBtn();
}

/* ---------------- 视图 ---------------- */

function renderView() {
  if (!store.state) return;
  const name = routeName();
  store.ui.view = name;
  if (currentView !== name || !viewEl || !document.body.contains(viewEl)) {
    const fresh = document.createElement('div');
    fresh.id = 'view';
    if (viewEl && viewEl.parentNode) viewEl.parentNode.replaceChild(fresh, viewEl);
    else document.querySelector('main.shell').appendChild(fresh);
    viewEl = fresh;
    currentView = name;
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }
  const active = document.activeElement;
  const fkey = active?.getAttribute?.('data-fkey');
  let caret = null;
  try {
    caret = active?.selectionStart;
  } catch {
    caret = null;
  }
  VIEWS[name].mod.render(viewEl);
  if (fkey) {
    const el = viewEl.querySelector(`[data-fkey="${CSS.escape(fkey)}"]`);
    if (el) {
      el.focus({ preventScroll: true });
      if (caret != null && el.setSelectionRange) {
        try {
          el.setSelectionRange(caret, caret);
        } catch {
          /* number inputs 不支持 */
        }
      }
    }
  }
  updateTabs();
  updateSync();
  document.title = `${VIEWS[name].label} · DayTrace`;
}

/* ---------------- 计时器停靠条 ---------------- */

function renderDock() {
  const dock = document.getElementById('timer-dock');
  if (!dock) return;
  dock.classList.toggle('show', timer.running);
  dock.innerHTML = `${icon('timer', 18)}<b class="tnum">${fmtClock(timer.left)}</b>
    <span style="font-size:12px;opacity:.8">${esc(timer.label)}</span>
    <button class="icon-btn sm" data-dock="toggle" aria-label="暂停/继续">${icon(timer.running ? 'pause' : 'play', 15)}</button>
    <button class="icon-btn sm" data-dock="stop" aria-label="结束计时">${icon('close', 15)}</button>`;
  dock.querySelectorAll('[data-dock]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.dock === 'toggle') timer.toggle();
      else timer.reset();
    }),
  );
  if (store.state) {
    document.title = timer.running ? `${fmtClock(timer.left)} · 休息中 · DayTrace` : `${VIEWS[routeName()].label} · DayTrace`;
  }
}

/* ---------------- 密码门 ---------------- */

function showLock(message = '') {
  els.app.classList.add('hide');
  els.boot.classList.add('hide');
  els.lock.classList.remove('hide');
  document.getElementById('timer-dock').classList.remove('show');
  const err = document.getElementById('lock-error');
  err.innerHTML = message ? `${icon('info', 15)}${esc(message)}` : '';
  setTimeout(() => document.getElementById('pw')?.focus(), 120);
  document.title = 'DayTrace · 请输入访问密码';
}

function bindLock() {
  const form = document.getElementById('lock-form');
  const pw = document.getElementById('pw');
  const err = document.getElementById('lock-error');
  const submit = document.getElementById('lock-submit');
  const toggle = document.getElementById('pw-toggle');

  toggle.addEventListener('click', () => {
    const show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    toggle.innerHTML = icon(show ? 'eyeOff' : 'eye', 19);
    toggle.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
    pw.focus();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    audio.unlock();
    const value = pw.value;
    if (!value) return;
    submit.disabled = true;
    submit.textContent = '验证中…';
    err.innerHTML = '';
    try {
      const res = await api.login(value);
      auth.token = res.token;
      pw.value = '';
      audio.play('finish');
      await enterApp(true);
    } catch (error) {
      err.innerHTML = `${icon('info', 15)}${esc(error.message || '验证失败')}`;
      form.classList.remove('shake');
      void form.offsetWidth;
      form.classList.add('shake');
      audio.play('error');
      pw.select();
    } finally {
      submit.disabled = false;
      submit.textContent = '进入 DayTrace';
    }
  });
}

/* ---------------- 进入应用 ---------------- */

async function enterApp(greet = false) {
  const res = await store.load();
  if (res.locked) {
    showLock('登录状态已过期，请重新输入密码');
    return;
  }
  if (!res.ok) {
    showLock(res.error?.message || '无法连接服务器');
    return;
  }
  applyTheme(store.state.settings?.theme || 'light');
  audio.setEnabled(store.state.settings?.sound !== false);
  timer.set(Number(store.state.settings?.restDefault) || 75, { label: '组间休息' });

  els.lock.classList.add('hide');
  els.boot.classList.add('hide');
  els.app.classList.remove('hide');

  renderTopbar();
  if (!wired) {
    wired = true;
    store.subscribe((reason) => {
      if (reason === 'status') updateSync();
      else if (reason === 'locked') showLock('登录状态已过期，请重新输入密码');
      else renderView();
      updateSoundBtn();
    });
    timer.subscribe(() => {
      if (store.ui.view === 'today') todayView.onTimerTick();
      renderDock();
    });
    window.addEventListener('hashchange', renderView);
    document.addEventListener('daytrace:sound', updateSoundBtn);
    window.addEventListener('offline', () => {
      store.status = 'offline';
      updateSync();
    });
    window.addEventListener('online', () => store.flush());
  }
  if (!location.hash) location.hash = '#/today';
  renderView();
  renderDock();
  if (greet) {
    toast(`欢迎回来 — 今天是${new Date().getMonth() + 1}月${new Date().getDate()}日`, { tone: 'success', duration: 3200 });
  }
  if (res.offline) toast('当前离线，改动会保存在本机', { tone: 'danger' });
  registerSW();
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

/* ---------------- 快捷键 ---------------- */

function bindKeys() {
  document.addEventListener('keydown', (e) => {
    if (els.app.classList.contains('hide')) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (document.querySelector('.layer')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const keys = { 1: 'today', 2: 'plan', 3: 'calendar', 4: 'stats' };
    if (keys[e.key]) {
      location.hash = `#/${keys[e.key]}`;
      return;
    }
    const k = e.key.toLowerCase();
    if (k === 't') {
      store.ui.date = dateKey();
      if (routeName() !== 'today') location.hash = '#/today';
      else renderView();
    } else if (k === 'm') {
      toggleSound();
    } else if (k === 'd') {
      toggleTheme();
    } else if (e.key === ' ') {
      e.preventDefault();
      timer.toggle();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const dir = e.key === 'ArrowLeft' ? -1 : 1;
      const name = routeName();
      if (name === 'today') {
        store.ui.date = dateKey(addDays(parseKey(store.ui.date), dir));
        renderView();
      } else if (name === 'calendar' || name === 'stats') {
        store.ui.month = new Date(store.ui.month.getFullYear(), store.ui.month.getMonth() + dir, 1);
        renderView();
      }
    }
  });
}

/* ---------------- 启动 ---------------- */

async function boot() {
  els.boot = document.getElementById('boot');
  els.lock = document.getElementById('lock');
  els.app = document.getElementById('app');
  els.topbar = document.getElementById('topbar');
  viewEl = document.getElementById('view');

  initTooltips();
  bindLock();
  bindKeys();
  document.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  let session = null;
  try {
    session = await api.session();
  } catch {
    session = null;
  }
  if (session?.hint) {
    document.getElementById('lock-hint').innerHTML = `${icon('info', 14)} ${esc(session.hint)}`;
  } else if (session && session.configured === false) {
    document.getElementById('lock-hint').innerHTML =
      '服务端尚未配置访问密码：请在 Cloudflare Pages 项目中添加环境变量 <code>DAYTRACE_PASSWORD</code> 后重新部署。';
  }

  if (session?.authenticated) await enterApp();
  else showLock();
}

boot();
