// Turns Hevy's workouts into plain sessions. Pure functions, used by both apps and the tests.
export const DAY = 864e5;
const GROUP = {
  chest: 'chest', lats: 'back', upper_back: 'back', traps: 'back', shoulders: 'shoulders', neck: 'shoulders',
  biceps: 'arms', triceps: 'arms', forearms: 'arms', abdominals: 'core', lower_back: 'core',
  quadriceps: 'legs', hamstrings: 'legs', calves: 'legs', glutes: 'legs', abductors: 'legs', adductors: 'legs', full_body: 'full',
};

export function weekStart(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return d.getTime();
}
export function addWeeks(t, n) { const d = new Date(t); d.setDate(d.getDate() + 7 * n); return d.getTime(); }
export const weeksBetween = (a, b) => Math.round((b - a) / (7 * DAY));

function guessType(sets) {
  if (sets.some(s => s.w > 0 && s.r)) return 'weight_reps';
  if (sets.some(s => s.r)) return 'reps_only';
  if (sets.some(s => s.m)) return 'distance_duration';
  return 'duration';
}
// One number for how good a set was. Loaded sets use the Epley estimate, with reps capped at 15 where it stops being meaningful.
// The app never reads bodyweight, so pull-ups and the like assume a typical one: enough to rank a lifter's own sets.
const BODY = 75;
export function mark(type, s) {
  switch (type) {
    case 'weight_reps': return s.w > 0 ? s.w * (1 + Math.min(s.r, 15) / 30) : 0;
    case 'bodyweight_reps': return s.r ? (BODY + s.w) * (1 + s.r / 30) : 0;
    case 'bodyweight_assisted_reps': return s.r ? Math.max(5, BODY - s.w) * (1 + s.r / 30) : 0;
    case 'weight_duration': return (BODY + s.w) * s.d;
    case 'short_distance_weight': return s.w || s.m;
    case 'duration': return s.d;
    case 'distance_duration': return s.m || s.d;
    default: return s.r;
  }
}

export function normalise({ workouts, templates }) {
  const T = new Map(templates.map(t => [t.id, t]));
  const out = [];
  for (const w of workouts) {
    const t = Date.parse(w.start_time);
    if (!Number.isFinite(t)) continue;
    const byId = new Map();
    for (const e of w.exercises) {
      const sets = e.sets.filter(s => s.type !== 'warmup')
        .map(s => ({ w: s.weight_kg || 0, r: s.reps || 0, d: s.duration_seconds || 0, m: s.distance_meters || 0 }))
        .filter(s => s.r || s.d || s.m);
      if (!sets.length) continue;
      const tpl = T.get(e.exercise_template_id);
      const seen = byId.get(e.exercise_template_id);
      if (seen) { seen.sets.push(...sets); continue; }
      const type = tpl?.type || guessType(sets);
      // Lifts filed under "other", or whose exercise was deleted, still count as lifting. Only cardio does not.
      let group = tpl?.primary_muscle_group === 'cardio' ? null : GROUP[tpl?.primary_muscle_group] || 'full';
      if (group === 'full' && /duration/.test(type)) group = null; // stretching, pilates and the like
      byId.set(e.exercise_template_id, { id: e.exercise_template_id, title: e.title || tpl?.title || 'Exercise', type, group, sets });
    }
    const ex = [...byId.values()];
    for (const e of ex) {
      e.top = e.sets.reduce((a, b) => mark(e.type, b) > mark(e.type, a) ? b : a);
      e.mark = mark(e.type, e.top);
    }
    if (ex.length) out.push({ id: w.id, t, title: w.title, ex });
  }
  return out.sort((a, b) => a.t - b.t);
}

// The sessions a tree can be grown from: lifting, and not dated in the future or decades ago by mistake.
export const lifting = (sessions, now) => sessions.filter(s => s.t <= now + 36e5 && s.t > Date.UTC(1990, 0) && s.ex.some(e => e.group));

export function setText(type, s, unit) {
  // Show the number that was typed in: snap to the nearest quarter plate, unless it is clearly something else.
  const load = kg => { const v = unit === 'lb' ? kg * 2.20462 : kg, q = Math.round(v * 4) / 4; return `${Math.abs(v - q) < .03 ? q : Math.round(v * 10) / 10} ${unit}`; };
  const time = d => d >= 60 ? `${Math.floor(d / 60)}:${String(Math.round(d % 60)).padStart(2, '0')}` : `${Math.round(d)}s`;
  if (type === 'weight_reps' && s.w) return `${load(s.w)} × ${s.r}`;
  if (type === 'duration' || type === 'weight_duration') return s.w ? `${load(s.w)} for ${time(s.d)}` : time(s.d);
  if (s.r) return `${s.r} rep${s.r > 1 ? 's' : ''}${!s.w ? '' : type === 'bodyweight_assisted_reps' ? ` with ${load(s.w)} of help` : ` with ${load(s.w)} added`}`;
  return s.m ? `${(s.m / 1000).toFixed(1)} km` : time(s.d);
}
export const shortName = title => title.replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+-\s+.*$/, '');
export const kitName = title => (title.match(/\(([^)]*)\)\s*$/) || [])[1] || '';
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
