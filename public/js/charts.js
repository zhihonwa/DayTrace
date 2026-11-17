/* DayTrace — 手写 SVG 图表：无依赖、离线可用、带直接标注与纹理区分 */
import { esc, fmtMinutes, num, pad2, parseKey } from './util.js';

const C = {
  meal: '#8FD14F',
  cardio: '#12A594',
  strength: '#7C5CFF',
  line: '#E4572E',
  grid: 'currentColor',
};

const tip = (text) => `data-tip="${esc(text)}"`;

function defs(id) {
  return `<defs>
    <pattern id="hatch-${id}" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
      <rect width="6" height="6" fill="${C.strength}"/>
      <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(255,255,255,.55)" stroke-width="2.4"/>
    </pattern>
    <linearGradient id="area-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#12A594" stop-opacity=".38"/>
      <stop offset="1" stop-color="#12A594" stop-opacity="0"/>
    </linearGradient>
  </defs>`;
}

/** 每日时长堆叠柱 + 7 日移动平均 */
export function dailyChart(perDay, { goal = 45, id = 'd' } = {}) {
  const W = 720;
  const H = 240;
  const pad = { t: 18, r: 14, b: 26, l: 34 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const n = perDay.length || 30;
  const values = perDay.map((d) => num(d.totalMinutes));
  const max = Math.max(goal * 1.2, ...values, 30);
  const top = Math.ceil(max / 15) * 15;
  const bw = iw / n;
  const barW = Math.max(4, Math.min(16, bw * 0.62));
  const y = (v) => pad.t + ih - (v / top) * ih;

  const avg = values.map((_, i) => {
    const win = values.slice(Math.max(0, i - 6), i + 1);
    return win.reduce((a, b) => a + b, 0) / win.length;
  });

  let bars = '';
  perDay.forEach((d, i) => {
    const cx = pad.l + bw * i + bw / 2;
    const meal = num(d.mealMinutes);
    const train = Math.max(0, num(d.cardioMinutes) - meal);
    const strength = num(d.strengthMinutes);
    let acc = 0;
    const parts = [
      { v: meal, fill: C.meal, name: '餐后有氧' },
      { v: train, fill: C.cardio, name: '训练有氧' },
      { v: strength, fill: `url(#hatch-${id})`, name: '力量计时' },
    ];
    for (const p of parts) {
      if (p.v <= 0) continue;
      const h = (p.v / top) * ih;
      bars += `<rect x="${(cx - barW / 2).toFixed(1)}" y="${(y(acc + p.v)).toFixed(1)}" width="${barW.toFixed(
        1,
      )}" height="${Math.max(1, h).toFixed(1)}" fill="${p.fill}" rx="2"/>`;
      acc += p.v;
    }
    if (acc === 0) {
      bars += `<rect x="${(cx - barW / 2).toFixed(1)}" y="${(pad.t + ih - 2).toFixed(1)}" width="${barW.toFixed(
        1,
      )}" height="2" fill="currentColor" opacity=".16" rx="1"/>`;
    }
    const dayNum = parseKey(d.key).getDate();
    if (n <= 16 || dayNum % 3 === 1 || dayNum === n) {
      bars += `<text x="${cx.toFixed(1)}" y="${H - 8}" class="c-axis" text-anchor="middle">${dayNum}</text>`;
    }
    bars += `<rect class="c-hit" x="${(pad.l + bw * i).toFixed(1)}" y="${pad.t}" width="${bw.toFixed(
      1,
    )}" height="${ih}" fill="transparent" ${tip(
      `${d.key} · ${fmtMinutes(d.totalMinutes)}（餐后 ${Math.round(meal)} / 训练 ${Math.round(train)} / 力量 ${Math.round(
        strength,
      )}）· 完成 ${Math.round(d.ratio * 100)}%`,
    )}/>`;
  });

  let grid = '';
  for (let v = 0; v <= top; v += top / 3) {
    grid += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(
      1,
    )}" class="c-grid"/><text x="${pad.l - 8}" y="${(y(v) + 4).toFixed(1)}" class="c-axis" text-anchor="end">${Math.round(
      v,
    )}</text>`;
  }
  const goalY = y(goal);
  const path = avg.map((v, i) => `${i ? 'L' : 'M'}${(pad.l + bw * i + bw / 2).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  return `<div class="chart-scroll"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="每日运动时长">
    ${defs(id)}${grid}
    <line x1="${pad.l}" x2="${W - pad.r}" y1="${goalY.toFixed(1)}" y2="${goalY.toFixed(
      1,
    )}" stroke="${C.line}" stroke-dasharray="5 5" stroke-width="1.4" opacity=".75"/>
    <text x="${W - pad.r}" y="${(goalY - 6).toFixed(1)}" class="c-note" text-anchor="end" fill="${C.line}">目标 ${goal} 分钟</text>
    ${bars}
    <path d="${path}" fill="none" stroke="${C.line}" stroke-width="2.2" stroke-linejoin="round" opacity=".9"/>
  </svg></div>
  <div class="legend">
    <span><i style="background:${C.meal}"></i>餐后有氧</span>
    <span><i style="background:${C.cardio}"></i>训练有氧</span>
    <span><i class="hatch"></i>力量计时</span>
    <span><i class="dash" style="border-color:${C.line}"></i>7 日均值</span>
  </div>`;
}

/** 趋势面积图 */
export function trendChart(points, { id = 't', unit = '分钟', color = '#12A594' } = {}) {
  const W = 720;
  const H = 200;
  const pad = { t: 18, r: 16, b: 26, l: 36 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const vals = points.map((p) => num(p.value));
  const top = Math.max(10, Math.ceil(Math.max(...vals, 1) * 1.15));
  const x = (i) => pad.l + (points.length === 1 ? iw / 2 : (iw * i) / (points.length - 1));
  const y = (v) => pad.t + ih - (v / top) * ih;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)},${pad.t + ih} L${x(0).toFixed(1)},${pad.t + ih} Z`;
  let grid = '';
  for (let k = 0; k <= 3; k++) {
    const v = (top / 3) * k;
    grid += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" class="c-grid"/>
      <text x="${pad.l - 8}" y="${y(v) + 4}" class="c-axis" text-anchor="end">${Math.round(v)}</text>`;
  }
  const dots = points
    .map(
      (p, i) =>
        `<circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="3" fill="${color}" ${tip(
          `${p.label} · ${Math.round(p.value)} ${unit}`,
        )}/>`,
    )
    .join('');
  const labels = points
    .filter((_, i) => i % Math.ceil(points.length / 8) === 0 || i === points.length - 1)
    .map(
      (p) =>
        `<text x="${x(points.indexOf(p)).toFixed(1)}" y="${H - 8}" class="c-axis" text-anchor="middle">${esc(
          p.label,
        )}</text>`,
    )
    .join('');
  return `<div class="chart-scroll"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="趋势">
    ${defs(id)}${grid}
    <path d="${area}" fill="url(#area-${id})"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
    ${dots}${labels}
  </svg></div>`;
}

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

/** 星期分布 */
export function weekdayChart(rows) {
  const names = ['一', '二', '三', '四', '五', '六', '日'];
  const hues = ['#E4572E', '#F2A03D', '#8FD14F', '#12A594', '#2F6BFF', '#7C5CFF', '#D6427E'];
  const max = Math.max(...rows.map((r) => r.minutes), 1);
  return `<div class="wd-chart">${rows
    .map((r, i) => {
      const h = Math.max(3, (r.minutes / max) * 100);
      return `<div class="wd-col" ${tip(`周${names[i]} · ${fmtMinutes(r.minutes)} · 打卡 ${r.days} 天`)}>
        <div class="wd-bar-wrap"><div class="wd-bar" style="height:${h}%;background:${hues[i]}"></div></div>
        <div class="wd-val">${Math.round(r.minutes)}</div>
        <div class="wd-name">${names[i]}</div>
      </div>`;
    })
    .join('')}</div>`;
}

/** 热力图 */
export function heatmap({ cells, weeks }) {
  const size = 15;
  const gap = 4;
  const left = 26;
  const top = 20;
  const W = left + weeks * (size + gap);
  const H = top + 7 * (size + gap) + 6;
  const level = (c) => {
    if (c.future) return 'var(--hm-0)';
    if (!c.active) return 'var(--hm-0)';
    if (c.ratio >= 0.99) return 'var(--hm-4)';
    if (c.ratio >= 0.7) return 'var(--hm-3)';
    if (c.ratio >= 0.4) return 'var(--hm-2)';
    return 'var(--hm-1)';
  };
  let monthLabels = '';
  let lastMonth = -1;
  let rects = '';
  cells.forEach((c, i) => {
    const col = Math.floor(i / 7);
    const row = i % 7;
    const x = left + col * (size + gap);
    const y = top + row * (size + gap);
    if (row === 0 && c.date.getMonth() !== lastMonth) {
      lastMonth = c.date.getMonth();
      monthLabels += `<text x="${x}" y="12" class="c-axis">${c.date.getMonth() + 1}月</text>`;
    }
    rects += `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="4" fill="${level(c)}"
      class="hm-cell${c.key === new Date().toISOString().slice(0, 10) ? ' hm-today' : ''}" ${tip(
      `${c.key} · ${c.future ? '未到' : c.active ? fmtMinutes(c.minutes) + ' · 完成 ' + Math.round(c.ratio * 100) + '%' : '未打卡'}`,
    )}/>`;
  });
  const dayLabels = ['一', '', '三', '', '五', '', '日']
    .map((d, i) => (d ? `<text x="0" y="${top + i * (size + gap) + 12}" class="c-axis">${d}</text>` : ''))
    .join('');
  return `<div class="chart-scroll"><svg class="chart heatmap" viewBox="0 0 ${W} ${H}" style="min-width:${Math.min(
    W,
    620,
  )}px" role="img" aria-label="运动热力图">${monthLabels}${dayLabels}${rects}</svg></div>
  <div class="legend hm-legend"><span>少</span>
    <i style="background:var(--hm-0)"></i><i style="background:var(--hm-1)"></i><i style="background:var(--hm-2)"></i>
    <i style="background:var(--hm-3)"></i><i style="background:var(--hm-4)"></i><span>多</span>
  </div>`;
}

/** 月度对比 */
export function monthCompare(series) {
  const max = Math.max(...series.map((s) => s.minutes), 1);
  const hues = ['#2F6BFF', '#12A594', '#8FD14F', '#F2A03D', '#E4572E', '#7C5CFF'];
  return `<div class="mc-chart">${series
    .map((s, i) => {
      const h = Math.max(3, (s.minutes / max) * 100);
      return `<div class="mc-col" ${tip(`${s.year} 年 ${s.label} · ${fmtMinutes(s.minutes)} · 打卡 ${s.activeDays} 天`)}>
        <div class="mc-val">${Math.round(s.minutes)}</div>
        <div class="mc-bar-wrap"><div class="mc-bar" style="height:${h}%;background:${hues[i % hues.length]}"></div></div>
        <div class="mc-name">${esc(s.label)}</div>
        <div class="mc-sub">${s.activeDays} 天</div>
      </div>`;
    })
    .join('')}</div>`;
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

export { C as CHART_COLORS, pad2 };
