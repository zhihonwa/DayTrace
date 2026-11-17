import { seedState } from './seed.js';

export const STATE_KEY = 'state:v1';
export const MAX_BYTES = 2_000_000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 只做结构性防御，不改变用户的计划内容。 */
export function sanitize(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('数据格式不正确');
  const base = seedState();
  const out = {
    version: 1,
    profile: { ...base.profile, ...(input.profile || {}) },
    plan: {
      meals: { ...base.plan.meals, ...(input.plan?.meals || {}) },
      week: Array.isArray(input.plan?.week) ? input.plan.week.slice(0, 7) : base.plan.week,
    },
    exercises: Array.isArray(input.exercises) ? input.exercises.slice(0, 200) : base.exercises,
    logs: {},
    settings: { ...base.settings, ...(input.settings || {}) },
    meta: { ...base.meta, ...(input.meta || {}) },
  };
  if (!Array.isArray(out.plan.meals.slots)) out.plan.meals.slots = base.plan.meals.slots;
  if (!Array.isArray(out.plan.meals.activities)) out.plan.meals.activities = base.plan.meals.activities;
  const logs = input.logs && typeof input.logs === 'object' ? input.logs : {};
  const keys = Object.keys(logs).filter((k) => DATE_RE.test(k)).sort();
  for (const k of keys.slice(-4000)) {
    const v = logs[k];
    if (v && typeof v === 'object') out.logs[k] = v;
  }
  const size = JSON.stringify(out).length;
  if (size > MAX_BYTES) throw new Error('数据过大，请导出备份后清理历史');
  return out;
}

export async function readState(env) {
  const raw = env.DAYTRACE_KV ? await env.DAYTRACE_KV.get(STATE_KEY, 'json') : null;
  if (!raw || !raw.data) {
    return { rev: 0, updatedAt: 0, data: seedState(), fresh: true };
  }
  return { rev: raw.rev || 0, updatedAt: raw.updatedAt || 0, data: raw.data, fresh: false };
}

export async function writeState(env, data, rev) {
  const next = { rev: (rev || 0) + 1, updatedAt: Date.now(), data };
  if (env.DAYTRACE_KV) {
    await env.DAYTRACE_KV.put(STATE_KEY, JSON.stringify(next));
  }
  return next;
}
