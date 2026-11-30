/* DayTrace — 月历回溯 */
import { store } from '../store.js';
import { icon } from '../icons.js';
import { audio } from '../audio.js';
import { openDrawer, toast, confirmDialog } from '../components.js';
import { dayStats, monthStats, resolveDay, streakInfo, summarize } from '../stats.js';
import { dailyChart, sparkline } from '../charts.js';
import {
  addMonths,
  dateKey,
  download,
  esc,
  fmtMinutes,
  KIND_META,
  monthLabel,
  monthMatrix,
  num,
  parseKey,
  WEEKDAYS,
  WEEKDAYS_SHORT,
  weekdayIndex,
} from '../util.js';

export function render(root) {
  const s = store.state;
  const ref = store.ui.month;
  const year = ref.getFullYear();
  const month = ref.getMonth();
  const ms = monthStats(s, year, month);
  const streak = streakInfo(s);
  const cells = monthMatrix(year, month);
  const today = dateKey();

  root.innerHTML = `<div class="view">
    <div class="spread" style="margin-bottom:16px;flex-wrap:wrap">
      <div>
        <p class="eyebrow">Monthly trace</p>
        <h2 style="font-size:22px">${monthLabel(ref)}</h2>
        <p class="muted" style="font-size:13px">方块内直接显示当日已完成数据；点按任意一天查看完整计划与完成情况。</p>
      </div>
      <div class="row wrap">
        <button class="icon-btn" data-action="month-prev" aria-label="上个月">${icon('chevronLeft', 18)}</button>
        <button class="btn subtle sm" data-action="month-today">本月</button>
        <button class="icon-btn" data-action="month-next" aria-label="下个月">${icon('chevronRight', 18)}</button>
        <button class="btn ghost sm" data-action="export-csv">${icon('download', 16)}导出 CSV</button>
        <button class="btn ghost sm" data-action="goto-stats">${icon('chart', 16)}详细统计</button>
      </div>
    </div>

    <section class="card" style="--i:1;margin-bottom:16px">
      <div class="cal-head">${WEEKDAYS_SHORT.map((d) => `<span>周${d}</span>`).join('')}</div>
      <div class="cal-grid">
        ${cells
          .map((d) => {
            const key = dateKey(d);
            const out = d.getMonth() !== month;
            const st = dayStats(s, key);
            const day = resolveDay(s, key);
            const kind = KIND_META[day.kind] || KIND_META.rest;
            const full = st.plannedUnits > 0 && st.doneUnits >= st.plannedUnits;
            const future = key > today;
            /* 与历史浏览页一致：方块内只展示已完成的数据 */
            const mealDots = day.meals
              .filter((m) => m.done)
              .map(() => `<i class="on"></i>`)
              .join('');
            /* 免点击直接展示当日已完成数据：已完成动作摘要（名称 + 完成量），最多两行 */
            const doneItems = day.items
              .filter((it) => it.sets.some((x) => x.done))
              .map((it) => {
                const doneSets = it.sets.filter((x) => x.done);
                const brief =
                  it.type === 'strength'
                    ? `${doneSets.length}组`
                    : `${doneSets.reduce((a, x) => a + num(x.v), 0)}${it.unit}`;
                return { name: it.name, brief };
              });
            const doneLines =
              doneItems.length
                ? doneItems
                    .slice(0, 2)
                    .map(
                      (x) =>
                        `<i title="${esc(`${x.name} ${x.brief}`)}">${esc(x.name)} ${esc(x.brief)}</i>`,
                    )
                        .join('') +
                    (doneItems.length > 2 ? `<i class="more">等${doneItems.length}项</i>` : '')
                : st.cardioMinutes > 0
                  ? `<i>餐后${st.cardioMinutes}′</i>`
                  : '';
            return `<button class="cal-cell ${out ? 'out' : ''} ${future ? 'future' : ''} ${
              key === today ? 'today' : ''
            } ${st.active ? 'active' : ''} ${full ? 'full' : ''}" data-action="open-day" data-date="${key}"
              aria-label="${key} 已完成 ${st.doneUnits} 项">
              <span class="cal-kind" style="background:${kind.color}"></span>
              <span class="cal-num">${d.getDate()}</span>
              <span>
                ${st.active ? `<span class="cal-min">${st.totalMinutes}′</span>` : `<span class="cal-min">${future ? '' : '—'}</span>`}
                <span class="cal-dots">${mealDots}</span>
                <span class="cal-done">${doneLines}</span>
              </span>
            </button>`;
          })
          .join('')}
      </div>

    </section>

    <div class="kpi-row" style="margin-bottom:16px">
      ${kpi('打卡天数', ms.totals.activeDays, '天', `本月共 ${ms.totals.totalDays} 天`, 'var(--teal)', 'calendar', ms.perDay.map((d) => (d.active ? 1 : 0)))}
      ${kpi('有氧时长', ms.totals.cardioMinutes, '分钟', fmtMinutes(ms.totals.cardioMinutes), 'var(--lime)', 'wave', ms.perDay.map((d) => d.cardioMinutes))}
      ${kpi('力量组数', ms.totals.strengthSets, '组', `累计 ${ms.totals.reps} 次动作`, 'var(--coral)', 'dumbbell', ms.perDay.map((d) => d.strengthSets))}
      ${kpi('平均完成率', Math.round(ms.totals.ratio * 100), '%', `${ms.totals.perfectDays} 天全部完成`, 'var(--violet)', 'target', ms.perDay.map((d) => d.ratio * 100))}
      ${kpi('当前连续', streak.current, '天', `最长 ${streak.best} 天`, 'var(--amber)', 'flame', ms.perDay.map((d) => (d.active ? 1 : 0)))}
    </div>

    <section class="card" style="--i:2">
      <div class="card-head">
        <div><h3 class="card-title">${icon('chart', 18)}每日运动时长</h3>
        <p class="card-sub">堆叠 = 餐后有氧 + 训练有氧 + 力量计时；虚线为每日目标</p></div>
        <span class="badge" style="background:rgba(18,165,148,.14);color:var(--teal)">合计 ${fmtMinutes(ms.totals.totalMinutes)}</span>
      </div>
      ${dailyChart(ms.perDay, { goal: num(s.settings.goalMinutes, 45), id: 'cal' })}
    </section>
  </div>`;

  bind(root);
}

function kpi(label, value, unit, foot, color, ico, series) {
  return `<div class="kpi" style="--kpi-color:${color}">
    <div class="kpi-label">${icon(ico, 14)}${esc(label)}</div>
    <div class="kpi-value tnum">${value}<em>${esc(unit)}</em></div>
    <div class="kpi-foot">${esc(foot)}</div>
    ${sparkline(series, color)}
  </div>`;
}

/* ---------------- 单日详情 ---------------- */

export function openDayDrawer(key, { onChanged } = {}) {
  const s = store.state;
  const day = resolveDay(s, key);
  const st = summarize(day);
  const kind = KIND_META[day.kind] || KIND_META.rest;
  const d = parseKey(key);

  const body = `
    <div class="row wrap" style="gap:8px">
      <span class="badge" style="background:${kind.tint};color:${kind.color}">${icon(kind.icon, 13)}${kind.label}</span>
      <span class="badge" style="background:rgba(18,165,148,.14);color:var(--teal)">完成 ${Math.round(st.ratio * 100)}%</span>
      <span class="badge" style="background:rgba(242,160,61,.16);color:var(--warn)">${st.totalMinutes} 分钟</span>
      ${day.rpe ? `<span class="badge" style="background:rgba(124,92,255,.14);color:var(--violet)">强度 ${day.rpe}/5</span>` : ''}
    </div>
    <div>
      <p class="eyebrow" style="margin-bottom:8px">餐后有氧</p>
      ${
        day.meals.length
          ? day.meals
              .map(
                (m) => `<div class="meal-row ${m.done ? 'done' : ''}" style="margin-bottom:8px">
              <div class="meal-ico">${icon(m.done ? 'check' : 'minus', 18)}</div>
              <div><div class="meal-name">${esc(m.label)}</div>
              <div class="meal-meta">${m.done ? `${esc(m.activity)} · ${m.minutes} 分钟` : '未记录'}</div></div>
              <div></div>
            </div>`,
              )
              .join('')
          : '<div class="empty-mini">餐后有氧打卡已关闭</div>'
      }
    </div>
    <div>
      <p class="eyebrow" style="margin-bottom:8px">训练明细</p>
      ${
        day.items.length
          ? day.items
              .map((it) => {
                const done = it.sets.filter((x) => x.done).length;
                const planTxt =
                  it.extra || !num(it.target.min)
                    ? `${it.sets.length} 组`
                    : `${it.sets.length} 组 × ${it.target.min}${
                        it.target.max && it.target.max !== it.target.min ? `–${it.target.max}` : ''
                      } ${it.unit}`;
                return `<div class="ex-item ${done === it.sets.length && it.sets.length > 0 ? 'complete' : ''}" style="--ex-color:${esc(it.color)};margin-bottom:8px">
                <div class="ex-head" style="margin-bottom:8px">
                  <div class="grow"><div class="ex-name"><span class="dot" style="background:${esc(it.color)}"></span>${esc(it.name)}
                    ${it.extra ? '<span class="badge" style="background:rgba(242,160,61,.16);color:var(--warn)">加练</span>' : ''}
                  </div>
                  <div class="ex-target">${done}/${it.sets.length} 组 · 计划 ${esc(planTxt)}${it.extra ? ' · 加练' : ''}</div></div>
                </div>
                <div class="set-grid">
                  ${it.sets
                    .map(
                      (x, i) =>
                        `<span class="chip tiny ${x.done ? 'on' : ''}">${i + 1} · ${x.done ? `${x.v} ${esc(it.unit)}` : '未完成'}</span>`,
                    )
                    .join('')}
                </div>
              </div>`;
              })
              .join('')
          : '<div class="empty-mini">这一天是休息日</div>'
      }
    </div>
    ${day.journal ? `<div><p class="eyebrow" style="margin-bottom:6px">备注</p><p style="font-size:13.5px;line-height:1.7">${esc(day.journal)}</p></div>` : ''}
    ${day.note ? `<div class="lock-hint" style="font-size:12px">计划说明：${esc(day.note)}</div>` : ''}`;

  const drawer = openDrawer({
    title: `${d.getMonth() + 1} 月 ${d.getDate()} 日 · ${WEEKDAYS[day.weekday]}`,
    subtitle: day.title || kind.label,
    body,
    footer: `<button class="btn ghost sm" data-drawer="clear">${icon('reset', 15)}清空这天</button>
      <button class="btn primary sm" data-drawer="edit">${icon('edit', 15)}去打卡 / 补记</button>`,
    onMount: ({ root, close }) => {
      root.querySelector('[data-drawer="edit"]').addEventListener('click', () => {
        store.ui.date = key;
        close();
        location.hash = '#/today';
        onChanged?.();
      });
      root.querySelector('[data-drawer="clear"]').addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: '清空这一天的记录？',
          message: `${key} 的所有打卡内容会被删除。`,
          confirmText: '清空',
          danger: true,
        });
        if (!ok) return;
        store.checkpoint('清空当天');
        store.mutate((s2) => {
          delete s2.logs[key];
        });
        close();
        toast('已清空当天记录', { action: '撤销', onAction: () => store.undo() });
      });
    },
  });
  return drawer;
}

/* ---------------- CSV ---------------- */

function exportCSV() {
  const s = store.state;
  const ref = store.ui.month;
  const ms = monthStats(s, ref.getFullYear(), ref.getMonth());
  const rows = [
    ['日期', '星期', '类型', '完成率', '餐后有氧(分钟)', '训练有氧+力量(分钟)', '总时长(分钟)', '力量组数', '动作明细', '主观强度', '备注'],
  ];
  for (const key of ms.keys) {
    const day = resolveDay(s, key);
    const st = summarize(day);
    const detail = day.items
      .map((it) => `${it.name} ${it.sets.filter((x) => x.done).length}/${it.sets.length}组[${it.sets.filter((x) => x.done).map((x) => x.v).join('/')}${it.unit}]`)
      .join('; ');
    rows.push([
      key,
      WEEKDAYS[day.weekday],
      KIND_META[day.kind]?.label || '',
      `${Math.round(st.ratio * 100)}%`,
      st.mealMinutes,
      st.totalMinutes - st.mealMinutes,
      st.totalMinutes,
      st.strengthSets,
      detail,
      day.rpe || '',
      (day.journal || '').replace(/\n/g, ' '),
    ]);
  }
  const csv = rows
    .map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  download(`DayTrace-${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}.csv`, `\ufeff${csv}`, 'text/csv');
  toast('已导出本月 CSV', { tone: 'success' });
}

/* ---------------- 交互 ---------------- */

function bind(root) {
  if (root.__boundCal) return;
  root.__boundCal = true;
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    audio.unlock();
    switch (btn.dataset.action) {
      case 'month-prev':
        store.ui.month = addMonths(store.ui.month, -1);
        render(root);
        break;
      case 'month-next':
        store.ui.month = addMonths(store.ui.month, 1);
        render(root);
        break;
      case 'month-today':
        store.ui.month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        render(root);
        break;
      case 'open-day':
        openDayDrawer(btn.dataset.date, { onChanged: () => render(root) });
        break;
      case 'export-csv':
        exportCSV();
        break;
      case 'goto-stats':
        location.hash = '#/stats';
        break;
      default:
        break;
    }
  });
}
