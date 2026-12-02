/* DayTrace — 手写 SVG 图表：无依赖、离线可用 */
import { esc, num, pad2 } from './util.js';

const tip = (text) => `data-tip="${esc(text)}"`;

/** 横向条形：动作累计量，直接标注 */
export function hbars(rows, { empty = '这个月还没有记录' } = {}) {
  if (!rows.length) return `<div class="empty-mini">${esc(empty)}</div>`;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return `<div class="hbars">${rows
    .map((r) => {
      const w = Math.max(2, (r.value / max) * 100);
      return `<div class="hbar" ${tip(`${r.name}：${Math.round(r.value)} ${r.unit} · ${r.sets} 组`)}>
        <div class="hbar-head"><span class="dot" style="background:${r.color}"></span><span class="hbar-name">${esc(
          r.name,
        )}</span><span class="hbar-val">${Math.round(r.value)}<em>${esc(r.unit)}</em></span></div>
        <div class="hbar-track"><div class="hbar-fill" style="width:${w}%;background:${r.color}"></div></div>
      </div>`;
    })
    .join('')}</div>`;
}

/** 环形进度（可多枚） */
export function ring(value, { size = 96, stroke = 9, color = 'var(--teal)', label = '', sub = '' } = {}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, num(value)));
  return `<div class="ring-wrap" style="width:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="ring">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".13" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
        stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - v)).toFixed(2)}"
        transform="rotate(-90 ${size / 2} ${size / 2})" class="ring-arc"/>
      <text x="50%" y="50%" text-anchor="middle" dy=".1em" class="ring-num">${Math.round(v * 100)}<tspan class="ring-pct">%</tspan></text>
      ${sub ? `<text x="50%" y="${size / 2 + 17}" text-anchor="middle" class="ring-sub">${esc(sub)}</text>` : ''}
    </svg>
    ${label ? `<div class="ring-label">${esc(label)}</div>` : ''}
  </div>`;
}

export function sparkline(values, color = '#12A594', w = 96, h = 28) {
  const vals = values.map((v) => num(v));
  const max = Math.max(...vals, 1);
  const min = Math.min(...vals, 0);
  const span = max - min || 1;
  const pts = vals.map((v, i) => {
    const x = (w * i) / Math.max(1, vals.length - 1);
    const y = h - ((v - min) / span) * (h - 4) - 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

export { pad2 };
