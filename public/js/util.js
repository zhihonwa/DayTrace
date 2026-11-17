/* DayTrace — 通用工具 */

export const pad2 = (n) => String(n).padStart(2, '0');

export const dateKey = (d = new Date()) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const parseKey = (k) => {
  const [y, m, d] = String(k).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

export const addMonths = (d, n) => {
  const x = new Date(d.getFullYear(), d.getMonth() + n, 1);
  return x;
};

export const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
export const WEEKDAYS_SHORT = ['一', '二', '三', '四', '五', '六', '日'];

/** 0 = 周一 */
export const weekdayIndex = (d) => (d.getDay() + 6) % 7;

export const monthMatrix = (year, month) => {
  const first = new Date(year, month, 1);
  const start = addDays(first, -weekdayIndex(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};

export const sameDay = (a, b) => dateKey(a) === dateKey(b);

export const fmtCN = (d) => `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
export const monthLabel = (d) => `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`;

export const relDay = (key) => {
  const today = dateKey();
  if (key === today) return '今天';
  if (key === dateKey(addDays(new Date(), -1))) return '昨天';
  if (key === dateKey(addDays(new Date(), 1))) return '明天';
  return null;
};

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export const sum = (arr, pick = (x) => x) => arr.reduce((a, b) => a + num(pick(b)), 0);

export const uid = (prefix = 'id') =>
  `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;

export const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const debounce = (fn, ms = 300) => {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
};

export const clone = (obj) =>
  typeof structuredClone === 'function' ? structuredClone(obj) : JSON.parse(JSON.stringify(obj));

export function fmtMinutes(min) {
  const m = Math.round(num(min));
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} 小时 ${rest} 分` : `${h} 小时`;
}

export function fmtClock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
}

export function download(filename, content, mime = 'application/json') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const pct = (a, b) => (b > 0 ? clamp(a / b, 0, 1) : 0);

export function targetLabel(item, ex) {
  const mode = item.mode || ex?.mode || 'reps';
  const unit = mode === 'reps' ? '次' : mode === 'seconds' ? '秒' : mode === 'minutes' ? '分钟' : ex?.unit || '';
  const sets = num(item.sets, 1);
  if (mode === 'max') return `${sets} 组 × 尽力`;
  const min = num(item.min, ex?.min ?? 0);
  const max = num(item.max, ex?.max ?? min);
  const range = max && max !== min ? `${min}–${max}` : `${min || max}`;
  return `${sets} 组 × ${range} ${unit}`;
}

export const MODE_UNIT = { reps: '次', seconds: '秒', minutes: '分钟', max: '次', distance: '公里' };

export const KIND_META = {
  strength: { label: '力量', color: 'var(--coral)', tint: 'rgba(228,87,46,.12)', icon: 'dumbbell' },
  cardio: { label: '有氧', color: 'var(--teal)', tint: 'rgba(18,165,148,.12)', icon: 'wave' },
  mobility: { label: '恢复', color: 'var(--violet)', tint: 'rgba(124,92,255,.12)', icon: 'leaf' },
  rest: { label: '休息', color: 'var(--muted)', tint: 'rgba(107,127,121,.14)', icon: 'moon' },
};

export const MEAL_ICON = { breakfast: 'sunrise', lunch: 'sun', dinner: 'moon' };
