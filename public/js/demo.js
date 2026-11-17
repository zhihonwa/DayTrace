/* DayTrace — 示例历史生成器（纯函数，服务端预览与「载入示例数据」共用） */
import { addDays, dateKey, weekdayIndex, uid } from './util.js';

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NOTES = [
  '状态不错，最后一组还能多做两个。',
  '膝盖有点酸，深蹲减轻了幅度。',
  '晚饭后多走了 5 分钟，睡眠好一些。',
  '有点累，把组间休息拉长到 90 秒。',
  '空腹感明显，午餐后散步最舒服。',
  '今天节奏很稳，呼吸没有乱。',
  '加班回来晚了，只完成了一半。',
  '靠墙静蹲比上周多坚持了 10 秒。',
];

/**
 * @param {object} state 含 plan / exercises 的状态
 * @param {number} days  生成多少天（含今天）
 */
export function buildDemoLogs(state, days = 84) {
  const rnd = mulberry32(20261111);
  const logs = {};
  const today = new Date();
  const exById = Object.fromEntries(state.exercises.map((e) => [e.id, e]));
  const activities = state.plan.meals.activities || ['室内健步走'];

  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const key = dateKey(date);
    const progress = (days - 1 - i) / Math.max(1, days - 1);
    const wd = weekdayIndex(date);
    const day = state.plan.week[wd];
    const isToday = i === 0;

    // 一次「感冒停练」的小缺口，让热力图更真实
    if (i >= 38 && i <= 40) continue;
    if (!isToday && rnd() < 0.07) continue;

    const log = { meals: {}, items: {}, extra: [], rpe: 0, note: '', updatedAt: date.getTime() };
    const mealP = isToday ? { breakfast: 1, lunch: 0, dinner: 0 } : { breakfast: 0.78, lunch: 0.83, dinner: 0.9 };

    for (const slot of state.plan.meals.slots) {
      const done = rnd() < (mealP[slot.id] ?? 0.82);
      const minutes = done ? 20 + Math.floor(rnd() * 11) : 0;
      log.meals[slot.id] = {
        done,
        minutes,
        activity: activities[Math.floor(rnd() * Math.min(3, activities.length))] || activities[0],
        ts: done ? date.getTime() : 0,
      };
    }

    const trainP = day.kind === 'rest' ? 0 : day.kind === 'mobility' ? 0.55 : 0.88;
    if (!isToday && rnd() < trainP) {
      const partial = rnd() < 0.18;
      day.items.forEach((item, idx) => {
        const ex = exById[item.exId];
        if (!ex) return;
        const mode = item.mode || ex.mode;
        const unit = mode === 'seconds' ? '秒' : mode === 'minutes' ? '分钟' : '次';
        const lo = Number(item.min ?? ex.min ?? 0);
        const hi = Number(item.max ?? ex.max ?? lo);
        const sets = Number(item.sets || 1);
        const arr = [];
        for (let s = 0; s < sets; s++) {
          const skip = partial && s >= sets - 1 && idx > 0;
          let v;
          if (mode === 'max') v = Math.round(9 + progress * 6 + rnd() * 3);
          else if (mode === 'minutes') v = Math.round(lo + rnd() * Math.max(0, hi - lo));
          else v = Math.round(lo + progress * Math.max(0, hi - lo) * 0.85 + rnd() * 2);
          arr.push({ v: skip ? 0 : v, done: !skip });
        }
        log.items[item.id] = {
          exId: ex.id,
          name: ex.name,
          type: ex.type,
          color: ex.color,
          mode,
          unit,
          target: { min: lo, max: hi },
          rest: Number(item.rest ?? ex.rest ?? 0),
          sets: arr,
          ts: date.getTime(),
        };
      });
      log.rpe = 2 + Math.floor(rnd() * 3);
      if (rnd() < 0.22) log.note = NOTES[Math.floor(rnd() * NOTES.length)];
      if (day.kind === 'strength' && rnd() < 0.15) {
        const ex = exById['ex_plank'] || state.exercises[0];
        log.extra.push({
          id: uid('ex'),
          exId: ex.id,
          name: ex.name,
          type: ex.type,
          color: ex.color,
          mode: ex.mode,
          unit: ex.mode === 'seconds' ? '秒' : ex.mode === 'minutes' ? '分钟' : '次',
          rest: Number(ex.rest ?? 0),
          sets: [
            { v: 30, done: true },
            { v: 25, done: true },
          ],
          ts: date.getTime(),
        });
      }
    }

    const anyDone =
      Object.values(log.meals).some((m) => m.done) ||
      Object.values(log.items).some((it) => it.sets.some((s) => s.done)) ||
      log.extra.length > 0;
    if (anyDone) logs[key] = log;
  }
  return logs;
}
