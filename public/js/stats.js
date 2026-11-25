/* DayTrace — 派生数据：当日解析、完成度、月度统计、连续天数、成就 */
import { addDays, dateKey, MODE_UNIT, monthMatrix, num, parseKey, weekdayIndex } from './util.js';

export const blankLog = () => ({ meals: {}, items: {}, extra: [], rpe: 0, note: '', updatedAt: 0 });

export function ensureLog(state, key) {
  if (!state.logs[key]) state.logs[key] = blankLog();
  const log = state.logs[key];
  if (!log.meals) log.meals = {};
  if (!log.items) log.items = {};
  if (!log.extra) log.extra = [];
  log.updatedAt = Date.now();
  return log;
}

export const exMap = (state) => Object.fromEntries((state.exercises || []).map((e) => [e.id, e]));

/** 单位永远由计数方式推导，不采信动作库/历史记录里的冗余 unit 字段，
 *  否则计划项覆盖动作库默认方式（如把“按秒”的静蹲改成“按次数”）时会显示错误单位。 */
const unitOf = (mode) => MODE_UNIT[mode] || '次';

export function resolveDay(state, key) {
  const date = parseKey(key);
  const wd = weekdayIndex(date);
  const planDay = state.plan.week[wd] || { id: 'rest', kind: 'rest', title: '休息', note: '', items: [] };
  const log = state.logs[key] || null;
  const map = exMap(state);
  const today = dateKey();
  const isPast = key < today;
  const loggedItems = log?.items || {};
  const usePlan = !(isPast && Object.keys(loggedItems).length > 0);

  const items = [];
  if (usePlan) {
    for (const it of planDay.items || []) {
      const ex = map[it.exId];
      if (!ex) continue;
      const mode = it.mode || ex.mode;
      const rec = loggedItems[it.id];
      const count = Math.max(1, num(it.sets, 1), rec?.sets?.length || 0);
      const sets = Array.from({ length: count }, (_, i) => ({
        v: num(rec?.sets?.[i]?.v, 0),
        done: Boolean(rec?.sets?.[i]?.done),
      }));
      items.push({
        id: it.id,
        itemId: it.id,
        exId: ex.id,
        name: ex.name,
        type: ex.type,
        color: ex.color,
        mode,
        unit: unitOf(mode, ex),
        target: { min: num(it.min, ex.min), max: num(it.max, ex.max) },
        plannedSets: Math.max(1, num(it.sets, 1)),
        note: ex.note,
        sets,
        extra: false,
      });
    }
  }
  for (const [id, rec] of Object.entries(loggedItems)) {
    if (items.some((i) => i.itemId === id)) continue;
    const ex = map[rec.exId];
    const mode = rec.mode || ex?.mode || 'reps';
    items.push({
      id,
      itemId: id,
      exId: rec.exId,
      name: rec.name || ex?.name || '已删除动作',
      type: rec.type || ex?.type || 'strength',
      color: rec.color || ex?.color || '#6B7F79',
      mode,
      unit: unitOf(mode),
      target: rec.target || { min: 0, max: 0 },
      plannedSets: (rec.sets || []).length,
      note: ex?.note || '',
      sets: (rec.sets || []).map((s) => ({ v: num(s.v), done: Boolean(s.done) })),
      extra: false,
      orphan: true,
    });
  }
  for (const rec of log?.extra || []) {
    const ex = map[rec.exId];
    const mode = rec.mode || ex?.mode || 'reps';
    items.push({
      id: rec.id,
      itemId: rec.id,
      exId: rec.exId,
      name: rec.name || ex?.name || '加练',
      type: rec.type || ex?.type || 'strength',
      color: rec.color || ex?.color || '#F2A03D',
      mode,
      unit: unitOf(mode),
      target: rec.target || { min: 0, max: 0 },
      plannedSets: (rec.sets || []).length,
      note: '',
      sets: (rec.sets || []).map((s) => ({ v: num(s.v), done: Boolean(s.done) })),
      extra: true,
    });
  }

  const mealsEnabled = Boolean(state.plan.meals?.enabled);
  const meals = mealsEnabled
    ? (state.plan.meals.slots || []).map((slot) => {
        const rec = log?.meals?.[slot.id] || {};
        return {
          id: slot.id,
          label: slot.label,
          hint: slot.hint || '',
          done: Boolean(rec.done),
          minutes: num(rec.minutes, 0),
          activity: rec.activity || state.plan.meals.defaultActivity || '室内健步走',
        };
      })
    : [];

  return {
    key,
    date,
    weekday: wd,
    planDay,
    kind: planDay.kind || 'rest',
    title: planDay.title || '',
    note: planDay.note || '',
    log,
    meals,
    items,
    rpe: num(log?.rpe, 0),
    journal: log?.note || '',
    isPast,
    isToday: key === today,
    isFuture: key > today,
  };
}

export function summarize(day) {
  let plannedUnits = 0;
  let doneUnits = 0;
  let strengthSets = 0;
  let strengthPlanned = 0;
  let cardioMinutes = 0;
  let strengthSeconds = 0;
  let itemsDone = 0;
  const perExercise = {};

  for (const m of day.meals) {
    plannedUnits += 1;
    if (m.done) {
      doneUnits += 1;
      cardioMinutes += num(m.minutes);
    }
  }
  for (const it of day.items) {
    plannedUnits += it.sets.length;
    strengthPlanned += it.type === 'strength' ? it.sets.length : 0;
    let any = false;
    for (const s of it.sets) {
      if (!s.done) continue;
      any = true;
      doneUnits += 1;
      if (it.type === 'strength') strengthSets += 1;
      const v = num(s.v);
      if (it.mode === 'minutes') {
        if (it.type !== 'strength') cardioMinutes += v;
        else strengthSeconds += v * 60;
      } else if (it.mode === 'seconds') {
        if (it.type !== 'strength') cardioMinutes += v / 60;
        else strengthSeconds += v;
      }
      // 按 exId + 单位分桶：同一动作以不同方式打卡（次数 / 秒 / 分钟）时不能把数值混加
      const bucket = (perExercise[`${it.exId}|${it.unit}`] ||= {
        exId: it.exId,
        name: it.name,
        color: it.color,
        type: it.type,
        mode: it.mode,
        unit: it.unit,
        value: 0,
        sets: 0,
      });
      bucket.value += v;
      bucket.sets += 1;
    }
    if (any) itemsDone += 1;
  }
  const mealDone = day.meals.filter((m) => m.done).length;
  const totalMinutes = cardioMinutes + strengthSeconds / 60;
  return {
    plannedUnits,
    doneUnits,
    ratio: plannedUnits ? doneUnits / plannedUnits : 0,
    mealDone,
    mealPlanned: day.meals.length,
    mealMinutes: day.meals.reduce((a, m) => a + (m.done ? num(m.minutes) : 0), 0),
    cardioMinutes: Math.round(cardioMinutes),
    strengthMinutes: Math.round(strengthSeconds / 60),
    totalMinutes: Math.round(totalMinutes),
    strengthSets,
    strengthPlanned,
    itemsDone,
    itemsPlanned: day.items.length,
    active: doneUnits > 0,
    perExercise,
  };
}

export const dayStats = (state, key) => summarize(resolveDay(state, key));

export function isEmptyLog(log) {
  if (!log) return true;
  const meals = Object.values(log.meals || {}).some((m) => m.done || num(m.minutes) > 0);
  const items = Object.values(log.items || {}).some((i) => (i.sets || []).some((s) => s.done));
  const extra = (log.extra || []).length > 0;
  const note = Boolean((log.note || '').trim()) || num(log.rpe) > 0;
  return !(meals || items || extra || note);
}

/** 连续打卡：今天还没练不算断，从昨天继续往前数。 */
export function streakInfo(state, upto = dateKey()) {
  let current = 0;
  let cursor = parseKey(upto);
  const todayActive = dayStats(state, dateKey(cursor)).active;
  if (!todayActive) cursor = addDays(cursor, -1);
  for (let i = 0; i < 800; i++) {
    const s = dayStats(state, dateKey(cursor));
    if (!s.active) break;
    current += 1;
    cursor = addDays(cursor, -1);
  }
  // 最长连续
  const keys = Object.keys(state.logs || {}).sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const k of keys) {
    if (!dayStats(state, k).active) continue;
    if (prev && dateKey(addDays(parseKey(prev), 1)) === k) run += 1;
    else run = 1;
    best = Math.max(best, run);
    prev = k;
  }
  return { current, best: Math.max(best, current) };
}

export function monthKeys(year, month) {
  const days = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: days }, (_, i) => dateKey(new Date(year, month, i + 1)));
}

export function monthStats(state, year, month) {
  const keys = monthKeys(year, month);
  const today = dateKey();
  const elapsed = keys.filter((k) => k <= today);
  const perDay = keys.map((k) => ({ key: k, ...dayStats(state, k) }));
  const active = perDay.filter((d) => d.active);
  const perExercise = {};
  const weekday = Array.from({ length: 7 }, () => ({ minutes: 0, days: 0, done: 0, planned: 0 }));
  const meals = {};

  for (const d of perDay) {
    const wd = weekdayIndex(parseKey(d.key));
    weekday[wd].minutes += d.totalMinutes;
    weekday[wd].done += d.doneUnits;
    weekday[wd].planned += d.plannedUnits;
    if (d.active) weekday[wd].days += 1;
    for (const ex of Object.values(d.perExercise)) {
      // 初始 value/sets 必须为 0 再累加，否则首日的量会被计算两次
      const b = (perExercise[`${ex.exId}|${ex.unit}`] ||= { ...ex, value: 0, sets: 0 });
      b.value += ex.value;
      b.sets += ex.sets;
    }
    const day = resolveDay(state, d.key);
    for (const m of day.meals) {
      const b = (meals[m.id] ||= { id: m.id, label: m.label, done: 0, total: 0, minutes: 0 });
      if (d.key <= today) b.total += 1;
      if (m.done) {
        b.done += 1;
        b.minutes += m.minutes;
      }
    }
  }

  const totals = {
    activeDays: active.length,
    elapsedDays: elapsed.length,
    totalDays: keys.length,
    cardioMinutes: perDay.reduce((a, d) => a + d.cardioMinutes, 0),
    totalMinutes: perDay.reduce((a, d) => a + d.totalMinutes, 0),
    strengthSets: perDay.reduce((a, d) => a + d.strengthSets, 0),
    reps: Object.values(perExercise)
      .filter((e) => e.mode === 'reps' || e.mode === 'max')
      .reduce((a, e) => a + e.value, 0),
    ratio: elapsed.length
      ? elapsed.reduce((a, k) => a + dayStats(state, k).ratio, 0) / elapsed.length
      : 0,
    mealDone: perDay.reduce((a, d) => a + d.mealDone, 0),
    mealPlanned: perDay.filter((d) => d.key <= today).reduce((a, d) => a + d.mealPlanned, 0),
    perfectDays: perDay.filter((d) => d.plannedUnits > 0 && d.doneUnits >= d.plannedUnits).length,
  };
  return { year, month, keys, perDay, perExercise, weekday, meals, totals };
}

export function rangeTotals(state, keys) {
  const perExercise = {};
  let minutes = 0;
  let sets = 0;
  for (const k of keys) {
    const s = dayStats(state, k);
    minutes += s.totalMinutes;
    sets += s.strengthSets;
    for (const ex of Object.values(s.perExercise)) {
      const b = (perExercise[`${ex.exId}|${ex.unit}`] ||= { ...ex, value: 0, sets: 0 });
      b.value += ex.value;
      b.sets += ex.sets;
    }
  }
  return { perExercise, minutes, sets };
}

export function heatmapWeeks(state, weeks = 14) {
  const today = new Date();
  const end = addDays(today, 6 - weekdayIndex(today));
  const start = addDays(end, -(weeks * 7 - 1));
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i);
    const key = dateKey(d);
    const s = dayStats(state, key);
    cells.push({ key, date: d, ratio: s.ratio, minutes: s.totalMinutes, active: s.active, future: key > dateKey() });
  }
  return { cells, weeks, start, end };
}

export function monthlySeries(state, count = 6, ref = new Date()) {
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(ref.getFullYear(), ref.getMonth() - i, 1);
    const st = monthStats(state, d.getFullYear(), d.getMonth());
    out.push({
      label: `${d.getMonth() + 1}月`,
      year: d.getFullYear(),
      month: d.getMonth(),
      minutes: st.totals.totalMinutes,
      activeDays: st.totals.activeDays,
      ratio: st.totals.ratio,
      sets: st.totals.strengthSets,
    });
  }
  return out;
}

export function achievements(state) {
  const today = new Date();
  const month = monthStats(state, today.getFullYear(), today.getMonth());
  const { current, best } = streakInfo(state);
  const allKeys = Object.keys(state.logs || {});
  const all = rangeTotals(state, allKeys);
  const pushups = all.perExercise[`ex_pushup|${MODE_UNIT.reps}`]?.value || 0;
  const list = [
    { id: 'streak7', name: '七日不辍', desc: '连续打卡 7 天', value: best, target: 7, icon: 'flame', color: 'var(--coral)' },
    { id: 'streak21', name: '习惯成形', desc: '连续打卡 21 天', value: best, target: 21, icon: 'bolt', color: 'var(--amber)' },
    { id: 'month20', name: '月度全勤', desc: '本月打卡 20 天', value: month.totals.activeDays, target: 20, icon: 'calendar', color: 'var(--blue)' },
    { id: 'cardio1000', name: '千分钟有氧', desc: '累计有氧 1000 分钟', value: all.minutes, target: 1000, icon: 'wave', color: 'var(--teal)' },
    { id: 'pushup1000', name: '千次俯卧撑', desc: '累计俯卧撑 1000 次', value: pushups, target: 1000, icon: 'dumbbell', color: 'var(--violet)' },
    { id: 'perfect10', name: '完美主义', desc: '本月全部完成 10 天', value: month.totals.perfectDays, target: 10, icon: 'target', color: 'var(--lime)' },
  ];
  return list.map((a) => ({ ...a, done: a.value >= a.target, progress: Math.min(1, a.value / a.target), current }));
}

export { monthMatrix };
