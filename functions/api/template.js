import { DEFAULT_EXERCISES, defaultWeek } from '../../shared/seed.js';

export async function onRequestGet() {
  return new Response(JSON.stringify({ week: defaultWeek(), exercises: DEFAULT_EXERCISES }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
