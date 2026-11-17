/* DayTrace — 通用交互组件：Toast / 模态 / 抽屉 / 提示 / 彩带 */
import { esc, uid } from './util.js';
import { icon } from './icons.js';
import { audio } from './audio.js';

const layers = [];
let scrollLocks = 0;

function lockScroll(on) {
  scrollLocks += on ? 1 : -1;
  scrollLocks = Math.max(0, scrollLocks);
  document.body.classList.toggle('no-scroll', scrollLocks > 0);
}

function pushLayer(el, close) {
  const layer = { el, close };
  layers.push(layer);
  return layer;
}

function removeLayer(layer) {
  const i = layers.indexOf(layer);
  if (i >= 0) layers.splice(i, 1);
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && layers.length) {
    e.stopPropagation();
    layers[layers.length - 1].close();
  }
});

/* ---------------- Toast ---------------- */
export function toast(message, { action, onAction, tone = 'default', duration = 4600 } = {}) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast toast-${tone}`;
  el.innerHTML = `<span class="toast-ico">${icon(
    tone === 'danger' ? 'info' : tone === 'success' ? 'check' : 'info',
    17,
  )}</span><span class="toast-msg">${esc(message)}</span>${
    action ? `<button class="toast-action" type="button">${esc(action)}</button>` : ''
  }<button class="toast-close" type="button" aria-label="关闭">${icon('close', 15)}</button>`;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  let timer = setTimeout(dismiss, duration);
  function dismiss() {
    clearTimeout(timer);
    el.classList.remove('in');
    el.addEventListener('transitionend', () => el.remove(), { once: true });
    setTimeout(() => el.remove(), 400);
  }
  el.querySelector('.toast-close').addEventListener('click', dismiss);
  const act = el.querySelector('.toast-action');
  if (act)
    act.addEventListener('click', () => {
      dismiss();
      onAction?.();
    });
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  el.addEventListener('mouseleave', () => {
    timer = setTimeout(dismiss, 1800);
  });
  return dismiss;
}

/* ---------------- Modal ---------------- */
export function openModal({ title, subtitle = '', body = '', actions = [], size = 'md', onMount, tone = '' }) {
  const root = document.getElementById('modal-root');
  const wrap = document.createElement('div');
  wrap.className = 'layer modal-layer';
  const id = uid('m');
  wrap.innerHTML = `<div class="scrim" data-close></div>
    <div class="modal modal-${size} ${tone}" role="dialog" aria-modal="true" aria-labelledby="${id}">
      <header class="modal-head">
        <div><h3 id="${id}">${esc(title)}</h3>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
        <button class="icon-btn" type="button" data-close aria-label="关闭">${icon('close', 18)}</button>
      </header>
      <div class="modal-body">${body}</div>
      ${
        actions.length
          ? `<footer class="modal-foot">${actions
              .map(
                (a, i) =>
                  `<button class="btn ${a.variant || 'ghost'}" type="button" data-act="${i}">${
                    a.icon ? icon(a.icon, 17) : ''
                  }${esc(a.label)}</button>`,
              )
              .join('')}</footer>`
          : ''
      }
    </div>`;
  root.appendChild(wrap);
  lockScroll(true);
  requestAnimationFrame(() => wrap.classList.add('in'));
  const layer = pushLayer(wrap, close);
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    wrap.classList.remove('in');
    removeLayer(layer);
    lockScroll(false);
    setTimeout(() => wrap.remove(), 240);
  }
  wrap.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  actions.forEach((a, i) => {
    const btn = wrap.querySelector(`[data-act="${i}"]`);
    btn?.addEventListener('click', () => a.onClick?.({ close, root: wrap }));
  });
  const focusable = wrap.querySelector('input, select, textarea, button:not([data-close])');
  setTimeout(() => focusable?.focus(), 60);
  trapFocus(wrap);
  onMount?.({ root: wrap, close });
  audio.play('open');
  return { close, root: wrap };
}

export function confirmDialog({
  title = '确认操作',
  message = '',
  confirmText = '确认',
  cancelText = '取消',
  danger = false,
} = {}) {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal({
      title,
      size: 'sm',
      tone: danger ? 'modal-danger' : '',
      body: `<p class="confirm-text">${esc(message)}</p>`,
      actions: [
        {
          label: cancelText,
          variant: 'ghost',
          onClick: ({ close }) => {
            done = true;
            close();
            resolve(false);
          },
        },
        {
          label: confirmText,
          variant: danger ? 'danger' : 'primary',
          onClick: ({ close }) => {
            done = true;
            close();
            resolve(true);
          },
        },
      ],
    });
    const observer = new MutationObserver(() => {
      if (!document.body.contains(m.root) && !done) {
        observer.disconnect();
        resolve(false);
      }
    });
    observer.observe(document.getElementById('modal-root'), { childList: true });
  });
}

/* ---------------- Drawer ---------------- */
export function openDrawer({ title, subtitle = '', body = '', onMount, footer = '' }) {
  const root = document.getElementById('drawer-root');
  const wrap = document.createElement('div');
  wrap.className = 'layer drawer-layer';
  wrap.innerHTML = `<div class="scrim" data-close></div>
    <aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="drawer-head">
        <div><h3>${esc(title)}</h3>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
        <button class="icon-btn" type="button" data-close aria-label="关闭">${icon('close', 18)}</button>
      </header>
      <div class="drawer-body">${body}</div>
      ${footer ? `<footer class="drawer-foot">${footer}</footer>` : ''}
    </aside>`;
  root.appendChild(wrap);
  lockScroll(true);
  requestAnimationFrame(() => wrap.classList.add('in'));
  const layer = pushLayer(wrap, close);
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    wrap.classList.remove('in');
    removeLayer(layer);
    lockScroll(false);
    setTimeout(() => wrap.remove(), 280);
  }
  wrap.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  trapFocus(wrap);
  onMount?.({ root: wrap, close });
  audio.play('open');
  return { close, root: wrap };
}

function trapFocus(wrap) {
  wrap.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const items = [...wrap.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')].filter(
      (el) => !el.disabled && el.offsetParent !== null,
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
}

/* ---------------- Tooltip ---------------- */
export function initTooltips() {
  const el = document.createElement('div');
  el.className = 'chart-tip';
  el.setAttribute('role', 'tooltip');
  document.body.appendChild(el);
  let current = null;
  const show = (target, x, y) => {
    el.textContent = target.getAttribute('data-tip');
    el.classList.add('in');
    const rect = el.getBoundingClientRect();
    const left = Math.min(window.innerWidth - rect.width - 12, Math.max(12, x - rect.width / 2));
    const top = Math.max(12, y - rect.height - 14);
    el.style.transform = `translate(${left}px, ${top}px)`;
  };
  document.addEventListener('pointermove', (e) => {
    const target = e.target instanceof Element ? e.target.closest('[data-tip]') : null;
    if (target) {
      current = target;
      show(target, e.clientX, e.clientY);
    } else if (current) {
      current = null;
      el.classList.remove('in');
    }
  });
  document.addEventListener('pointerdown', (e) => {
    const target = e.target instanceof Element ? e.target.closest('[data-tip]') : null;
    if (target) show(target, e.clientX, e.clientY);
  });
  window.addEventListener('scroll', () => el.classList.remove('in'), { passive: true });
}

/* ---------------- 完成彩带 ---------------- */
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function celebrate(originEl) {
  if (reduceMotion()) return;
  const canvas = document.getElementById('fx');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const resize = () => {
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
  };
  resize();
  const rect = originEl?.getBoundingClientRect?.() || { left: window.innerWidth / 2, top: 160, width: 0, height: 0 };
  const ox = (rect.left + rect.width / 2) * dpr;
  const oy = (rect.top + rect.height / 2) * dpr;
  const colors = ['#E4572E', '#F2A03D', '#8FD14F', '#12A594', '#2F6BFF', '#7C5CFF', '#D6427E'];
  const parts = Array.from({ length: 90 }, () => {
    const a = Math.random() * Math.PI * 2;
    const sp = (3 + Math.random() * 8) * dpr;
    return {
      x: ox,
      y: oy,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 4 * dpr,
      w: (4 + Math.random() * 6) * dpr,
      h: (6 + Math.random() * 8) * dpr,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      color: colors[(Math.random() * colors.length) | 0],
      life: 1,
    };
  });
  let raf = 0;
  const start = performance.now();
  const tick = (now) => {
    const t = (now - start) / 1000;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = 0;
    for (const p of parts) {
      p.vy += 0.32 * dpr;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life = Math.max(0, 1 - t / 2.1);
      if (p.life <= 0 || p.y > canvas.height + 40) continue;
      alive++;
      ctx.save();
      ctx.globalAlpha = p.life;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (alive > 0 && t < 2.4) raf = requestAnimationFrame(tick);
    else {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };
  raf = requestAnimationFrame(tick);
}
