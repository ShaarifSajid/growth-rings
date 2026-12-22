// A made-up lifter, in the same shape Hevy's API returns. Same data every time for a given day.
import { addWeeks, weekStart, DAY } from './train.js';

const LIFTS = {
  bench: ['Bench Press (Barbell)', 'chest', 50, .55], incline: ['Incline Bench Press (Dumbbell)', 'chest', 36, .5], fly: ['Chest Fly (Machine)', 'chest', 32, .5],
  ohp: ['Overhead Press (Barbell)', 'shoulders', 30, .4], lateral: ['Lateral Raise (Dumbbell)', 'shoulders', 12, .4], face: ['Face Pull', 'shoulders', 16, .5],
  row: ['Seated Cable Row (Cable)', 'upper_back', 45, .5], pulldown: ['Lat Pulldown (Cable)', 'lats', 48, .45], pullup: ['Pull Up', 'lats', 0, 1],
  curl: ['Bicep Curl (Dumbbell)', 'biceps', 18, .5], push: ['Triceps Pushdown', 'triceps', 20, .5],
  squat: ['Squat (Barbell)', 'quadriceps', 60, .7], press: ['Leg Press (Machine)', 'quadriceps', 110, .7], rdl: ['Romanian Deadlift (Barbell)', 'hamstrings', 55, .65], calf: ['Calf Press (Machine)', 'calves', 80, .5],
  plank: ['Plank', 'abdominals', 0, 1], knee: ['Hanging Knee Raise', 'abdominals', 0, .6],
};
const DAYS = [['bench', 'row', 'ohp', 'pulldown', 'curl', 'push'], ['squat', 'rdl', 'press', 'calf', 'plank'], ['incline', 'pullup', 'lateral', 'fly', 'face', 'curl', 'knee']];
const WEEKS = 132, GAPS = [[33, 40, .84], [63, 65, .97], [93, 98, .88]];

export function demoData(now = Date.now()) {
  let seed = 20261216;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const start = addWeeks(weekStart(now), -(WEEKS - 1));
  const workouts = [];
  let shape = 1;
  for (let w = 0; w < WEEKS; w++) {
    const gap = GAPS.find(g => w >= g[0] && w < g[1]);
    if (gap) { shape = gap[2]; continue; }
    shape += (1 - shape) * .16;
    const legsLoved = w > 70;
    DAYS.forEach((day, i) => {
      const skip = i === 1 ? (legsLoved ? .16 : .5) : .13;
      if (rnd() < skip) return;
      const t = weekStart(start + w * 7 * DAY + 3 * DAY) + [0, 2, 4][i] * DAY + (17.5 + rnd() * 2) * 36e5;
      const exercises = day.filter(() => rnd() > .07).map(k => {
        const [title, , base, gain] = LIFTS[k];
        const level = (1 + gain * (1 - Math.exp(-w / 55))) * shape * (1 + (rnd() - .5) * .05);
        const n = rnd() < .05 ? 1 : 3, step = base < 20 ? 1 : 2.5;
        const reps = 7 + Math.floor(rnd() * 4), fade = rnd() < .5 ? 0 : 1;
        const sets = Array.from({ length: n }, (_, j) => ({
          type: 'normal', distance_meters: null,
          weight_kg: base ? Math.round(base * level / step) * step : null,
          reps: k === 'plank' ? null : Math.max(3, Math.round(base ? reps - fade * j : (k === 'pullup' ? 5 : 10) * level - fade * j)),
          duration_seconds: k === 'plank' ? Math.round((40 * level - 4 * j * fade) / 5) * 5 : null,
        }));
        return { title, exercise_template_id: k, sets };
      });
      if (t < now) workouts.push({ id: `demo-${w}-${i}`, title: ['Upper', 'Legs', 'Upper again'][i], start_time: new Date(t).toISOString(), end_time: new Date(t + 32e5).toISOString(), exercises });
    });
  }
  return {
    user: 'Sam (sample lifter)', workouts,
    templates: Object.entries(LIFTS).map(([id, [title, m]]) => ({ id, title, primary_muscle_group: m, type: id === 'plank' ? 'duration' : ['pullup', 'knee'].includes(id) ? 'reps_only' : 'weight_reps' })),
  };
}
