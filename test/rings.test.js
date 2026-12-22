import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { weekStart, addWeeks, normalise } = await import('../core/public/train.js');
const { demoData } = await import('../core/public/demo.js');
const { buildRings, findings, weekAt, recovery, totals, ANGLES, SECTORS } = await import('../apps/rings/public/rings.js');

const W0 = weekStart(new Date(2025, 0, 8, 12).getTime());
const templates = [['bench', 'chest'], ['row', 'lats'], ['squat', 'quadriceps']].map(([id, m]) => ({ id, title: id, type: 'weight_reps', primary_muscle_group: m }));
const wo = (w, kg, ids = ['bench', 'row', 'squat']) => ({ id: 'w' + w, title: '', start_time: new Date(addWeeks(W0, w) + 40 * 36e5).toISOString(), exercises: ids.map(id => ({ title: id, exercise_template_id: id, sets: [1, 2, 3].map(() => ({ type: 'normal', weight_kg: kg, reps: 8 })) })) });
const make = (list, last) => buildRings(normalise({ workouts: list, templates }), addWeeks(W0, last) + 50 * 36e5);

test('one ring per calendar week, across clock changes', () => {
  const R = make([wo(0, 50), wo(60, 50)], 60);
  assert.equal(R.weeks.length, 61); assert.equal(R.weeks[60].sessions, 1);
  assert.ok(R.weeks.every(w => new Date(w.t).getDay() === 1 && new Date(w.t).getHours() === 0));
});
test('rings never cross and stay inside the circle', () => {
  const R = buildRings(normalise(demoData()), Date.now());
  for (let i = 1; i < R.radius.length; i++) for (let a = 0; a < ANGLES; a++) assert.ok(R.radius[i][a] > R.radius[i - 1][a]);
  assert.ok(Math.max(...R.radius.at(-1)) <= 1.0001);
});
test('pointing at a ring finds that week, and outside finds none', () => {
  const R = buildRings(normalise(demoData()), Date.now());
  for (const i of [3, 40, 90, 131]) for (const a of [0, 45, 100, 179]) {
    const inner = R.radius[i - 1][a], mid = (inner + R.radius[i][a]) / 2;
    assert.equal(weekAt(R, mid, a / ANGLES * Math.PI * 2), i);
  }
  assert.equal(weekAt(R, 1.2, 1), null);
});
test('three empty weeks make a scar, two do not, and an ongoing break is marked open', () => {
  assert.equal(make([wo(0, 50), wo(3, 50)], 3).scars.length, 0);
  assert.deepEqual(make([wo(0, 50), wo(4, 50)], 4).scars, [{ from: 1, to: 4, open: false }]);
  assert.equal(make([wo(0, 50)], 5).scars[0].open, true);
});
test('recovery counts weeks back to the old level, and admits when it never came', () => {
  const before = [0, 1, 2, 3].map(w => wo(w, 100));
  const back = make([...before, wo(9, 85), wo(10, 92), wo(11, 99), wo(12, 100)], 12);
  assert.equal(recovery(back, back.scars[0]).weeks, 3);
  const never = make([...before, wo(9, 70), wo(10, 75), wo(11, 80)], 11);
  assert.equal(recovery(never, never.scars[0]).weeks, null);
  assert.match(findings(never)[0].text, /not returned/);
});
test('an even programme grows evenly; a neglected side is named', () => {
  const list = Array.from({ length: 20 }, (_, w) => wo(w, 50, ['bench', 'row'])), R = make(list, 19), f = findings(R).find(x => x.key === 'lean');
  assert.match(f.text, /got 0% of all your sets/);
  const edge = R.radius.at(-1), chest = edge[ANGLES / 6], legs = edge[ANGLES / 2];
  assert.ok(chest > legs * 1.3); assert.equal(SECTORS[3], 'legs');
});
test('short history stays quiet and totals match', () => {
  const R = make([wo(0, 50)], 0);
  assert.deepEqual(findings(R), []); assert.deepEqual(totals(R), { sets: 9, sessions: 1, weeks: 1, records: 0 });
});
