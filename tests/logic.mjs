/* DayTrace 数据一致性逻辑测试 — 覆盖：单位由计数方式推导、组间休息快照、
 * 统计分桶（不跨单位混加、不重复计算）、动作库/示例数据的字段一致性。
 * 运行：node tests/logic.mjs（纯函数，无需启动服务器） */
import assert from 'node:assert/strict';
import { resolveDay, summarize, monthStats, rangeTotals } from '../public/js/stats.js';
import { targetLabel } from '../public/js/util.js';
import { buildDemoLogs } from '../public/js/demo.js';

let passed = 0;
const ok = (name) => {
  passed += 1;
  console.log(`  ✓ ${name}`);
};

/* 最小可用状态：动作库中“徒手深蹲或者靠墙静蹲”默认按秒计时（与线上真实数据一致），
 * 周三计划项把它覆盖为按次数 10–12 次、组间 75 秒。 */
function makeState() {
  const emptyDay = () => ({ id: 'd', kind: 'rest', title: '', note: '', items: [] });
  const week = Array.from({ length: 7 }, emptyDay);
  week[0] = { id: 'mon', kind: 'strength', title: '力量', note: '', items: [] };
  week[2] = {
    id: 'wed',
    kind: 'strength',
    title: '力量 · 护膝',
    note: '',
    items: [{ id: 'it_squat', exId: 'ex_wall_sit', sets: 3, min: 10, max: 12, mode: 'reps', rest: 75 }],
  };
  return {
    plan: {
      meals: {
        enabled: true,
        min: 20,
        max: 30,
        slots: [{ id: 'breakfast', label: '早餐后' }],
        activities: ['室内健步走'],
        defaultActivity: '室内健步走',
      },
      week,
    },
    exercises: [
      { id: 'ex_wall_sit', name: '徒手深蹲或者靠墙静蹲', type: 'strength', mode: 'seconds', unit: '秒', sets: 3, min: 30, max: 45, rest: 60, color: '#7C5CFF', note: '' },
      { id: 'ex_pushup', name: '俯卧撑', type: 'strength', mode: 'reps', unit: '次', sets: 3, min: 8, max: 12, rest: 75, color: '#E4572E', note: '' },
    ],
    logs: {},
    settings: {},
  };
}

const rec = (over = {}) => ({
  exId: 'ex_wall_sit', name: '徒手深蹲或者靠墙静蹲', type: 'strength', color: '#7C5CFF',
  mode: 'reps', unit: '秒', target: { min: 10, max: 12 },
  sets: [{ v: 10, done: true }, { v: 11, done: true }, { v: 12, done: false }],
  ts: 1,
  ...over,
});

/* ---------- 1. 计划项覆盖动作库默认方式 → 单位必须跟随计划项 ---------- */
{
  const state = makeState();
  const day = resolveDay(state, '2026-11-18'); // 周三
  const it = day.items[0];
  assert.equal(it.mode, 'reps');
  assert.equal(it.unit, '次', '计划项按次数 → 单位是“次”而不是动作库的“秒”');
  assert.equal(it.target.min, 10);
  assert.equal(it.target.max, 12);
  assert.equal(it.rest, 75);
  ok('计划项“按次数”覆盖动作库“按秒” → 单位正确显示为 次（原始缺陷回归）');
}

/* ---------- 2. 历史记录自动纠正：存储的错误 unit / rest 快照优先 ---------- */
{
  const state = makeState();
  // 模拟修复前写入的历史记录：unit 错存为“秒”、当时组间休息 90 秒
  state.logs['2026-11-11'] = {
    meals: {},
    items: { it_old: rec({ rest: 90 }) },
    extra: [],
    rpe: 0,
    note: '',
    updatedAt: 1,
  };
  const day = resolveDay(state, '2026-11-11'); // 上周三，走 orphan 分支
  const it = day.items[0];
  assert.equal(it.orphan, true);
  assert.equal(it.unit, '次', '历史记录中错存的 unit:“秒” 不再被采信');
  assert.equal(it.rest, 90, '历史回显的组间休息取打卡当天的快照');
  ok('历史记录按 mode 纠正单位、rest 读取当天快照');
}

/* ---------- 3. 今日页：计划项 + 已有打卡记录合并时单位同样正确 ---------- */
{
  const state = makeState();
  state.logs['2026-11-18'] = {
    meals: {},
    items: { it_squat: rec() },
    extra: [],
    rpe: 0,
    note: '',
    updatedAt: 1,
  };
  const day = resolveDay(state, '2026-11-18');
  const it = day.items[0];
  assert.equal(it.unit, '次');
  assert.equal(it.sets.length, 3);
  assert.equal(it.sets[0].done, true);
  ok('今日已打卡的计划项单位/目标合并正确');
}

/* ---------- 4. 统计分桶：同一动作“次数”与“秒”不混加 ---------- */
{
  const state = makeState();
  state.logs['2026-11-18'] = {
    meals: {},
    items: { it_squat: rec() }, // reps：10 + 11 = 21 次
    extra: [
      { id: 'extra_1', exId: 'ex_wall_sit', name: '徒手深蹲或者靠墙静蹲', type: 'strength', color: '#7C5CFF', mode: 'seconds', unit: '秒', target: { min: 30, max: 45 }, rest: 60, sets: [{ v: 60, done: true }], ts: 1 },
    ],
    rpe: 0,
    note: '',
    updatedAt: 1,
  };
  const st = summarize(resolveDay(state, '2026-11-18'));
  const buckets = Object.values(st.perExercise).filter((b) => b.exId === 'ex_wall_sit');
  assert.equal(buckets.length, 2, '同一动作按单位分成两个桶');
  const reps = buckets.find((b) => b.unit === '次');
  const secs = buckets.find((b) => b.unit === '秒');
  assert.equal(reps.value, 21);
  assert.equal(secs.value, 60);
  assert.equal(st.cardioMinutes, 0);
  assert.equal(st.strengthMinutes, 1, 'seconds 计入力量时长、reps 次数不混入');
  assert.equal(st.totalMinutes, 1);
  ok('动作累计按单位分桶，次数与秒数不再混加');
}

/* ---------- 5. 月度/区间汇总：不再重复计算首日 ---------- */
{
  const state = makeState();
  state.logs['2026-11-17'] = {
    meals: {}, items: { it_a: rec({ exId: 'ex_pushup', name: '俯卧撑', color: '#E4572E', unit: '次', target: { min: 8, max: 12 }, sets: [{ v: 10, done: true }] }) },
    extra: [], rpe: 0, note: '', updatedAt: 1,
  };
  state.logs['2026-11-18'] = {
    meals: {}, items: { it_b: rec({ exId: 'ex_pushup', name: '俯卧撑', color: '#E4572E', unit: '次', target: { min: 8, max: 12 }, sets: [{ v: 10, done: true }] }) },
    extra: [], rpe: 0, note: '', updatedAt: 1,
  };
  const ms = monthStats(state, 2026, 10);
  const b = ms.perExercise['ex_pushup|次'];
  assert.equal(b.value, 20, `两天各 10 次 → 累计 20（修复前首日被双倍计算为 30）`);
  const all = rangeTotals(state, ['2026-11-17', '2026-11-18']);
  assert.equal(all.perExercise['ex_pushup|次'].value, 20);
  assert.equal(all.sets, 2);
  ok('月度/历史汇总不再把首日量算两遍');
}

/* ---------- 6. 力量 + 分钟计时的时长计入统计 ---------- */
{
  const state = makeState();
  // 周一以“分钟”方式打卡了一个力量动作（10 分钟，已完成）
  state.logs['2026-11-16'] = {
    meals: {},
    items: {
      it_plank_min: rec({
        exId: 'ex_pushup', name: '俯卧撑', color: '#E4572E',
        mode: 'minutes', unit: '分钟', target: { min: 10, max: 10 },
        sets: [{ v: 10, done: true }],
      }),
    },
    extra: [], rpe: 0, note: '', updatedAt: 1,
  };
  const st = summarize(resolveDay(state, '2026-11-16'));
  assert.equal(st.cardioMinutes, 0);
  assert.equal(st.strengthMinutes, 10, '力量类分钟计时不被丢弃');
  assert.equal(st.totalMinutes, 10);
  ok('力量 + 分钟计时的时长计入总时长');
}

/* ---------- 7. targetLabel 单位与 mode 一致 ---------- */
{
  assert.equal(targetLabel({ sets: 3, min: 10, max: 12, mode: 'reps' }, { mode: 'seconds', unit: '秒', min: 30, max: 45 }), '3 组 × 10–12 次');
  assert.equal(targetLabel({ sets: 3, min: 30, max: 45, mode: 'seconds' }, null), '3 组 × 30–45 秒');
  assert.equal(targetLabel({ sets: 2, min: 0, max: 0, mode: 'max' }, null), '2 组 × 尽力');
  assert.equal(targetLabel({ sets: 1, min: 20, max: 30, mode: 'minutes' }, null), '1 组 × 20–30 分钟');
  ok('动作库卡片 / 选择器的目标文案单位全部跟随 mode');
}

/* ---------- 8. 示例数据生成器：unit 与 mode 匹配、带 rest 快照 ---------- */
{
  const logs = buildDemoLogs(makeState(), 40);
  let items = 0;
  let extras = 0;
  for (const log of Object.values(logs)) {
    for (const r of Object.values(log.items)) {
      const expected = r.mode === 'seconds' ? '秒' : r.mode === 'minutes' ? '分钟' : '次';
      assert.equal(r.unit, expected);
      assert.ok(Number.isFinite(r.rest), '主体记录带 rest 快照');
      items += 1;
    }
    for (const r of log.extra) {
      const expected = r.mode === 'seconds' ? '秒' : r.mode === 'minutes' ? '分钟' : '次';
      assert.equal(r.unit, expected, '加练记录 unit 由 mode 推导');
      extras += 1;
    }
  }
  assert.ok(items > 0 && extras > 0, '示例数据覆盖了主体与加练记录');
  ok(`示例数据字段一致性校验通过（${items} 条主体 / ${extras} 条加练）`);
}

console.log(`\n逻辑测试通过：${passed} 组断言全部 OK`);