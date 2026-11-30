/* DayTrace — 今日打卡 */
import { store } from '../store.js';
import { icon } from '../icons.js';
import { audio } from '../audio.js';

import { celebrate, confirmDialog, toast } from '../components.js';
import { ensureLog, resolveDay, streakInfo, summarize } from '../stats.js';
import {
  addDays,
  clamp,
  dateKey,
  esc,

  fmtMinutes,
  KIND_META,
  MEAL_ICON,
  num,
  parseKey,
  relDay,
  uid,
  WEEKDAYS,
  weekdayIndex,
} from '../util.js';
import { ring } from '../charts.js';
import { seniorCard } from '../suggestions.js';
import { openExercisePicker } from './exercise-editor.js';

const MAX_ADDED_SETS = 2;


const RPE = [
  { v: 1, label: '很轻松' },
  { v: 2, label: '轻松' },
  { v: 3, label: '适中' },
  { v: 4, label: '偏累' },
  { v: 5, label: '力竭' },
];

function defaultValue(item, idx) {
  const prev = item.sets[idx - 1];
  if (prev && num(prev.v) > 0) return num(prev.v);
  const t = item.target || {};
  if (item.mode === 'max') return num(t.max) || num(t.min) || 10;
  return num(t.max) || num(t.min) || (item.mode === 'minutes' ? 20 : item.mode === 'seconds' ? 30 : 10);
}

function writeItem(state, key, item, sets) {
  const log = ensureLog(state, key);
  if (item.extra) {
    const rec = log.extra.find((e) => e.id === item.itemId);
    if (rec) rec.sets = sets;
    return;
  }
  log.items[item.itemId] = {
    exId: item.exId,
    name: item.name,
    type: item.type,
    color: item.color,
    mode: item.mode,
    unit: item.unit,
    target: item.target,

    sets,
    ts: Date.now(),
  };
}

/* ---------------- 渲染 ---------------- */

/* 每次进入打卡页清理上次遗留的“空白新增组”：只处理今天，只删未完成且未填值的空白新增组 */
function cleanupUnusedAdded(state, key, root) {
  if (key !== dateKey() || root.__cleanedAdded) return;
  root.__cleanedAdded = true;
  const log = state.logs?.[key];
  if (!log?.items) return;
  const planDay = state.plan.week[weekdayIndex(parseKey(key))];
  if (!planDay?.items) return;
  let changed = false;
  for (const it of planDay.items) {
    const rec = log.items[it.id];
    if (!rec?.sets) continue;
    const planned = Math.max(1, num(it.sets, 1));
    if (rec.sets.length <= planned) continue;
    const kept = rec.sets
      .slice(0, planned)
      .concat(rec.sets.slice(planned).filter((s) => s.done || num(s.v) > 0));
    if (kept.length !== rec.sets.length) {
      rec.sets = kept;
      rec.ts = Date.now();
      changed = true;
    }
  }
  if (changed) store.mutate(() => {}, { silent: true });
}

export function render(root) {
  const s = store.state;
  const key = store.ui.date;
  cleanupUnusedAdded(s, key, root);
  const day = resolveDay(s, key);
  const stats = summarize(day);
  const streak = streakInfo(s);
  const kind = KIND_META[day.kind] || KIND_META.rest;
  const rel = relDay(key);
  const meals = s.plan.meals;
  const readonly = day.isPast;

  root.innerHTML = `<div class="view">
    ${
      store.status === 'offline'
        ? `<div class="banner warn">${icon('cloud', 17)}<span>离线模式：改动已存本机，恢复网络后会自动同步。</span></div>`
        : ''
    }
    <div class="daybar">
      <button class="icon-btn" data-action="date-prev" aria-label="前一天">${icon('chevronLeft', 18)}</button>
      <button class="btn subtle sm" data-action="date-today">${icon('today', 16)}今天</button>
      <button class="icon-btn" data-action="date-next" aria-label="后一天">${icon('chevronRight', 18)}</button>
      <input class="date-input" type="date" value="${key}" data-action="date-pick" data-fkey="date" aria-label="选择日期" />
      <span class="muted" style="font-size:13px">${WEEKDAYS[day.weekday]}${rel ? ` · ${rel}` : ''}</span>
${
        day.isFuture
          ? `<span class="badge" style="background:rgba(47,107,255,.12);color:var(--info)">${icon('info', 13)}未来日期</span>`
          : ''
      }
      <div class="grow"></div>
      <button class="btn ghost sm" data-action="goto-calendar">${icon('calendar', 16)}月历</button>
    </div>

    <section class="hero">
      <div class="hero-grid">
        <div>
          <p class="hero-eyebrow">${day.date.getFullYear()} · ${esc(kind.label)}日</p>
          <div class="hero-date">
            <span class="hero-day">${String(day.date.getDate()).padStart(2, '0')}</span>
            <span class="hero-month">${day.date.getMonth() + 1} 月 · ${WEEKDAYS[day.weekday]}</span>
            ${day.isPast ? `<span class="badge hero-history">${icon('book', 13)}历史</span>` : ''}
          </div>
          <h2 class="hero-title">${esc(day.title || '自由训练')}
            <span class="badge">${icon(kind.icon, 13)}${esc(kind.label)}</span>
          </h2>
          <p class="hero-note">${esc(day.note || '按自己的节奏完成今天的计划。')}</p>
          <div class="hero-stats">
            <div class="hero-stat"><b class="tnum" data-paint="hero-cardio">${stats.cardioMinutes}</b><span>有氧分钟</span></div>
            <div class="hero-stat"><b class="tnum" data-paint="hero-sets">${stats.strengthSets}<em style="font-size:13px;opacity:.6">/${stats.strengthPlanned}</em></b><span>力量组数</span></div>
            <div class="hero-stat"><b class="tnum">${streak.current}</b><span>连续天数</span></div>
            <div class="hero-stat"><b class="tnum" data-paint="hero-done">${stats.doneUnits}<em style="font-size:13px;opacity:.6">/${stats.plannedUnits}</em></b><span>完成项</span></div>
          </div>
        </div>
        <div class="hero-ring" data-paint="hero-ring">
          ${ring(stats.ratio, { size: 132, stroke: 11, color: '#9FE8B8', sub: '今日完成度' })}
        </div>
      </div>
      <div class="hero-actions">
        <button class="btn accent sm" data-action="complete-all" ${readonly ? 'disabled title="历史日期不可操作"' : ''}>${icon('check', 16)}一键完成今天</button>
        <button class="btn ghost sm" data-action="copy-yesterday" ${readonly ? 'disabled title="历史日期不可操作"' : ''}>${icon('copy', 16)}照抄昨天</button>
        <button class="btn ghost sm" data-action="goto-plan-day" ${readonly ? 'disabled title="历史日期不可操作"' : ''}>${icon('plan', 16)}调整这天计划</button>
        <button class="btn ghost sm" data-action="clear-day" ${readonly ? 'disabled title="历史日期不可操作"' : ''}>${icon('reset', 16)}清空记录</button>
      </div>
    </section>

    <div class="grid-2">
      <div class="stack">
        ${meals.enabled ? mealCard(day, stats, meals, readonly) : ''}
        ${trainingCard(day, stats, readonly)}
        ${journalCard(day)}
        ${seniorCard()}
      </div>
      <div class="side-sticky">
        ${overviewCard(day, stats, streak, s)}
        ${weekCard(s, key)}
      </div>
    </div>
  </div>`;

  bind(root);
  paint(root);
}

function mealCard(day, stats, meals, readonly) {
  const target = `${meals.min}–${meals.max} 分钟`;
  /* 历史浏览：只展示已完成的餐次，未完成的一并隐藏 */
  const shownMeals = readonly ? day.meals.filter((m) => m.done) : day.meals;
  return `<section class="card" style="--i:1">
    <div class="card-head">
      <div>
        <h3 class="card-title">${icon('sunrise', 18)}餐后有氧</h3>
        <p class="card-sub">每餐后 ${target} · ${esc(meals.activities.slice(0, 3).join(' / '))}</p>
      </div>
      <span class="badge" style="background:rgba(124,192,67,.16);color:var(--lime)" data-paint="meal-count">${stats.mealDone}/${stats.mealPlanned}</span>
    </div>
    ${
      shownMeals.length
        ? shownMeals
            .map(
              (m) => `<div class="meal-row done" data-meal="${esc(m.id)}">
              <div class="meal-ico">${icon('check', 20)}</div>
              <div class="meal-main">
                <div class="meal-name">${esc(m.label)}</div>
                <div class="meal-meta"><span>${esc(m.hint)}</span><span style="color:var(--teal);font-weight:700">已记录 ${m.minutes} 分钟</span></div>
              </div>
              <div></div>
            </div>`,
            )
            .join('')
        : '<div class="empty-mini">这一餐后还没记录</div>'
    }
    <div class="meal-summary">
      <span class="muted" style="font-size:12.5px">今日餐后合计</span>
      <div class="bar"><i data-paint="meal-bar" style="width:0%"></i></div>
      <b class="tnum" data-paint="meal-mins" style="font-size:14px">${stats.mealMinutes}</b>
      <span class="muted" style="font-size:12px">/ ${meals.min * day.meals.length}–${meals.max * day.meals.length} 分钟</span>
    </div>
  </section>`;
}

function trainingCard(day, stats, readonly) {
  const kind = KIND_META[day.kind] || KIND_META.rest;
  /* 历史浏览：完全未完成的动作整体隐藏；部分完成的只保留已完成组 */
  const shownItems = readonly
    ? day.items
        .map((it) => ({ ...it, sets: it.sets.filter((s) => s.done) }))
        .filter((it) => it.sets.length > 0)
    : day.items;
  return `<section class="card" style="--i:2">
    <div class="card-head">
      <div>
        <h3 class="card-title">${icon(kind.icon, 18)}今日训练</h3>
        <p class="card-sub">${esc(day.title)} · 已完成 <b data-paint="items-done">${stats.itemsDone}</b>/${stats.itemsPlanned} 个动作</p>
      </div>
      <button class="btn ghost sm" data-action="goto-plan-day" ${day.isPast ? 'disabled title="历史日期不可操作"' : ''}>${icon('edit', 15)}编辑</button>
    </div>
    ${
      shownItems.length
        ? shownItems.map((it) => itemBlock(it, readonly)).join('')
        : readonly
          ? '<div class="rest-day"><div class="rest-ico">' + icon('moon', 28) + '</div><h4>这一天还没有完成记录</h4><p>打开月历选别的一天，或回到今天开始打卡。</p></div>'
          : `<div class="rest-day">
              <div class="rest-ico">${icon('moon', 28)}</div>
              <h4>今天是恢复日</h4>
              <p>${esc(day.note || '恢复比硬练更重要。餐后散步照常，其余交给睡眠。')}</p>
              <button class="btn subtle sm" data-action="add-stretch">${icon('leaf', 16)}记录 10 分钟拉伸</button>
            </div>`
    }
    <div class="row" style="margin-top:14px;padding-left:8px">
      <button class="btn ghost sm" data-action="add-extra">${icon('plus', 16)}加练一个动作</button>
      <span class="muted" style="font-size:11.5px">临时加练也会进入统计</span>
    </div>
  </section>`;
}

function itemBlock(it, readonly) {
  const doneCount = it.sets.filter((x) => x.done).length;
  const complete = doneCount === it.sets.length && it.sets.length > 0;
  const plannedSets = Math.max(0, num(it.plannedSets, it.sets.length));
  const addedSets = Math.max(0, it.sets.length - plannedSets);
  const canManage = !readonly && !it.extra && !it.orphan;
  const manageBtns = it.extra
    ? `<button class="icon-btn sm danger" data-action="extra-remove" data-item="${esc(it.itemId)}" title="删除加练" aria-label="删除加练">${icon('trash', 16)}</button>`
    : canManage
      ? `${
          addedSets < MAX_ADDED_SETS
            ? `<button class="icon-btn sm" data-action="item-add-set" data-item="${esc(it.itemId)}" title="今天多加一组" aria-label="今天多加一组">${icon('plus', 16)}</button>`
            : ''
        }${
          addedSets > 0
            ? `<button class="icon-btn sm" data-action="item-remove-set" data-item="${esc(it.itemId)}" title="移除最近新增的一组" aria-label="移除最近新增的一组">${icon('minus', 16)}</button>`
            : ''
        }`
      : '';
  const targetTxt =
    it.mode === 'max'
      ? `${it.sets.length} 组 × 尽力`
      : `${it.sets.length} 组 × ${it.target.min}${it.target.max && it.target.max !== it.target.min ? `–${it.target.max}` : ''} ${it.unit}`;
  if (readonly) {
    /* 历史浏览：只读展示已完成组，隐藏输入框、完成按钮与快捷填充 */
    return `<div class="ex-item complete" style="--ex-color:${esc(it.color)}" data-item="${esc(it.itemId)}">
      <div class="ex-head">
        <div class="grow">
          <div class="ex-name"><span class="dot" style="background:${esc(it.color)}"></span>${esc(it.name)}
            ${it.extra ? '<span class="badge" style="background:rgba(242,160,61,.16);color:var(--warn)">加练</span>' : ''}
          </div>
          <div class="ex-target">${esc(targetTxt)} · <span data-paint="item-${esc(it.itemId)}">${doneCount}/${it.sets.length} 组</span></div>
          ${it.note ? `<div class="ex-note">${esc(it.note)}</div>` : ''}
        </div>
      </div>
      <div class="set-grid">
        ${it.sets
          .map(
            (set, i) => `<span class="chip tiny on">${i + 1} · ${set.v || '—'} ${esc(it.unit)}</span>`,
          )
          .join('')}
      </div>
    </div>`;
  }
  return `<div class="ex-item ${complete ? 'complete' : ''}" style="--ex-color:${esc(it.color)}" data-item="${esc(it.itemId)}">
    <div class="ex-head">
      <div class="grow">
        <div class="ex-name"><span class="dot" style="background:${esc(it.color)}"></span>${esc(it.name)}
          ${it.extra ? '<span class="badge" style="background:rgba(242,160,61,.16);color:var(--warn)">加练</span>' : ''}
        </div>
        <div class="ex-target">${esc(targetTxt)} · <span data-paint="item-${esc(it.itemId)}">${doneCount}/${it.sets.length} 组</span></div>
        ${it.note ? `<div class="ex-note">${esc(it.note)}</div>` : ''}
      </div>
      <div class="ex-actions">
        <button class="icon-btn sm" data-action="item-all" data-item="${esc(it.itemId)}" title="全部标记完成" aria-label="全部标记完成">${icon('check', 16)}</button>
        ${manageBtns}
      </div>
    </div>
    <div class="set-grid">
      ${it.sets
        .map(
          (set, i) => `<div class="set-chip ${set.done ? 'done' : ''} ${i >= plannedSets ? 'added' : ''}" data-set="${i}">
          <span class="set-idx">${i + 1}</span>
          <input class="set-input" type="number" min="0" max="9999" value="${set.v || ''}" placeholder="${
            it.mode === 'max' ? '尽力' : defaultValue(it, i)
          }" data-action="set-value" data-item="${esc(it.itemId)}" data-idx="${i}" data-fkey="v-${esc(it.itemId)}-${i}" aria-label="${esc(it.name)}第${i + 1}组${esc(it.unit)}" />
          <span class="set-unit">${esc(it.unit)}</span>
          <button class="set-toggle" data-action="set-toggle" data-item="${esc(it.itemId)}" data-idx="${i}" data-fkey="t-${esc(it.itemId)}-${i}" aria-pressed="${set.done}" aria-label="标记第${i + 1}组完成">${icon('check', 15)}</button>
        </div>`,
        )
        .join('')}
    </div>
    ${
      it.mode === 'minutes' || it.mode === 'seconds'
        ? `<div class="ex-foot"><div class="quick-mins">${
            it.mode === 'minutes'
              ? [15, 20, 25, 30, 40]
                  .map(
                    (v) =>
                      `<button class="chip tiny" data-action="quick-fill" data-item="${esc(it.itemId)}" data-value="${v}">${v} 分钟</button>`,
                  )
                  .join('')
              : [30, 40, 45, 50, 60]
                  .map(
                    (v) =>
                      `<button class="chip tiny" data-action="quick-fill" data-item="${esc(it.itemId)}" data-value="${v}">${v} 秒</button>`,
                  )
                  .join('')
          }</div></div>`
        : ''
    }
  </div>`;
}

function journalCard(day) {
  return `<section class="card" style="--i:3">
    <div class="card-head">
      <div><h3 class="card-title">${icon('book', 18)}今日感受</h3>
      <p class="card-sub">主观强度与备注，帮助以后复盘</p></div>
    </div>
    <div class="rpe-row" style="margin-bottom:14px">
      ${RPE.map(
        (r) =>
          `<button class="rpe-chip ${day.rpe === r.v ? 'on' : ''}" data-action="rpe" data-value="${r.v}" data-fkey="rpe-${r.v}"><b>${r.v}</b><span>${r.label}</span></button>`,
      ).join('')}
    </div>
    <div class="field">
      <label for="journal">备注</label>
      <textarea id="journal" data-action="journal" data-fkey="journal" maxlength="300" placeholder="膝盖感觉、睡眠、精神状态…">${esc(day.journal)}</textarea>
    </div>
  </section>`;
}


function overviewCard(day, stats, streak, s) {
  const goal = num(s.settings.goalMinutes, 45);
  return `<section class="card" style="--i:2">
    <div class="card-head"><div><h3 class="card-title">${icon('target', 18)}今日概览</h3>
    <p class="card-sub">目标 ${goal} 分钟 · 连续 ${streak.current} 天</p></div></div>
    <div class="stack" style="gap:14px">
      <div>
        <div class="spread" style="font-size:12.5px;margin-bottom:6px"><span class="muted">餐后有氧</span><b data-paint="ov-meal">${stats.mealDone}/${stats.mealPlanned}</b></div>
        <div class="bar"><i data-paint="ov-meal-bar" style="width:0%"></i></div>
      </div>
      <div>
        <div class="spread" style="font-size:12.5px;margin-bottom:6px"><span class="muted">训练完成度</span><b data-paint="ov-items">${Math.round(stats.ratio * 100)}%</b></div>
        <div class="bar violet"><i data-paint="ov-items-bar" style="width:0%"></i></div>
      </div>
      <div>
        <div class="spread" style="font-size:12.5px;margin-bottom:6px"><span class="muted">记录时长</span><b data-paint="ov-mins">${fmtMinutes(stats.totalMinutes)}</b></div>
        <div class="bar amber"><i data-paint="ov-mins-bar" style="width:0%"></i></div>
      </div>
      <div class="row" style="gap:8px;padding-top:4px;border-top:1px dashed var(--line)">
        ${icon('flame', 18, 'flame-ico')}
        <span style="font-size:13px">最长连续 <b>${streak.best}</b> 天</span>
        <div class="grow"></div>
        <span class="muted" style="font-size:11.5px">${stats.active ? '今天已打卡' : '今天还没开始'}</span>
      </div>
    </div>
  </section>`;
}

function weekCard(s, key) {
  const cur = parseKey(key);
  const monday = addDays(cur, -weekdayIndex(cur));
  const cells = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    const k = dateKey(d);
    const st = summarize(resolveDay(s, k));
    return `<button class="wm-cell ${k === key ? 'selected' : ''} ${k === dateKey() ? 'today' : ''}" data-action="pick-date" data-date="${k}">
      <div class="wm-name">${WEEKDAYS[i].replace('周', '')}</div>
      <div class="wm-num">${d.getDate()}</div>
      <div class="wm-dot" style="${st.active ? `background:${st.ratio >= 1 ? 'var(--lime)' : 'var(--teal)'}` : ''}"></div>
    </button>`;
  }).join('');
  return `<section class="card" style="--i:3">
    <div class="card-head"><div><h3 class="card-title">${icon('calendar', 18)}本周</h3>
    <p class="card-sub">点按任意一天查看或补记</p></div></div>
    <div class="week-mini">${cells}</div>
  </section>`;
}

/* ---------------- 局部刷新 ---------------- */

function paint(root) {
  const s = store.state;
  const day = resolveDay(s, store.ui.date);
  const st = summarize(day);
  const meals = s.plan.meals;
  const set = (name, text) => {
    const el = root.querySelector(`[data-paint="${name}"]`);
    if (el) el.textContent = text;
  };
  const bar = (name, ratio) => {
    const el = root.querySelector(`[data-paint="${name}"]`);
    if (el) el.style.width = `${clamp(ratio, 0, 1) * 100}%`;
  };
  set('hero-cardio', st.cardioMinutes);
  const hs = root.querySelector('[data-paint="hero-sets"]');
  if (hs) hs.innerHTML = `${st.strengthSets}<em style="font-size:13px;opacity:.6">/${st.strengthPlanned}</em>`;
  const hd = root.querySelector('[data-paint="hero-done"]');
  if (hd) hd.innerHTML = `${st.doneUnits}<em style="font-size:13px;opacity:.6">/${st.plannedUnits}</em>`;
  const ringWrap = root.querySelector('[data-paint="hero-ring"]');
  if (ringWrap) {
    const arc = ringWrap.querySelector('.ring-arc');
    const numEl = ringWrap.querySelector('.ring-num');
    if (arc) {
      const r = num(arc.getAttribute('r'));
      const c = 2 * Math.PI * r;
      arc.setAttribute('stroke-dashoffset', String(c * (1 - clamp(st.ratio, 0, 1))));
    }
    if (numEl) numEl.innerHTML = `${Math.round(st.ratio * 100)}<tspan class="ring-pct">%</tspan>`;
  }
  set('meal-count', `${st.mealDone}/${st.mealPlanned}`);
  set('meal-mins', st.mealMinutes);
  bar('meal-bar', meals.min * Math.max(1, st.mealPlanned) ? st.mealMinutes / (meals.min * Math.max(1, st.mealPlanned)) : 0);
  set('items-done', st.itemsDone);
  set('ov-meal', `${st.mealDone}/${st.mealPlanned}`);
  bar('ov-meal-bar', st.mealPlanned ? st.mealDone / st.mealPlanned : 0);
  set('ov-items', `${Math.round(st.ratio * 100)}%`);
  bar('ov-items-bar', st.ratio);
  set('ov-mins', fmtMinutes(st.totalMinutes));
  bar('ov-mins-bar', st.totalMinutes / Math.max(1, num(s.settings.goalMinutes, 45)));

  for (const it of day.items) {
    const el = root.querySelector(`.ex-item[data-item="${CSS.escape(it.itemId)}"]`);
    if (!el) continue;
    const done = it.sets.filter((x) => x.done).length;
    el.classList.toggle('complete', done === it.sets.length && it.sets.length > 0);
    const foot = el.querySelector(`[data-paint="item-${CSS.escape(it.itemId)}"]`);
    if (foot) foot.textContent = `${done}/${it.sets.length} 组`;
    it.sets.forEach((sv, i) => {
      const chip = el.querySelector(`.set-chip[data-set="${i}"]`);
      if (!chip) return;
      chip.classList.toggle('done', sv.done);
      const btn = chip.querySelector('.set-toggle');
      if (btn) btn.setAttribute('aria-pressed', String(sv.done));
    });
  }
  for (const m of day.meals) {
    const row = root.querySelector(`.meal-row[data-meal="${CSS.escape(m.id)}"]`);
    if (!row) continue;
    row.classList.toggle('done', m.done);
    const chk = row.querySelector('.meal-check');
    if (chk) {
      chk.classList.toggle('on', m.done);
      chk.setAttribute('aria-pressed', String(m.done));
    }
    const meta = row.querySelector('.meal-meta');
    if (meta)
      meta.innerHTML = `<span>${esc(m.hint)}</span>${
        m.done ? `<span style="color:var(--teal);font-weight:700">已记录 ${m.minutes} 分钟</span>` : '<span>还没动一动</span>'
      }`;
  }
}


/* ---------------- 交互 ---------------- */

function bind(root) {
  if (root.__boundToday) return;
  root.__boundToday = true;
  const key = () => store.ui.date;
  const getDay = () => resolveDay(store.state, key());
  const findItem = (id) => getDay().items.find((i) => i.itemId === id);

  const afterChange = (root, { celebrateIfFull = false } = {}) => {
    paint(root);
    if (celebrateIfFull) {
      const st = summarize(getDay());
      if (st.plannedUnits > 0 && st.doneUnits >= st.plannedUnits) {
        audio.play('complete');
        celebrate(root.querySelector('.hero-ring'));
        toast('今天全部完成，漂亮！', { tone: 'success' });
      }
    }
  };

  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    audio.unlock();

    switch (action) {
      case 'date-prev':
      case 'date-next': {
        store.ui.date = dateKey(addDays(parseKey(key()), action === 'date-prev' ? -1 : 1));
        render(root);
        break;
      }
      case 'date-today':
        store.ui.date = dateKey();
        render(root);
        break;
      case 'pick-date':
        store.ui.date = btn.dataset.date;
        render(root);
        break;
      case 'goto-calendar':
        location.hash = '#/calendar';
        break;
      case 'goto-plan-day':
        if (getDay().isPast) break;
        store.ui.planDay = weekdayIndex(parseKey(key()));
        location.hash = '#/plan';
        break;

      case 'meal-toggle': {
        const slot = btn.dataset.slot;
        const day = getDay();
        const m = day.meals.find((x) => x.id === slot);
        if (!m) break;
        const nextDone = !m.done;
        const minutes = nextDone ? m.minutes || num(store.state.plan.meals.min, 20) : m.minutes;
        store.mutate(
          (s) => {
            const log = ensureLog(s, key());
            log.meals[slot] = { done: nextDone, minutes, activity: m.activity, ts: Date.now() };
          },
          { silent: true },
        );
        const input = root.querySelector(`input[data-action="meal-minutes"][data-slot="${CSS.escape(slot)}"]`);
        if (input) input.value = minutes;
        audio.play(nextDone ? 'check' : 'uncheck');
        afterChange(root, { celebrateIfFull: nextDone });
        break;
      }
      case 'meal-step': {
        const slot = btn.dataset.slot;
        const day = getDay();
        const m = day.meals.find((x) => x.id === slot);
        const next = clamp(num(m.minutes) + num(btn.dataset.delta), 0, 240);
        store.mutate(
          (s) => {
            const log = ensureLog(s, key());
            const cur = log.meals[slot] || { done: false, activity: m.activity };
            log.meals[slot] = { ...cur, minutes: next, done: next > 0 ? true : cur.done, ts: Date.now() };
          },
          { silent: true },
        );
        const input = root.querySelector(`input[data-action="meal-minutes"][data-slot="${CSS.escape(slot)}"]`);
        if (input) input.value = next;
        audio.play('tick');
        afterChange(root);
        break;
      }
      case 'set-toggle': {
        const it = findItem(btn.dataset.item);
        if (!it) break;
        const idx = num(btn.dataset.idx);
        const sets = it.sets.map((x) => ({ ...x }));
        const nextDone = !sets[idx].done;
        if (nextDone && !num(sets[idx].v)) sets[idx].v = defaultValue(it, idx);
        sets[idx].done = nextDone;
        store.mutate((s) => writeItem(s, key(), it, sets), { silent: true });
        const input = root.querySelector(
          `input[data-action="set-value"][data-item="${CSS.escape(it.itemId)}"][data-idx="${idx}"]`,
        );
        if (input) input.value = sets[idx].v || '';
        audio.play(nextDone ? 'check' : 'uncheck');

        afterChange(root, { celebrateIfFull: nextDone });
        break;
      }
      case 'item-all': {
        const it = findItem(btn.dataset.item);
        if (!it) break;
        const allDone = it.sets.every((x) => x.done);
        const sets = it.sets.map((x, i) => ({
          v: allDone ? x.v : num(x.v) || defaultValue(it, i),
          done: !allDone,
        }));
        store.mutate((s) => writeItem(s, key(), it, sets), { silent: true });
        render(root);
        audio.play(allDone ? 'uncheck' : 'check');
        afterChange(root, { celebrateIfFull: !allDone });
        break;
      }
      case 'item-add-set': {
        const it = findItem(btn.dataset.item);
        if (!it || getDay().isPast) break;
        const planned = Math.max(0, num(it.plannedSets, it.sets.length));
        if (it.sets.length - planned >= MAX_ADDED_SETS) {
          toast(`每组最多新增 ${MAX_ADDED_SETS} 组`, { tone: 'danger', duration: 2400 });
          break;
        }
        store.checkpoint(`为「${it.name}」多加一组`);
        const sets = [...it.sets.map((x) => ({ ...x })), { v: 0, done: false }];
        store.mutate((s) => writeItem(s, key(), it, sets), { silent: true });
        render(root);
        audio.play('check');
        toast(`已为「${it.name}」新增一组`, {
          duration: 2400,
          action: '撤销',
          onAction: () => {
            store.undo();
            render(root);
          },
        });
        break;
      }
      case 'item-remove-set': {
        const it = findItem(btn.dataset.item);
        if (!it || getDay().isPast) break;
        const planned = Math.max(0, num(it.plannedSets, it.sets.length));
        if (it.sets.length <= planned) break;
        store.checkpoint(`移除「${it.name}」新增的一组`);
        const sets = it.sets.slice(0, -1).map((x) => ({ ...x }));
        store.mutate((s) => writeItem(s, key(), it, sets), { silent: true });
        render(root);
        audio.play('uncheck');
        toast('已移除最近新增的一组', {
          duration: 2400,
          action: '撤销',
          onAction: () => {
            store.undo();
            render(root);
          },
        });
        break;
      }
      case 'quick-fill': {
        const it = findItem(btn.dataset.item);
        if (!it) break;
        const v = num(btn.dataset.value);
        const sets = it.sets.map((x) => ({ v, done: true }));
        store.mutate((s) => writeItem(s, key(), it, sets), { silent: true });
        render(root);
        audio.play('check');
        afterChange(root, { celebrateIfFull: true });
        break;
      }

      case 'rpe': {
        const v = num(btn.dataset.value);
        store.mutate(
          (s) => {
            const log = ensureLog(s, key());
            log.rpe = log.rpe === v ? 0 : v;
          },
          { silent: true },
        );
        root.querySelectorAll('.rpe-chip').forEach((c) => c.classList.toggle('on', num(c.dataset.value) === getDay().rpe));
        audio.play('tick');
        break;
      }
      case 'add-stretch': {
        const ex = store.state.exercises.find((x) => x.id === 'ex_stretch') || store.state.exercises.find((x) => x.type === 'mobility');
        if (!ex) break;
        addExtra(ex, [{ v: num(ex.min, 10) || 10, done: true }]);
        break;
      }
      case 'add-extra':
        openExercisePicker({
          title: '加练一个动作',
          onPick: (ex) => {
            const v = ex.mode === 'minutes' ? num(ex.min, 20) : ex.mode === 'seconds' ? num(ex.min, 30) : num(ex.max, 10);
            addExtra(ex, Array.from({ length: Math.max(1, num(ex.sets, 1)) }, () => ({ v, done: false })));
          },
        });
        break;
      case 'extra-remove': {
        const id = btn.dataset.item;
        const it = findItem(id);
        store.checkpoint(`删除加练「${it?.name || ''}」`);
        store.mutate((s) => {
          const log = ensureLog(s, key());
          log.extra = log.extra.filter((x) => x.id !== id);
        });
        toast(`已删除加练`, {
          action: '撤销',
          onAction: () => {
            store.undo();
            render(root);
          },
        });
        break;
      }
      case 'complete-all': {
        const day = getDay();
        if (day.isPast) break;
        store.checkpoint('一键完成');
        store.mutate((s) => {
          const log = ensureLog(s, key());
          for (const m of day.meals) {
            log.meals[m.id] = {
              done: true,
              minutes: num(m.minutes) || num(s.plan.meals.min, 20),
              activity: m.activity,
              ts: Date.now(),
            };
          }
          for (const it of day.items) {
            const sets = it.sets.map((x, i) => ({ v: num(x.v) || defaultValue(it, i), done: true }));
            if (it.extra) {
              const rec = log.extra.find((x) => x.id === it.itemId);
              if (rec) rec.sets = sets;
            } else {
              log.items[it.itemId] = {
                exId: it.exId, name: it.name, type: it.type, color: it.color,
                mode: it.mode, unit: it.unit, target: it.target, sets, ts: Date.now(),
              };
            }
          }
        });
        audio.play('complete');
        celebrate(root.querySelector('.hero-ring'));
        toast('今天全部标记完成', { tone: 'success', action: '撤销', onAction: () => { store.undo(); render(root); } });
        break;
      }
      case 'copy-yesterday': {
        if (getDay().isPast) break;
        const prevKey = dateKey(addDays(parseKey(key()), -1));
        const prev = resolveDay(store.state, prevKey);
        const prevStats = summarize(prev);
        if (!prevStats.active) {
          toast('昨天没有记录可以照抄', { tone: 'danger' });
          audio.play('error');
          break;
        }
        const day = getDay();
        store.checkpoint('照抄昨天');
        store.mutate((s) => {
          const log = ensureLog(s, key());
          for (const m of day.meals) {
            const src = prev.meals.find((x) => x.id === m.id);
            if (src?.done) log.meals[m.id] = { done: true, minutes: src.minutes, activity: src.activity, ts: Date.now() };
          }
          for (const it of day.items) {
            const src = prev.items.find((x) => x.exId === it.exId);
            if (!src) continue;
            const sets = it.sets.map((x, i) => ({
              v: num(src.sets[i]?.v) || num(x.v) || defaultValue(it, i),
              done: Boolean(src.sets[i]?.done),
            }));
            writeItem(s, key(), it, sets);
          }
          if (prev.rpe) log.rpe = prev.rpe;
        });
        toast('已按昨天的记录填好今天', { tone: 'success', action: '撤销', onAction: () => { store.undo(); render(root); } });
        audio.play('check');
        break;
      }
      case 'clear-day': {
        if (getDay().isPast) break;
        const ok = await confirmDialog({
          title: '清空这一天的记录？',
          message: `${key()} 的打卡、备注与加练都会被清除，计划本身不受影响。`,
          confirmText: '清空',
          danger: true,
        });
        if (!ok) break;
        store.checkpoint('清空当天');
        store.mutate((s) => {
          delete s.logs[key()];
        });
        toast('已清空当天记录', { action: '撤销', onAction: () => { store.undo(); render(root); } });
        break;
      }
      default:
        break;
    }
  });

  root.addEventListener('input', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    if (action === 'meal-minutes') {
      const slot = el.dataset.slot;
      const v = clamp(num(el.value), 0, 240);
      const day = getDay();
      const m = day.meals.find((x) => x.id === slot);
      store.mutate(
        (s) => {
          const log = ensureLog(s, key());
          const cur = log.meals[slot] || { done: false, activity: m?.activity };
          log.meals[slot] = { ...cur, minutes: v, done: v > 0 ? true : cur.done, ts: Date.now() };
        },
        { silent: true },
      );
      paint(root);
    } else if (action === 'set-value') {
      const it = findItem(el.dataset.item);
      if (!it) return;
      const idx = num(el.dataset.idx);
      const sets = it.sets.map((x) => ({ ...x }));
      sets[idx].v = clamp(num(el.value), 0, 9999);
      store.mutate((s) => writeItem(s, key(), it, sets), { silent: true });
      paint(root);
    } else if (action === 'journal') {
      const v = el.value;
      store.mutate(
        (s) => {
          const log = ensureLog(s, key());
          log.note = v;
        },
        { silent: true },
      );
    }
  });

  root.addEventListener('change', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    if (el.dataset.action === 'date-pick') {
      if (el.value) {
        store.ui.date = el.value;
        render(root);
      }
    } else if (el.dataset.action === 'meal-activity') {
      const slot = el.dataset.slot;
      const day = getDay();
      const m = day.meals.find((x) => x.id === slot);
      store.mutate(
        (s) => {
          const log = ensureLog(s, key());
          log.meals[slot] = { done: m.done, minutes: m.minutes, activity: el.value, ts: Date.now() };
        },
        { silent: true },
      );
    }
  });
}

function addExtra(ex, sets) {
  const key = store.ui.date;
  store.mutate((s) => {
    const log = ensureLog(s, key);
    log.extra.push({
      id: uid('extra'),
      exId: ex.id,
      name: ex.name,
      type: ex.type,
      color: ex.color,
      mode: ex.mode,
      unit: ex.mode === 'seconds' ? '秒' : ex.mode === 'minutes' ? '分钟' : '次',
      target: { min: num(ex.min), max: num(ex.max) },

      sets,
      ts: Date.now(),
    });
  });
  audio.play('check');
  toast(`已加入「${ex.name}」`, { tone: 'success', duration: 2600 });
}
