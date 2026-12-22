// Histories that do not look like the sample: short, patchy, bodyweight, cardio, odd dates.
import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { weekStart, addWeeks, normalise, setText } = await import('../core/public/train.js');
const { buildRings, findings } = await import('../apps/rings/public/rings.js');
const L = await import('../apps/rings/public/life.js');
const { treeSVG } = await import('../apps/rings/public/tree.js');

const W0 = weekStart(new Date(2026, 0, 7, 12).getTime()), H = 36e5;
const T = Object.entries({ bench: ['weight_reps', 'chest'], pull: ['bodyweight_reps', 'lats'], assist: ['bodyweight_assisted_reps', 'lats'], burpee: ['reps_only', 'full_body'], run: ['distance_duration', 'cardio'], odd: ['weight_reps', 'other'] })
  .map(([id, [type, primary_muscle_group]]) => ({ id, title: id, type, primary_muscle_group }));
const set = o => ({ type: 'normal', weight_kg: null, reps: null, distance_meters: null, duration_seconds: null, ...o });
const wo = (w, id, sets, hour = 40) => ({ id: `${w}-${hour}-${id}`, title: '', start_time: new Date(addWeeks(W0, w) + hour * H).toISOString(), exercises: [{ title: id, exercise_template_id: id, sets: sets.map(set) }] });
const bench = (w, hour) => wo(w, 'bench', [{ weight_kg: 50, reps: 8 }], hour);
const make = (workouts, last, hour = 50) => buildRings(normalise({ workouts, templates: T }), addWeeks(W0, last) + hour * H);

test('a workout dated in the future is ignored', () => {
  assert.equal(make([bench(0), bench(9)], 1).weeks.length, 2);
  assert.equal(make([bench(0), bench(0, 60)], 0).weeks[0].sessions, 1, 'later this week is still the future');
});
test('a broken 1970 date does not add thousands of empty rings', () => {
  assert.equal(make([{ ...bench(0), start_time: '1970-01-01T00:00:00Z' }, bench(1)], 1).weeks.length, 1);
});
test('rings start at the first lifting week, not an earlier run', () => {
  assert.equal(make([wo(0, 'run', [{ distance_meters: 5000, duration_seconds: 1500 }]), bench(6)], 6).weeks.length, 1);
});
test('lifts with no known muscle still count, spread evenly', () => {
  const R = make([wo(0, 'odd', [{ weight_kg: 20, reps: 5 }]), wo(0, 'deleted', [{ weight_kg: 20, reps: 5 }], 30)], 0);
  assert.equal(R.weeks[0].sessions, 2); assert.equal(R.weeks[0].sets, 2);
});
test('six full-body sets feed every branch by exactly one', () => {
  const R = make(Array.from({ length: 6 }, (_, i) => wo(0, 'burpee', [{ reps: 10 }], 20 + i)), 0);
  assert.deepEqual(R.weeks[0].by, [1, 1, 1, 1, 1, 1]);
});
test('adding weight to a pull-up is a record, and so is needing less help', () => {
  const five = (id, s) => [0, 1, 2, 3, 4].map(w => wo(w, id, [s]));
  const heavier = make([...five('pull', { reps: 10 }), wo(5, 'pull', [{ weight_kg: 20, reps: 8 }])], 5);
  assert.equal(heavier.weeks[5].records.length, 1); assert.match(heavier.weeks[5].records[0].text, /8 reps.*20 kg/);
  assert.equal(make([...five('assist', { weight_kg: 30, reps: 8 }), wo(5, 'assist', [{ weight_kg: 15, reps: 8 }])], 5).weeks[5].records.length, 1);
  assert.equal(make([...five('assist', { weight_kg: 15, reps: 8 }), wo(5, 'assist', [{ weight_kg: 40, reps: 9 }])], 5).weeks[5].records.length, 0);
});
test('first weight ever typed in for a lift is not a record', () => {
  const R = make([...[0, 1, 2, 3, 4].map(w => wo(w, 'bench', [{ reps: 10 }])), wo(5, 'bench', [{ weight_kg: 20, reps: 8 }])], 5);
  assert.equal(R.weeks[5].records.length, 0);
});
test('the unfinished week does not count towards a break', () => {
  assert.equal(make([bench(0)], 3, 5).scars.length, 0, 'two full weeks and a Monday');
  assert.match(findings(make([bench(0)], 4, 5))[0].title, /3 weeks into a break/);
});
test('a weak tree does not say you skipped days you did not', () => {
  const s = { open: true, done: 0, goal: 2, health: 10 };
  for (const d of [0, 1, 4]) assert.doesNotMatch(L.speech(s, d), /days without/);
  assert.match(L.speech(s, 20), /20 days without/);
});
test('quests do not claim a "usual" that is not there', () => {
  assert.doesNotMatch(L.quests(make([bench(0)], 0), 0, 2)[2].text, /usual/);
});
test('weights read the way they were logged', () => {
  assert.equal(setText('weight_reps', { w: 61.25, r: 5 }, 'kg'), '61.25 kg × 5');
  assert.equal(setText('weight_reps', { w: 10.2058, r: 5 }, 'lb'), '22.5 lb × 5');
  assert.equal(setText('weight_reps', { w: 102.058, r: 5 }, 'lb'), '225 lb × 5');
});
test('a year away does not read as "as much as before"', () => {
  const R = make([bench(0), ...Array.from({ length: 52 }, (_, i) => bench(110 + i))], 162);
  assert.ok(!findings(R).some(f => /as much as/.test(f.title)));
});
test('every odd history draws and talks without gaps', () => {
  const cases = [[bench(0)], [wo(0, 'burpee', [{ reps: 5 }])], Array.from({ length: 300 }, (_, w) => bench(w)), [bench(0), bench(200)], [wo(0, 'pull', [{ reps: 3 }]), wo(4, 'odd', [{ reps: 3 }])]];
  for (const c of cases) for (const extra of [0, 1, 12]) {
    const last = Math.max(...c.map(x => +x.id.split('-')[0])) + extra, R = make(c, last), s = L.live(R, () => L.usualGoal(R), addWeeks(W0, last) + 50 * H);
    for (const x of [s[0], s.at(-1)]) { assert.doesNotMatch(treeSVG(x), /NaN|undefined|Infinity/); assert.doesNotMatch(L.speech(x, 5), /NaN|undefined/); }
    for (const f of findings(R)) assert.doesNotMatch(f.title + f.text + f.act, /NaN|undefined|Infinity/);
    for (const x of R.radius) assert.ok(x.every(Number.isFinite));
  }
});
