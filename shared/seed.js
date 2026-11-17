/**
 * DayTrace — 初始计划种子数据
 * 完全按照用户提供的训练草案生成，服务端持有，未登录时不会下发任何计划内容。
 */

export const EXERCISE_COLORS = [
  '#E4572E', // 朱砂
  '#F2A03D', // 琥珀
  '#2F6BFF', // 电蓝
  '#12A594', // 松石
  '#8FD14F', // 青柠
  '#7C5CFF', // 紫罗
  '#D6427E', // 洋红
  '#0F3D33', // 深松
];

export function uid(prefix = 'id') {
  const rnd =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${rnd}`;
}

export const DEFAULT_EXERCISES = [
  { id: 'ex_pushup', name: '俯卧撑', type: 'strength', mode: 'reps', unit: '次', sets: 3, min: 8, max: 12, rest: 75, color: '#E4572E', note: '核心收紧，身体一条直线；可跪姿降难度。' },
  { id: 'ex_chair_squat', name: '椅子深蹲', type: 'strength', mode: 'reps', unit: '次', sets: 3, min: 10, max: 15, rest: 75, color: '#2F6BFF', note: '轻触椅面即起，膝盖不超过脚尖太多。' },
  { id: 'ex_wall_sit', name: '靠墙静蹲', type: 'strength', mode: 'seconds', unit: '秒', sets: 3, min: 30, max: 45, rest: 60, color: '#7C5CFF', note: '大腿与地面接近平行，膝盖不适可抬高角度。' },
  { id: 'ex_step_jack', name: '开合踏步', type: 'cardio', mode: 'seconds', unit: '秒', sets: 3, min: 30, max: 30, rest: 45, color: '#F2A03D', note: '低冲击版开合跳，左右交替踏步 + 手臂开合。' },
  { id: 'ex_brisk_walk', name: '快走', type: 'cardio', mode: 'minutes', unit: '分钟', sets: 1, min: 20, max: 30, rest: 0, color: '#12A594', note: '平地匀速，能说话但不能唱歌的强度。' },
  { id: 'ex_indoor_walk', name: '室内健步走', type: 'cardio', mode: 'minutes', unit: '分钟', sets: 1, min: 20, max: 30, rest: 0, color: '#8FD14F', note: '餐后 10 分钟开始，客厅往返即可。' },
  { id: 'ex_aerobics', name: '健身操', type: 'cardio', mode: 'minutes', unit: '分钟', sets: 1, min: 20, max: 30, rest: 0, color: '#D6427E', note: '跟练低冲击有氧操，注意落地缓冲。' },
  { id: 'ex_stretch', name: '拉伸放松', type: 'mobility', mode: 'minutes', unit: '分钟', sets: 1, min: 10, max: 10, rest: 0, color: '#0F3D33', note: '大腿前后侧、小腿、髋部、胸肩，每个动作 30 秒。' },
  { id: 'ex_plank', name: '平板支撑', type: 'strength', mode: 'seconds', unit: '秒', sets: 3, min: 20, max: 40, rest: 60, color: '#E4572E', note: '备选动作：臀部夹紧，不要塌腰。' },
  { id: 'ex_bridge', name: '臀桥', type: 'strength', mode: 'reps', unit: '次', sets: 3, min: 12, max: 20, rest: 60, color: '#2F6BFF', note: '备选动作：顶峰停 1 秒，感受臀部发力。' },
];

const item = (exId, sets, min, max, mode, rest) => ({
  id: uid('it'),
  exId,
  sets,
  min,
  max,
  mode: mode || null, // null = 跟随动作库
  rest,
});

export function defaultWeek() {
  return [
    {
      id: 'mon',
      kind: 'strength',
      title: '力量 · 基础',
      note: '力量为主，组间休息 60–90 秒。',
      items: [
        item('ex_pushup', 3, 8, 12, 'reps', 75),
        item('ex_chair_squat', 3, 10, 15, 'reps', 75),
        item('ex_step_jack', 3, 30, 30, 'seconds', 45),
      ],
    },
    {
      id: 'tue',
      kind: 'cardio',
      title: '有氧 · 快走',
      note: '平地、匀速，不追求速度。',
      items: [item('ex_brisk_walk', 1, 20, 30, 'minutes', 0)],
    },
    {
      id: 'wed',
      kind: 'strength',
      title: '力量 · 护膝',
      note: '深蹲改为靠墙静蹲，更护膝。',
      items: [
        item('ex_pushup', 3, 6, 10, 'reps', 75),
        item('ex_wall_sit', 3, 30, 45, 'seconds', 60),
        item('ex_step_jack', 3, 40, 40, 'seconds', 45),
      ],
    },
    {
      id: 'thu',
      kind: 'mobility',
      title: '恢复 · 拉伸',
      note: '休息或拉伸 10 分钟；膝盖不适就直接休息。',
      items: [item('ex_stretch', 1, 10, 10, 'minutes', 0)],
    },
    {
      id: 'fri',
      kind: 'strength',
      title: '力量 · 进阶',
      note: '稍微提高一点心肺强度；俯卧撑最后一组尽力。',
      items: [
        item('ex_chair_squat', 3, 12, 15, 'reps', 75),
        item('ex_pushup', 3, 0, 0, 'max', 90),
        item('ex_step_jack', 3, 50, 50, 'seconds', 45),
      ],
    },
    {
      id: 'sat',
      kind: 'cardio',
      title: '有氧 · 长距',
      note: '心率微升，能说话但不能唱歌。',
      items: [item('ex_brisk_walk', 1, 25, 40, 'minutes', 0)],
    },
    {
      id: 'sun',
      kind: 'rest',
      title: '完全休息',
      note: '恢复比硬练更重要。餐后散步照常，其余交给睡眠。',
      items: [],
    },
  ];
}

export function seedState() {
  const now = Date.now();
  return {
    version: 1,
    profile: { name: '训练者', createdAt: now },
    plan: {
      meals: {
        enabled: true,
        min: 20,
        max: 30,
        slots: [
          { id: 'breakfast', label: '早餐后', hint: '07:00 – 09:00' },
          { id: 'lunch', label: '午餐后', hint: '12:00 – 14:00' },
          { id: 'dinner', label: '晚餐后', hint: '18:00 – 20:00' },
        ],
        activities: ['室内健步走', '健身操', '快走', '踏步机'],
        defaultActivity: '室内健步走',
      },
      week: defaultWeek(),
    },
    exercises: DEFAULT_EXERCISES.map((e) => ({ ...e })),
    logs: {},
    settings: {
      theme: 'light',
      sound: true,
      restDefault: 75,
      goalMinutes: 45,
      showMealCardio: true,
    },
    meta: { seededAt: now, updatedAt: now },
  };
}
