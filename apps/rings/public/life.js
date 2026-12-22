// The game. Everything is worked out from the log, so it cannot be faked by tapping and needs no saved progress.
// Growth is permanent. Only health goes up and down, and it never reaches zero: the tree cannot die.
import { SECTORS } from './rings.js';

export const STAGES = [['Seedling', 0], ['Sapling', 100], ['Young tree', 400], ['Tree', 1000], ['Great tree', 2200], ['Elder', 4500], ['Ancient', 9000]];
export const FLOOR = 5, MAX_BARRELS = 2, BARREL_EVERY = 4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };

// A fair starting goal: what this lifter usually does already.
export const usualGoal = R => clamp(median(R.weeks.slice(-13, -1).filter(w => w.sessions).map(w => w.sessions)) || 2, 1, 5);

// Three quests a week, set only from the weeks before it.
export function quests(R, i, goal) {
  const before = R.weeks.slice(Math.max(0, i - 8), i), w = R.weeks[i];
  const by = SECTORS.map((_, k) => before.reduce((n, x) => n + x.by[k], 0)), k = by.indexOf(Math.min(...by));
  const typical = median(before.filter(x => x.sets).map(x => x.sets)), usual = Math.max(6, typical);
  const need = clamp(Math.round(usual / 18) * 3, 3, 6);
  return [
    { key: 'goal', text: `Train ${goal} time${goal > 1 ? 's' : ''}`, have: w.sessions, need: goal },
    { key: 'branch', text: `Feed the ${SECTORS[k]} branch: ${need} sets`, have: Math.floor(w.by[k]), need, sector: k },
    { key: 'sets', text: typical < 6 ? `Log ${usual} sets` : `Reach your usual ${usual} sets`, have: w.sets, need: usual },
  ].map(q => ({ ...q, done: q.have >= q.need }));
}

export function stageOf(sets) {
  let n = 0; while (n + 1 < STAGES.length && sets >= STAGES[n + 1][1]) n++;
  const from = STAGES[n][1], to = STAGES[n + 1]?.[1] ?? null;
  return { n, name: STAGES[n][0], next: STAGES[n + 1]?.[0] ?? null, left: to === null ? 0 : to - sets, part: to === null ? 1 : (sets - from) / (to - from) };
}

export function live(R, goalAt, now) {
  const last = R.weeks.length - 1, out = [], fed = SECTORS.map(() => null);
  let health = 60, streak = 0, best = 0, barrels = 0, run = 0, sets = 0, workouts = 0, fruit = 0, wasScar = false, back = 0, healed = false;
  for (const w of R.weeks) {
    const goal = goalAt(w.t), open = w.i === last, met = w.sessions >= goal;
    let event = null, thirst = 0;
    sets += w.sets; workouts += w.sessions;
    w.by.forEach((v, k) => { if (v >= 1) fed[k] = w.i; });
    if (met) {
      streak++; run++; health += 18; event = 'met';
      if (run % BARREL_EVERY === 0 && barrels < MAX_BARRELS) barrels++;
    } else if (!open) {
      run = 0;
      if (barrels) { barrels--; event = 'barrel'; }
      else { streak = 0; health -= w.sessions ? 5 : 20; event = w.sessions ? 'short' : 'missed'; }
    } else if (!w.sessions && !barrels && !(w.i && R.weeks[w.i - 1].sessions >= goal && now - w.t < 3 * 864e5)) {
      // This week is not over. The tree dries a little each day, up to what a missed week would cost.
      thirst = Math.min(20, Math.max(0, Math.floor((now - w.t) / 864e5)) * 3);
    }
    health = clamp(health, FLOOR, 100); best = Math.max(best, streak);
    if (w.scar) { wasScar = true; back = 0; } else if (wasScar && w.sessions) { if (++back >= 4) { healed = true; wasScar = false; } }
    const q = quests(R, w.i, goal);
    if (q.every(x => x.done)) fruit++;
    out.push({ i: w.i, goal, open, met, event, health: clamp(health - thirst, FLOOR, 100), streak, best, barrels, sets, workouts, fruit, healed, stage: stageOf(sets), quests: q,
      ripe: q.every(x => x.done), done: w.sessions,
      // How many weeks since each branch was last fed, and how much of the last eight weeks it got.
      dry: fed.map(f => f === null ? 99 : w.i - f), share: shares(R, w.i) });
  }
  return out;
}
function shares(R, i) {
  const near = R.weeks.slice(Math.max(0, i - 7), i + 1), all = near.reduce((n, w) => n + w.by.reduce((a, b) => a + b, 0), 0);
  return SECTORS.map((_, k) => all ? near.reduce((n, w) => n + w.by[k], 0) / all : 0);
}

export const mood = h => h >= 80 ? 'thriving' : h >= 55 ? 'happy' : h >= 30 ? 'thirsty' : 'strained';

export const VISITORS = [
  { key: 'ladybird', name: 'Ladybird', how: 'Hit your weekly goal once', did: 'You hit your first weekly goal', got: s => s.best >= 1 },
  { key: 'nest', name: 'Nest', how: 'Reach a 4-week streak', did: 'You reached a 4-week streak', got: s => s.best >= 4 },
  { key: 'mushrooms', name: 'Mushrooms', how: 'Train in 4 weeks after a break of 3 or more', did: 'You came back from a long break', got: s => s.healed },
  { key: 'squirrel', name: 'Squirrel', how: 'Log 100 workouts', did: 'You logged 100 workouts', got: s => s.workouts >= 100 },
  { key: 'hive', name: 'Beehive', how: 'Reach a 12-week streak', did: 'You reached a 12-week streak', got: s => s.best >= 12 },
  { key: 'swing', name: 'Swing', how: 'Log 3,000 sets', did: 'You logged 3,000 sets', got: s => s.sets >= 3000 },
];

export function speech(s, days) {
  const left = s.goal - s.done, one = left === 1;
  if (!s.open) return { met: 'Goal met. I felt that in my roots.', barrel: 'Short week, but the rain barrel covered us.', short: 'You showed up, but we missed the goal.', missed: 'No lifting this week. I dropped some leaves about it.' }[s.event];
  if (s.ripe) return 'All three quests done. I made you an apple.';
  if (s.met) return 'Goal met! Rest now. Growing happens while you sleep.';
  if (s.done === 0 && days > 7 && s.health < 30) return `${days} days without a workout. I am not dead, just dramatic. Hit your goal and I will perk up.`;
  if (s.done === 0 && days > 7) return `${days} days without a workout. My leaves are starting to notice.`;
  if (s.done === 0 && s.health < 30) return `I am still a bit droopy. ${left} workout${one ? '' : 's'} this week will help.`;
  if (s.done === 0) return `New week, fresh soil. ${left} workout${one ? '' : 's'} to go.`;
  return one ? 'One more workout and this week is ours.' : `Good start. ${left} more this week.`;
}
