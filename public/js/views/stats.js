/* DayTrace — 统计洞察 */
import { store } from '../store.js';
import { icon } from '../icons.js';
import { audio } from '../audio.js';
import { achievements, heatmapWeeks, monthStats, monthlySeries, rangeTotals, streakInfo } from '../stats.js';
import { hbars, heatmap, monthCompare, ring, sparkline, trendChart, weekdayChart } from '../charts.js';
import { addMonths, esc, fmtMinutes, monthLabel, num, parseKey } from '../util.js';

export function render(root) {
  const s = store.state;
  const ref = store.ui.month;
  const ms = monthStats(s, ref.getFullYear(), ref.getMonth());
  const streak = streakInfo(s);
  const all = rangeTotals(s, Object.keys(s.logs || {}));
  const exRows = Object.values(ms.perExercise)
    .sort((a, b) => b.value - a.value)
    .map((e) => ({ ...e }));
  const meals = Object.values(ms.meals);
  const trend = ms.perDay.map((d) => ({ label: `${parseKey(d.key).getDate()} 日`, value: d.totalMinutes }));
  const series = monthlySeries(s, 6, ref);
  const hm = heatmapWeeks(s, 14);
  const ach = achievements(s);
  const empty = ms.totals.activeDays === 0;

  root.innerHTML = `<div class="view">
    <div class="spread" style="margin-bottom:16px;flex-wrap:wrap">
      <div>
        <p class="eyebrow">Insights</p>
        <h2 style="font-size:22px">${monthLabel(ref)} · 数据洞察</h2>
        <p class="muted" style="font-size:13px">所有图表都来自你的真实打卡记录。</p>
      </div>
      <div class="row wrap">
        <button class="icon-btn" data-action="month-prev" aria-label="上个月">${icon('chevronLeft', 18)}</button>
        <button class="btn subtle sm" data-action="month-today">本月</button>
        <button class="icon-btn" data-action="month-next" aria-label="下个月">${icon('chevronRight', 18)}</button>
        <button class="btn ghost sm" data-action="goto-calendar">${icon('calendar', 16)}回到月历</button>
      </div>
    </div>

    ${
      empty
        ? `<div class="banner info">${icon('info', 17)}<span>这个月还没有记录。去「今日」完成第一次打卡，或在设置中载入示例数据预览效果。</span></div>`
        : ''
    }

    <div class="kpi-row" style="margin-bottom:16px">
      ${kpi('本月打卡', ms.totals.activeDays, '天', `已过 ${ms.totals.elapsedDays} 天`, 'var(--teal)', 'calendar', ms.perDay.map((d) => (d.active ? 1 : 0)))}
      ${kpi('有氧时长', ms.totals.cardioMinutes, '分钟', fmtMinutes(ms.totals.cardioMinutes), 'var(--lime)', 'wave', ms.perDay.map((d) => d.cardioMinutes))}
      ${kpi('力量组数', ms.totals.strengthSets, '组', `动作累计 ${ms.totals.reps} 次`, 'var(--coral)', 'dumbbell', ms.perDay.map((d) => d.strengthSets))}
      ${kpi('餐后达标率', ms.totals.mealPlanned ? Math.round((ms.totals.mealDone / ms.totals.mealPlanned) * 100) : 0, '%', `${ms.totals.mealDone}/${ms.totals.mealPlanned} 餐`, 'var(--amber)', 'sunrise', ms.perDay.map((d) => d.mealDone))}
      ${kpi('历史累计', all.minutes, '分钟', `共 ${Object.keys(s.logs || {}).length} 天有记录`, 'var(--violet)', 'bolt', series.map((x) => x.minutes))}
    </div>

    <section class="card" style="--i:1;margin-bottom:16px">
      <div class="card-head">
        <div><h3 class="card-title">${icon('chart', 18)}每日时长趋势</h3>
        <p class="card-sub">单位：分钟 · 含餐后有氧与训练计时</p></div>
        <span class="badge" style="background:rgba(18,165,148,.14);color:var(--teal)">日均 ${
          ms.totals.elapsedDays ? Math.round(ms.totals.totalMinutes / ms.totals.elapsedDays) : 0
        } 分钟</span>
      </div>
      ${trendChart(trend, { id: 'st', unit: '分钟' })}
    </section>

    <div class="grid-2" style="margin-bottom:16px">
      <section class="card" style="--i:2">
        <div class="card-head">
          <div><h3 class="card-title">${icon('dumbbell', 18)}动作累计</h3>
          <p class="card-sub">本月每个动作的实际完成量</p></div>
        </div>
        ${hbars(exRows)}
      </section>
      <section class="card" style="--i:3">
        <div class="card-head">
          <div><h3 class="card-title">${icon('sunrise', 18)}餐后有氧达标</h3>
          <p class="card-sub">按已过天数计算</p></div>
        </div>
        <div class="rings-row">
          ${
            meals.length
              ? meals
                  .map((m, i) =>
                    ring(m.total ? m.done / m.total : 0, {
                      size: 92,
                      stroke: 9,
                      color: ['#8FD14F', '#12A594', '#2F6BFF'][i % 3],
                      label: m.label,
                      sub: `${m.done}/${m.total}`,
                    }),
                  )
                  .join('')
              : '<div class="empty-mini">餐后有氧打卡已关闭</div>'
          }
        </div>
        <div class="meal-summary" style="margin-top:16px">
          <span class="muted" style="font-size:12.5px">餐后总时长</span>
          <div class="bar"><i style="width:${Math.min(100, (meals.reduce((a, m) => a + m.minutes, 0) / Math.max(1, ms.totals.mealPlanned * num(s.plan.meals.min, 20))) * 100)}%"></i></div>
          <b class="tnum">${fmtMinutes(meals.reduce((a, m) => a + m.minutes, 0))}</b>
        </div>
      </section>
    </div>

    <div class="grid-2" style="margin-bottom:16px">
      <section class="card" style="--i:2">
        <div class="card-head"><div><h3 class="card-title">${icon('calendar', 18)}星期分布</h3>
        <p class="card-sub">看看哪天最容易偷懒</p></div></div>
        ${weekdayChart(ms.weekday)}
      </section>
      <section class="card" style="--i:3">
        <div class="card-head"><div><h3 class="card-title">${icon('chart', 18)}近 6 个月</h3>
        <p class="card-sub">柱高 = 总时长（分钟）</p></div></div>
        ${monthCompare(series)}
      </section>
    </div>

    <section class="card" style="--i:2;margin-bottom:16px">
      <div class="card-head">
        <div><h3 class="card-title">${icon('grid', 18)}近 14 周热力图</h3>
        <p class="card-sub">颜色越深，当天完成度越高</p></div>
        <span class="badge" style="background:rgba(242,160,61,.16);color:var(--warn)">${icon('flame', 13)}连续 ${streak.current} 天 · 最长 ${streak.best} 天</span>
      </div>
      ${heatmap(hm)}
    </section>

    <section class="card" style="--i:3">
      <div class="card-head"><div><h3 class="card-title">${icon('sparkles', 18)}里程碑</h3>
      <p class="card-sub">达成 ${ach.filter((a) => a.done).length}/${ach.length}</p></div></div>
      <div class="ach-grid">
        ${ach
          .map(
            (a) => `<div class="ach ${a.done ? 'done' : ''}">
          <div class="ach-ico" style="color:${a.color}">${icon(a.icon, 19)}</div>
          <div class="grow">
            <b>${esc(a.name)}</b>
            <p>${esc(a.desc)}</p>
            <div class="bar amber"><i style="width:${Math.round(a.progress * 100)}%"></i></div>
            <p style="margin-top:4px">${Math.round(a.value)} / ${a.target}${a.done ? ' · 已达成' : ''}</p>
          </div>
        </div>`,
          )
          .join('')}
      </div>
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

function bind(root) {
  if (root.__boundStats) return;
  root.__boundStats = true;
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
      case 'goto-calendar':
        location.hash = '#/calendar';
        break;
      default:
        break;
    }
  });
}
