// Turns a training log into a tree trunk. Pure maths, no drawing.
import { weekStart, addWeeks, weeksBetween, lifting, shortName, setText } from '/core/train.js';

// Clockwise from the top.
export const SECTORS = ['shoulders', 'chest', 'core', 'legs', 'arms', 'back'];
export const ANGLES = 180;
const REST = .16;       // a week without training still leaves a hairline
export const SCAR = 3;  // weeks away before it counts as a scar
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function buildRings(sessions, now, unit = 'kg') {
  sessions = lifting(sessions, now);
  const start = weekStart(sessions[0].t), n = weeksBetween(start, weekStart(now)) + 1;
  const weeks = Array.from({ length: n }, (_, i) => ({ i, t: addWeeks(start, i), sessions: 0, sets: 0, by: [0, 0, 0, 0, 0, 0], records: [], scar: false }));
  const best = new Map(), lifts = new Map();
  for (const s of sessions) {
    const w = weeks[weeksBetween(start, weekStart(s.t))];
    if (!w) continue;
    let trained = false;
    for (const e of s.ex) {
      if (!e.group) continue;
      trained = true;
      const k = SECTORS.indexOf(e.group);
      w.sets += e.sets.length;
      if (k >= 0) w.by[k] += e.sets.length; else w.by = w.by.map(v => v + e.sets.length / 6);
      const b = best.get(e.id) || { mark: 0, count: 0 };
      if (b.count >= 5 && b.mark && e.mark > b.mark * 1.0001 && k >= 0) {
        const r = { name: shortName(e.title), text: setText(e.type, e.top, unit), k, id: e.id };
        const j = w.records.findIndex(x => x.id === e.id);
        if (j >= 0) w.records[j] = r; else w.records.push(r);
      }
      best.set(e.id, { mark: Math.max(b.mark, e.mark), count: b.count + 1 });
      if (!lifts.has(e.id)) lifts.set(e.id, { name: shortName(e.title), log: [] });
      lifts.get(e.id).log.push([w.i, e.mark]);
    }
    if (trained) w.sessions++;
  }
  // Six sixths should make one whole set.
  for (const w of weeks) w.by = w.by.map(v => Math.round(v * 1e6) / 1e6);
  const scars = [];
  for (let i = 0; i < n;) {
    if (weeks[i].sessions) { i++; continue; }
    let j = i; while (j < n && !weeks[j].sessions) j++;
    // The current week is not over, so it cannot be a missed one yet.
    if (j - i - (j === n) >= SCAR) { scars.push({ from: i, to: j, open: j === n }); for (let k = i; k < j; k++) weeks[k].scar = true; }
    i = j;
  }
  return { start, weeks, scars, lifts, radius: contours(weeks) };
}

// Growth per week is the square root of sets, so a huge week does not swamp the rest.
// Each side grows with its own muscles, pulled halfway back to the average so the trunk stays a trunk.
function contours(weeks) {
  const cum = SECTORS.map(() => .8), rows = [];
  for (const w of weeks) {
    if (!w.sessions) { for (let k = 0; k < 6; k++) cum[k] += REST; rows.push([...cum]); continue; }
    const near = weeks.slice(Math.max(0, w.i - 3), w.i + 1).filter(x => x.sessions);
    const share = SECTORS.map((_, k) => { const all = near.reduce((a, x) => a + x.sets, 0); return all ? near.reduce((a, x) => a + x.by[k], 0) / all : 1 / 6; });
    const grow = Math.sqrt(w.sets) * .3;
    for (let k = 0; k < 6; k++) cum[k] += REST + grow * (.5 + .5 * Math.min(2, share[k] * 6));
    rows.push([...cum]);
  }
  const top = Math.max(...rows[rows.length - 1]);
  return rows.map(c => {
    const out = new Float32Array(ANGLES);
    for (let a = 0; a < ANGLES; a++) {
      const p = a / ANGLES * 6, i = Math.floor(p), f = (1 - Math.cos((p - i) * Math.PI)) / 2;
      const th = a / ANGLES * Math.PI * 2;
      const bark = 1 + .014 * Math.sin(3 * th + 1) + .009 * Math.sin(7 * th + 2.2) + .005 * Math.sin(13 * th);
      out[a] = (c[i % 6] * (1 - f) + c[(i + 1) % 6] * f) / top * bark / 1.03;
    }
    return out;
  });
}

// Which week is at this spot? r is 0 to 1, th is clockwise from the top.
export function weekAt(R, r, th) {
  const a = Math.round(((th / (Math.PI * 2)) % 1 + 1) % 1 * ANGLES) % ANGLES;
  let lo = 0, hi = R.radius.length - 1;
  if (r > R.radius[hi][a]) return null;
  while (lo < hi) { const m = (lo + hi) >> 1; if (R.radius[m][a] >= r) hi = m; else lo = m + 1; }
  return lo;
}

// How long lifts took to get back within 3% of their level before a break.
export function recovery(R, scar) {
  if (scar.open) return null;
  const took = []; let missing = 0;
  for (const l of R.lifts.values()) {
    const before = l.log.filter(([w]) => w < scar.from && w >= scar.from - 8).map(x => x[1]);
    const after = l.log.filter(([w]) => w >= scar.to);
    if (before.length < 3 || after.length < 3) continue;
    const goal = median(before) * .97, hit = after.find(([, m]) => m >= goal);
    if (hit) took.push(hit[0] - scar.to + 1); else missing++;
  }
  return took.length + missing >= 2 ? { weeks: took.length > missing ? median([...took, ...Array(missing).fill(Infinity)]) : null, lifts: took.length + missing, missing } : null;
}

export function findings(R) {
  const out = [], W = R.weeks, total = SECTORS.map((_, k) => W.reduce((a, w) => a + w.by[k], 0)), all = total.reduce((a, b) => a + b, 0);
  const month = i => new Date(W[i].t).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const away = s => s.to - s.from - s.open, worst = [...R.scars].sort((a, b) => away(b) - away(a))[0];
  if (worst) {
    const len = away(worst), rec = recovery(R, worst);
    out.push({ key: 'scar', title: worst.open ? `You are ${len} weeks into a break` : `Your longest break was ${len} weeks`, focus: [worst.from, worst.to - 1],
      text: `${worst.open ? 'It started' : 'You stopped'} in ${month(worst.from)}.${!rec ? '' : rec.weeks === null ? ` Most of the ${rec.lifts} lifts you came back to have not returned to their old level yet.` : ` Your typical lift was back near its old level in week ${Math.ceil(rec.weeks)} of training again${rec.missing ? `, though ${rec.missing} of ${rec.lifts} never got there` : ''}.`}`,
      act: rec?.weeks ? `After your next break, give yourself about ${Math.ceil(rec.weeks)} week${Math.ceil(rec.weeks) > 1 ? 's' : ''} before you chase records.` : '' });
  }
  if (all > 100) {
    const share = total.map(v => v / all), lo = share.indexOf(Math.min(...share)), hi = share.indexOf(Math.max(...share)), pc = v => `${Math.round(v * 100)}%`;
    const recent = W.slice(-12), rs = recent.reduce((a, w) => a + w.sets, 0), rl = rs ? recent.reduce((a, w) => a + w.by[lo], 0) / rs : null;
    out.push({ key: 'lean', sector: lo, title: `Your ${SECTORS[lo]} side grows least`, focus: null,
      text: `${SECTORS[lo][0].toUpperCase() + SECTORS[lo].slice(1)} got ${pc(share[lo])} of all your sets. ${SECTORS[hi][0].toUpperCase() + SECTORS[hi].slice(1)} got ${pc(share[hi])}.${rl === null ? '' : ` In the last 12 weeks ${SECTORS[lo]} got ${pc(rl)}, so it is ${rl > share[lo] + .02 ? 'catching up' : rl < share[lo] - .02 ? 'falling further behind' : 'holding steady'}.`}`,
      act: rl !== null && rl <= share[lo] + .02 ? `If that is not on purpose, add a ${SECTORS[lo]} exercise to one session a week.` : '' });
  }
  if (W.length >= 78) {
    const by = Array.from({ length: 12 }, () => []);
    // Skip the current, unfinished week so it does not drag its month down.
    for (const w of W.slice(0, -1)) by[new Date(w.t).getMonth()].push(w.sets);
    if (by.every(m => m.length >= 4)) {
      const avg = by.map(mean), hi = avg.indexOf(Math.max(...avg)), lo = avg.indexOf(Math.min(...avg)), nm = m => new Date(2025, m, 1).toLocaleDateString(undefined, { month: 'long' });
      out.push({ key: 'season', title: `You train most in ${nm(hi)}`, focus: null, months: hi, text: `You average ${Math.round(avg[hi])} sets a week in ${nm(hi)} and ${Math.round(avg[lo])} in ${nm(lo)}. One long break can skew this, so treat it as a hint.`, act: `If ${nm(lo)} is always hard, plan a lighter routine for it.` });
    }
  }
  if (W.length >= 65) {
    const y = W.slice(-53, -1), p = W.slice(Math.max(0, W.length - 105), -53), a = mean(y.map(w => w.sets)), b = mean(p.map(w => w.sets)), d = b ? a / b - 1 : 0;
    if (p.length >= 12 && b) out.push({ key: 'year', title: Math.abs(d) < .05 ? 'You trained as much as the year before' : d > 0 ? `You trained ${Math.round(d * 100)}% more this past year` : `You trained ${Math.round(-d * 100)}% less this past year`, focus: [W.length - 53, W.length - 2],
      text: `${a.toFixed(1)} sets a week over the last 52 weeks, against ${b.toFixed(1)} ${p.length < 52 ? `in the ${p.length} weeks` : 'in the year'} before.`, act: '' });
  }
  return out;
}
export const totals = R => ({ sets: R.weeks.reduce((a, w) => a + w.sets, 0), sessions: R.weeks.reduce((a, w) => a + w.sessions, 0), weeks: R.weeks.length, records: R.weeks.reduce((a, w) => a + w.records.length, 0) });
