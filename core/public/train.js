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
export function mark(type, s) {
  switch (type) {
    case 'weight_reps': return s.w > 0 ? s.w * (1 + Math.min(s.r, 15) / 30) : 0;
    case 'weight_duration': return s.w > 0 ? s.w * (1 + s.d / 60) : s.d;
    case 'short_distance_weight': return s.w || s.m;
    case 'duration': return s.d;
    case 'distance_duration': return s.m || s.d;
    default: return s.r; // bodyweight and assisted work: reps
  }
}
const work = (type, s) => type === 'weight_reps' ? s.w * s.r : mark(type, s);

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
      let group = GROUP[tpl?.primary_muscle_group] || null;
      if (group === 'full' && /duration/.test(type)) group = null; // stretching, pilates and the like
      byId.set(e.exercise_template_id, { id: e.exercise_template_id, title: e.title || tpl?.title || 'Exercise', type, group, sets });
    }
    const ex = [...byId.values()];
    for (const e of ex) {
      e.top = e.sets.reduce((a, b) => mark(e.type, b) > mark(e.type, a) ? b : a);
      e.mark = mark(e.type, e.top);
      e.volume = e.sets.reduce((n, s) => n + work(e.type, s), 0);
    }
    if (ex.length) out.push({ id: w.id, t, title: w.title, ex });
  }
  return out.sort((a, b) => a.t - b.t);
}

export function setText(type, s, unit) {
  const load = kg => unit === 'lb' ? `${Math.round(kg * 2.20462)} lb` : `${Math.round(kg * 2) / 2} kg`;
  const time = d => d >= 60 ? `${Math.floor(d / 60)}:${String(Math.round(d % 60)).padStart(2, '0')}` : `${Math.round(d)}s`;
  if (type === 'weight_reps' && s.w) return `${load(s.w)} × ${s.r}`;
  if (type === 'duration' || type === 'weight_duration') return s.w ? `${load(s.w)} for ${time(s.d)}` : time(s.d);
  if (s.r) return `${s.r} reps`;
  return s.m ? `${(s.m / 1000).toFixed(1)} km` : time(s.d);
}
export const shortName = title => title.replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+-\s+.*$/, '');
export const kitName = title => (title.match(/\(([^)]*)\)\s*$/) || [])[1] || '';
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
