import { SECTORS, ANGLES } from './rings.js';

const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;
const LIGHT = [240, 190, 116], DEEP = [176, 104, 46], THIN = [120, 68, 32];
const SIN = Array.from({ length: ANGLES }, (_, a) => Math.sin(a / ANGLES * Math.PI * 2)), COS = Array.from({ length: ANGLES }, (_, a) => -Math.cos(a / ANGLES * Math.PI * 2));

export function spot(R, i, th, cx, cy, size) {
  const a = Math.round(th / (Math.PI * 2) * ANGLES) % ANGLES, r = R.radius[i][a] * size;
  return [cx + SIN[a] * r, cy + COS[a] * r];
}
function path(g, radii, cx, cy, size, k = 1) {
  g.beginPath();
  for (let a = 0; a < ANGLES; a++) { const r = radii[a] * size * k; g[a ? 'lineTo' : 'moveTo'](cx + SIN[a] * r, cy + COS[a] * r); }
  g.closePath();
}

// opts: upto (last week drawn), focus [from, to], hover week, records
export function drawTrunk(g, R, cx, cy, size, { upto = R.weeks.length - 1, focus = null, hover = null, records = true } = {}) {
  const W = R.weeks, px = size / 420;
  const busiest = [...W].map(w => w.sets).sort((a, b) => a - b)[Math.floor(W.length * .9)] || 1;
  g.save(); g.lineJoin = 'round';
  // bark
  const edge = R.radius[upto], bump = (k, d) => edge.map((r, a) => r + d + .011 * Math.abs(Math.sin(a * 1.13 + k)) + .008 * Math.sin(a * .71 + k * 2));
  path(g, bump(0, .05), cx + 8 * px, cy + 16 * px, size); g.fillStyle = 'rgba(0,0,0,.3)'; g.fill();
  path(g, bump(0, .045), cx, cy, size); g.fillStyle = '#2e1a0f'; g.fill();
  path(g, bump(2, .028), cx, cy, size); g.fillStyle = '#5d3a22'; g.fill();
  // bark plates
  g.lineCap = 'round';
  for (let a = 0; a < ANGLES; a++) {
    const r0 = (edge[a] + .012) * size, r1 = (edge[a] + .032 + .018 * Math.abs(Math.sin(a * 2.3))) * size;
    g.beginPath(); g.moveTo(cx + SIN[a] * r0, cy + COS[a] * r0); g.lineTo(cx + SIN[a] * r1, cy + COS[a] * r1);
    g.lineWidth = (a % 3 ? 2.2 : 4) * px; g.strokeStyle = a % 3 ? '#8a5c38' : '#24140b'; g.stroke();
  }
  path(g, edge, cx, cy, size, 1.012); g.fillStyle = '#e8c48c'; g.fill();
  for (let i = upto; i >= 0; i--) {
    const w = W[i];
    path(g, R.radius[i], cx, cy, size);
    g.fillStyle = w.scar ? '#24120a' : w.sessions ? mix(LIGHT, DEEP, Math.min(1, w.sets / busiest) * .75) : mix(DEEP, THIN, .8);
    g.fill();
    const next = W[i + 1], month = next && new Date(next.t).getMonth() !== new Date(w.t).getMonth(), year = next && new Date(next.t).getFullYear() !== new Date(w.t).getFullYear();
    if (year && i !== upto) { g.lineWidth = 2.6 * px; g.strokeStyle = '#4a240e'; g.stroke(); }
    else if (month && !w.scar && i !== upto) { g.lineWidth = .9 * px; g.strokeStyle = 'rgba(92,46,16,.6)'; g.stroke(); }
  }
  // fine rays and soft light, so the cut looks like wood and not a chart
  g.save(); path(g, edge, cx, cy, size); g.clip();
  g.strokeStyle = 'rgba(70,34,10,.07)'; g.lineWidth = 1 * px; g.beginPath();
  for (let i = 0; i < 150; i++) { const t = i * 2.39996, a = (.1 + (i * 37 % 100) / 130) * size, b = a + (.08 + (i * 53 % 100) / 500) * size; g.moveTo(cx + Math.sin(t) * a, cy - Math.cos(t) * a); g.lineTo(cx + Math.sin(t) * b, cy - Math.cos(t) * b); }
  g.stroke();
  const sun = g.createRadialGradient(cx - size * .4, cy - size * .5, size * .1, cx, cy, size * 1.15);
  sun.addColorStop(0, 'rgba(255,240,205,.26)'); sun.addColorStop(.5, 'rgba(255,240,205,0)'); sun.addColorStop(1, 'rgba(50,20,4,.34)');
  g.fillStyle = sun; g.fillRect(cx - size * 1.1, cy - size * 1.1, size * 2.2, size * 2.2); g.restore();
  // drying cracks
  g.strokeStyle = 'rgba(54,26,10,.5)'; g.lineWidth = 1.6 * px;
  for (const [th, a, b] of [[.62, .02, .3], [2.75, .03, .2], [4.6, .02, .24]]) { g.beginPath(); for (let k = 0; k <= 8; k++) { const r = size * (a + (b - a) * k / 8), t = th + Math.sin(k * 2.1) * .03; g[k ? 'lineTo' : 'moveTo'](cx + Math.sin(t) * r, cy - Math.cos(t) * r); } g.stroke(); }
  if (focus) {
    const [f, t] = [focus[0], Math.min(focus[1], upto)];
    if (f <= t) { path(g, R.radius[t], cx, cy, size); g.lineWidth = 3 * px; g.strokeStyle = '#fff6df'; g.stroke(); if (f) { path(g, R.radius[f - 1], cx, cy, size); g.stroke(); } }
  }
  // resin: records, at most one drop a week so a hot streak stays readable
  if (records) for (let i = 0; i <= upto; i++) {
    const r = W[i].records[0]; if (!r) continue;
    const [x, y] = spot(R, i, (r.k / 6 + ((i * 7) % 11 - 5) / 100) * Math.PI * 2 % (Math.PI * 2) + (r.k === 0 && (i * 7) % 11 < 5 ? Math.PI * 2 : 0), cx, cy, size);
    g.beginPath(); g.arc(x, y, 3.6 * px, 0, 7); g.fillStyle = '#d6361f'; g.fill(); g.lineWidth = 1 * px; g.strokeStyle = '#ffe9c0'; g.stroke();
  }
  if (hover !== null && hover <= upto) { path(g, R.radius[hover], cx, cy, size); g.lineWidth = 2.4 * px; g.strokeStyle = '#ffffff'; g.stroke(); }
  g.restore();
}

export function drawLabels(g, R, cx, cy, size, font, lit = null, upto = R.weeks.length - 1) {
  const px = size / 420, sum = SECTORS.map((_, k) => R.weeks.slice(0, upto + 1).reduce((a, w) => a + w.by[k], 0)), all = sum.reduce((a, b) => a + b, 0) || 1;
  g.save(); g.textBaseline = 'middle';
  SECTORS.forEach((s, k) => {
    const th = k / 6 * Math.PI * 2, r = size * 1.1, x = cx + Math.sin(th) * r, y = cy - Math.cos(th) * r;
    g.textAlign = k === 0 || k === 3 ? 'center' : k < 3 ? 'left' : 'right';
    g.fillStyle = lit === k ? '#ffd58a' : '#f1f5e6'; g.font = font(17 * Math.max(px, .82), 600);
    const dy = k === 3 ? 12 * px : k === 0 ? -12 * px : 0;
    g.fillText(`${s[0].toUpperCase() + s.slice(1)} ${Math.round(sum[k] / all * 100)}%`, x, y + dy);
  });
  g.restore();
}
