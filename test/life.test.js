import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { weekStart, addWeeks, normalise } = await import('../core/public/train.js');
const { demoData } = await import('../core/public/demo.js');
const { buildRings } = await import('../apps/rings/public/rings.js');
const L = await import('../apps/rings/public/life.js');
const { treeSVG } = await import('../apps/rings/public/tree.js');

const W0 = weekStart(new Date(2026, 0, 7, 12).getTime());
const ids = { bench: 'chest', row: 'lats', squat: 'quadriceps', ohp: 'shoulders', curl: 'biceps', plank: 'abdominals' };
const templates = Object.entries(ids).map(([id, m]) => ({ id, title: id, type: 'weight_reps', primary_muscle_group: m }));
const wo = (w, day, list = Object.keys(ids)) => ({ id: `${w}-${day}`, title: '', start_time: new Date(addWeeks(W0, w) + (day * 24 + 18) * 36e5).toISOString(), exercises: list.map(id => ({ title: id, exercise_template_id: id, sets: [1, 2, 3].map(() => ({ type: 'normal', weight_kg: 50, reps: 8 })) })) });
// pattern: workouts per week; the last entry is the live week, seen on `day`
const run = (pattern, goal = 2, day = 6.9) => {
  const list = pattern.flatMap((n, w) => Array.from({ length: n }, (_, d) => wo(w, d)));
  const now = addWeeks(W0, pattern.length - 1) + day * 864e5;
  const R = buildRings(normalise({ workouts: list, templates }), now);
  return L.live(R, () => goal, now);
};

test('meeting the goal builds health and streak; growth never goes down', () => {
  const s = run([2, 2, 0, 0, 0, 1]);
  assert.ok(s[1].health > s[0].health); assert.equal(s[1].streak, 2);
  assert.ok(s[2].health < s[1].health && s[4].health < s[3].health); assert.equal(s[2].streak, 0);
  for (let i = 1; i < s.length; i++) assert.ok(s[i].sets >= s[i - 1].sets && s[i].stage.n >= s[i - 1].stage.n);
});
test('the tree never dies and a comeback revives it', () => {
  const s = run([2, ...Array(20).fill(0), 2, 2, 2, 2, 2, 0]);
  assert.equal(s[20].health, L.FLOOR); assert.equal(L.mood(s[20].health), 'strained');
  assert.ok(s[25].health >= 80); assert.equal(s[23].healed, false); assert.equal(s[24].healed, true);
});
test('four goal weeks fill a barrel, and it saves the streak once', () => {
  const s = run([2, 2, 2, 2, 0, 0, 0]);
  assert.equal(s[3].barrels, 1);
  assert.equal(s[4].event, 'barrel'); assert.equal(s[4].streak, 4); assert.equal(s[4].health, s[3].health);
  assert.equal(s[5].event, 'missed'); assert.equal(s[5].streak, 0);
  assert.ok(Math.max(...run(Array(20).fill(2)).map(x => x.barrels)) <= L.MAX_BARRELS);
});
test('the current week is never judged early, and dries no more than a missed week', () => {
  const early = run([2, 2, 0], 2, 1).at(-1), late = run([2, 2, 0], 2, 6.9).at(-1), after = run([2, 2, 0, 0], 2, .1)[2];
  assert.equal(early.streak, 2); assert.equal(late.streak, 2); assert.equal(early.health, run([2, 2, 2])[1].health);
  assert.ok(late.health < early.health && late.health >= after.health);
  assert.equal(run([2, 2, 2], 2, 2).at(-1).streak, 3, 'meeting the goal midweek counts at once');
});
test('quests look only at earlier weeks and pick the neglected branch', () => {
  const list = [0, 1, 2].flatMap(w => [wo(w, 0, ['bench', 'row', 'ohp', 'curl', 'plank'])]);
  const now = addWeeks(W0, 3) + 5 * 864e5, make = l => buildRings(normalise({ workouts: l, templates }), now);
  const a = L.quests(make(list), 3, 2), b = L.quests(make([...list, wo(3, 1, ['squat'])]), 3, 2);
  assert.match(a[1].text, /legs/); assert.deepEqual(a.map(q => q.text), b.map(q => q.text)); assert.equal(b[1].done, true);
});
test('stages and starting goal', () => {
  assert.equal(L.stageOf(0).name, 'Seedling'); assert.equal(L.stageOf(100).name, 'Sapling'); assert.equal(L.stageOf(99).left, 1); assert.equal(L.stageOf(20000).next, null);
  assert.equal(L.usualGoal(buildRings(normalise({ workouts: [wo(0, 0)], templates }), addWeeks(W0, 0) + 864e5)), 2);
});
test('every week of the sample draws and speaks cleanly', () => {
  const now = Date.now(), R = buildRings(normalise(demoData(now)), now), s = L.live(R, () => L.usualGoal(R), now);
  for (const x of s) { assert.doesNotMatch(treeSVG(x), /NaN|undefined|Infinity/); assert.match(L.speech(x, 3), /\w/); }
  const z = s.at(-1); console.log('sample today:', z.goal, z.done, Math.round(z.health), z.streak, z.best, z.stage.name, z.fruit, 'moods', JSON.stringify(s.reduce((o, x) => (o[L.mood(x.health)] = (o[L.mood(x.health)] || 0) + 1, o), {})));
});
