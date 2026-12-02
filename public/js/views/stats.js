/* DayTrace — 统计洞察 */
import { store } from '../store.js';
import { icon } from '../icons.js';
import { audio } from '../audio.js';
import { monthStats } from '../stats.js';
import { hbars, sparkline } from '../charts.js';
import { addMonths, esc, monthLabel } from '../util.js';

export function render(root) {
  const s = store.state;
  const ref = store.ui.month;
  const ms = monthStats(s, ref.getFullYear(), ref.getMonth());
  const exRows = Object.values(ms.perExercise)
    .sort((a, b) => b.value - a.value)
    .map((e) => ({ ...e }));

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
      ${kpi('力量组数', ms.totals.strengthSets, '组', `动作累计 ${ms.totals.reps} 次`, 'var(--coral)', 'dumbbell', ms.perDay.map((d) => d.strengthSets))}
    </div>

    <div class="grid-2" style="margin-bottom:16px">
      <section class="card" style="--i:2">
        <div class="card-head">
          <div><h3 class="card-title">${icon('dumbbell', 18)}动作累计</h3>
          <p class="card-sub">本月每个动作的实际完成量</p></div>
        </div>
        ${hbars(exRows)}
      </section>

    </div>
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
