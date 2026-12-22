// Draws the tree as SVG. Each big branch is a muscle group: size is its share of recent sets, colour is how recently it was fed.
import { SECTORS } from './rings.js';
import { VISITORS, mood } from './life.js';
import { rng, f, circle, leaf, mix, GUESTS, BARREL, backdrop } from './scene.js';
export { guestSVG } from './scene.js';

export const FEEL = ['Fresh', 'Getting dry', 'Very dry', 'Bare'];
export const dryness = d => d <= 1 ? 0 : d === 2 ? 1 : d <= 4 ? 2 : 3;
const cap = s => s[0].toUpperCase() + s.slice(1);
// shadow, body, light, highlight
const GREENS = [['#2b6b36', '#3f9240', '#65b34b', '#a2d45f'], ['#246239', '#36864a', '#58a856', '#8fca69']];
const DRY = [null, ['#79812c', '#a4a838', '#c7c650', '#e5e08a'], ['#87481f', '#b86725', '#dc8f38', '#f3bd68']];
const WOOD = '#80502e', DARK = '#583318', PALE = '#a87146';
// Where each limb leaves the trunk, how it bends and where its crown sits.
const LIMB = { legs: [[-14, -112], [-96, -138], [-212, -196]], core: [[14, -108], [100, -128], [214, -192]], back: [[-18, -148], [-50, -236], [-150, -306]], arms: [[18, -146], [54, -230], [162, -298]], shoulders: [[-10, -170], [-30, -270], [-52, -382]], chest: [[10, -170], [34, -262], [68, -376]] };
const ORDER = ['legs', 'core', 'shoulders', 'chest', 'back', 'arms'];

const at = (a, c, b, t) => [0, 1].map(i => (1 - t) ** 2 * a[i] + 2 * (1 - t) * t * c[i] + t * t * b[i]);
function limb(a, c, b, w0, w1) {
  const L = [], R = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, [x, y] = at(a, c, b, t), dx = 2 * (1 - t) * (c[0] - a[0]) + 2 * t * (b[0] - c[0]), dy = 2 * (1 - t) * (c[1] - a[1]) + 2 * t * (b[1] - c[1]), n = Math.hypot(dx, dy) || 1, w = (w0 + (w1 - w0) * t ** .8) / 2;
    L.push(`${f(x - dy / n * w)} ${f(y + dx / n * w)}`); R.unshift(`${f(x + dy / n * w)} ${f(y - dx / n * w)}`);
  }
  return `M${[...L, ...R].join('L')}z`;
}
// Fine twigs at the end of a limb. Hidden by leaves until they fall.
function twigs(x, y, a, l, w, depth, r) {
  const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l, bend = (r() - .5) * l * .5;
  let out = limb([x, y], [(x + X) / 2 + bend, (y + Y) / 2 + bend * .4], [X, Y], w, w * .55);
  if (depth) for (const d of [-.55, .5]) out += twigs(X, Y, a + d + (r() - .5) * .35, l * (.66 + r() * .14), w * .58, depth - 1, r);
  return out;
}
// A crown is a pile of leafy clumps, drawn back to front. High clumps catch the light and low ones sit in shade.
const CLUMPS = [[-.05, -.6, .4], [-.5, -.4, .42], [.44, -.42, .41], [-.84, -.02, .36], [.82, -.04, .37], [-.02, -.18, .47], [-.46, .24, .42], [.48, .24, .42], [.02, .36, .4]];
function clump(x, y, q, up, pal, r) {
  const [dark, body, light, hi] = pal, base = mix(dark, body, .35 + .65 * up), top = mix(body, light, .15 + .85 * up), glint = mix(light, hi, up), turn = r() * 6;
  const puff = (cx, cy, z, n) => circle(cx, cy, z * .8) + Array.from({ length: n }, (_, i) => { const a = turn + i / n * 6.283; return circle(cx + Math.cos(a) * z * .7, cy + Math.sin(a) * z * .66, z * (.3 + (i * 7 % 5) * .025)); }).join('');
  const fringe = Array.from({ length: 15 }, (_, i) => { const a = i / 15 * 6.283 + r() * .3; return leaf(x + Math.cos(a) * q * .9, y + Math.sin(a) * q * .86, a + (r() - .5) * 1.5, 10 + r() * 6, .42); }).join('');
  const some = (n, cx, cy, w) => Array.from({ length: n }, () => { const a = r() * 6.283, d = Math.sqrt(r()) * q * w; return leaf(cx + Math.cos(a) * d, cy + Math.sin(a) * d, -2.4 + r() * 1.8, 8 + r() * 5, .42); }).join('');
  return `<path d="${puff(x + q * .06, y + q * .16, q, 9)}" fill="${mix(dark, '#12301f', pal === DRY[1] || pal === DRY[2] ? .12 : .3)}"/><path d="${puff(x, y, q, 9)}${fringe}" fill="${base}"/><path d="${puff(x - q * .16, y - q * .2, q * .64, 8)}${some(7, x - q * .1, y - q * .05, .8)}" fill="${top}"/><path d="${puff(x - q * .27, y - q * .36, q * .3, 6)}${some(6, x - q * .22, y - q * .28, .55)}" fill="${glint}" opacity="${f((.35 + .5 * up) * 10) / 10}"/><path d="${some(5, x + q * .28, y + q * .34, .5)}" fill="${dark}" opacity=".5"/>`;
}
const palette = p => p.d ? DRY[p.d] : GREENS[p.k % 2];
function crown(p) {
  const r = rng(p.k * 71 + 5);
  // Dry crowns lose clumps before they go bare.
  const keep = CLUMPS.filter((_, i) => p.d < 2 || ![1, 4, 7].includes((i + p.k) % 9));
  return `<g class="sway" style="animation-delay:${-p.k * .8}s">${keep.map(([x, y, q]) => clump(p.x + (x + (r() - .5) * .1) * p.r, p.y + (y + (r() - .5) * .08) * p.r * .92, q * p.r, Math.max(0, Math.min(1, .5 - y * .85 - x * .12)), palette(p), r)).join('')}</g>`;
}
// Shaded leaves behind the limbs tie neighbouring crowns into one canopy.
function behind(p) {
  const r = rng(p.k + 300), x = p.x * .74, y = p.y * .9 + 6, q = p.r * .8, c = p.d ? mix(DRY[p.d][0], DRY[p.d][1], .2) : mix(GREENS[p.k % 2][0], '#17402a', .3);
  return `<path d="${circle(x, y, q * .75) + Array.from({ length: 10 }, (_, i) => { const a = i * .628 + r() * .3; return circle(x + Math.cos(a) * q * .66, y + Math.sin(a) * q * .55, q * (.28 + r() * .1)); }).join('')}" fill="${c}"/>`;
}
const apple = (x, y) => `<g transform="translate(${f(x)} ${f(y)})"><path d="M0-9q1-7 5-9" stroke="#4b2a12" stroke-width="2.500" fill="none" stroke-linecap="round"/><path d="${leaf(1, -11, -.4, 11)}" fill="#8fca4e"/><path d="M0-9Q-13-14-13-1-12 11-4 12 0 10 4 12 12 11 13-1 13-14 0-9z" fill="#d8322b"/><path d="M4 12Q12 11 13-1 13-8 9-11 11 3 4 12z" fill="#9c1b1d"/><path d="M-9-4q0-5 4-6" stroke="#ffb09c" stroke-width="3" fill="none" stroke-linecap="round"/></g>`;

const eye = (x, open, look = 0) => `<g class="blink"><ellipse cx="${x}" rx="8.500" ry="${10 * open}" fill="#fffaf0"/><ellipse cx="${x + 1}" cy="${look}" rx="5" ry="${6.4 * open}" fill="#2b170c"/><circle cx="${x - 1}" cy="${look - 2.6 * open}" r="1.900" fill="#fff"/></g>`;
const drop = (x, y) => `<path d="M${x} ${y}q-7 10 0 13 7-3 0-13z" fill="#66bfe6"/>`;
const FACE = {
  thriving: '<path d="M-23 1q7-11 15 0M8 1q7-11 15 0" class="ln"/><path d="M-13 13Q0 17 13 13 11 29 0 29T-13 13z" fill="#4a1c12"/><path d="M-7 25q7-6 14 0-3 4-7 4t-7-4z" fill="#e9776b"/>',
  happy: eye(-15, 1) + eye(15, 1) + '<path d="M-10 16q10 11 20 0" class="ln"/>',
  thirsty: eye(-15, .8, 1) + eye(15, .8, 1) + '<path d="M-24-13l12 0M24-13l-12 0M-8 19q8-4 16 0" class="ln"/>' + drop(30, -16),
  strained: '<path d="M-23-5l12 6-12 5M23-5L11 1l12 5M-11 23q5-8 11-4 6-4 11 4" class="ln"/>' + drop(31, -18) + drop(-31, -8),
};
const face = (m, x, y, z) => `<g transform="translate(${f(x)} ${f(y)}) scale(${f(z * 10) / 10})"><ellipse cx="-26" cy="13" rx="6" ry="4" fill="#e58a62" opacity=".7"/><ellipse cx="26" cy="13" rx="6" ry="4" fill="#e58a62" opacity=".7"/>${FACE[m]}</g>`;

function target(s, p, x, y, r, tag) {
  const w = p.name.length * 8.6 + 20;
  // The top two sit side by side, so stagger their labels.
  const ty = y + ({ shoulders: -20, chest: 16 }[p.name] || 0);
  return `<g class="branch" tabindex="0" role="button" data-k="${p.k}" aria-label="${cap(p.name)} branch: ${FEEL[p.d].toLowerCase()}, ${Math.round(s.share[p.k] * 100)}% of sets in eight weeks"><circle cx="${f(x)}" cy="${f(y)}" r="${f(Math.max(24, r))}" fill="transparent"/>${tag ? `<g class="lab"><rect class="tag" x="${f(x - w / 2)}" y="${f(ty - 13)}" width="${f(w)}" height="26" rx="13"/><text x="${f(x)}" y="${f(ty + 5.5)}" text-anchor="middle">${cap(p.name)}</text></g>` : ''}</g>`;
}

const BX = 380, BY = 556;
// The first stage is an acorn with one small leaf for each muscle group.
function seedling(s, spots, m) {
  const h = 62 + 90 * s.stage.part, droop = 1 - s.health / 100;
  let out = `<ellipse cx="${BX}" cy="${BY + 14}" rx="96" ry="15" fill="#1d3a1a" opacity=".22"/><path d="M${BX - 92} ${BY + 14}Q${BX - 50} ${BY - 14} ${BX} ${BY - 14}T${BX + 92} ${BY + 14}Q${BX} ${BY + 30} ${BX - 92} ${BY + 14}z" fill="#76492a"/>`;
  out += `<path d="${limb([BX, BY - 74], [BX - 9, BY - 74 - h * .5], [BX + 4, BY - 78 - h], 11, 6)}" fill="#5c9a3c"/>`;
  const hits = [];
  spots.forEach((p, i) => { const row = i >> 1, side = i % 2 ? 1 : -1, y = BY - 92 - h * (.28 + row * .36), a = side < 0 ? Math.PI + .5 - droop * 1.1 : -.5 + droop * 1.1, l = 62 - row * 9, c = p.d === 3 ? ['#6b4526', '#8a6038', '#a57a4d'] : p.d ? DRY[p.d] : GREENS[row % 2]; out += `<path d="${leaf(BX, y, a, l, .42)}" fill="${c[1]}"/><path d="${leaf(BX + side * 6, y - 1, a - side * .05, l * .74, .16)}" fill="${c[2]}"/>`; hits.push(target(s, p, BX + Math.cos(a) * l * .6, y + Math.sin(a) * l * .6, 24, false)); });
  out += `<g transform="translate(${BX} ${BY - 34})"><path d="M-38-12Q-40 34 0 46 40 34 38-12z" fill="#c98a45"/><path d="M12-12h26Q40 34 0 46 16 26 12-12z" fill="#8f5a27" opacity=".35"/><path d="M-46-10Q-44-42 0-44 44-42 46-10 0 2-46-10z" fill="#80502e"/><path d="M-34-20q34 10 68 0M-26-31q26 8 52 0" stroke="#583318" stroke-width="3" fill="none"/></g>${face(m, BX, BY - 26, 1)}<path d="M${BX - 60} ${BY + 14}Q${BX} ${BY + 2} ${BX + 60} ${BY + 14}Q${BX} ${BY + 28} ${BX - 60} ${BY + 14}z" fill="#8d5a35"/>`;
  return out + hits.join('');
}

export function treeSVG(s, { labels = true } = {}) {
  const h = s.health / 100, strain = Math.max(0, (.75 - h) / .75), g = Math.min(1, (s.stage.n + s.stage.part) / 7), S = .4 + .6 * g ** .85, hw = 38 + 15 * g, reach = .66 + .34 * Math.min(1, g * 1.25), m = mood(s.health);
  const seen = new Set(VISITORS.filter(v => v.got(s)).map(v => v.key)), guest = (key, x, y, z = 1, flip = 1) => seen.has(key) ? `<g transform="translate(${f(x)} ${f(y)}) scale(${z * flip} ${z})">${GUESTS[key]}</g>` : '';
  const spots = ORDER.map(name => {
    const k = SECTORS.indexOf(name), d = dryness(s.dry[k]), [a, c, b] = LIMB[name], sag = strain * (26 + Math.abs(b[0]) * .16);
    return { name, k, d, a, c: [c[0] * reach, c[1] + sag * .3], x: b[0] * reach * (1 + strain * .05), y: -170 + (b[1] + 170) * (.72 + .28 * reach) - (1 - reach) * 60 + sag, r: (52 + 37 * Math.min(1.3, Math.sqrt(s.share[k] * 6))) * (.78 + .22 * h) * (d === 2 ? .84 : 1) };
  });
  const open = `<svg viewBox="0 0 760 640" role="group" aria-label="${s.stage.name}, health ${Math.round(s.health)} out of 100, ${m}">${backdrop(strain, s.streak)}`;
  const barrels = Array.from({ length: s.barrels }, (_, i) => `<g transform="translate(${712 - i * 46} ${570 + i * 8})">${BARREL}</g>`).join('');
  if (!s.stage.n) return `${open}${barrels}<g transform="translate(${BX} ${BY + 14}) scale(1.4) translate(${-BX} ${-BY - 14})">${seedling(s, [...spots].sort((a, b) => a.k - b.k), m)}<g transform="translate(${BX + 74} ${BY + 14}) scale(.7)">${seen.has('ladybird') ? GUESTS.ladybird : ''}</g></g></svg>`;

  let shade = '', wood = '', sticks = '', ridge = '';
  for (const p of spots) {
    const w = hw * (p.name === 'shoulders' || p.name === 'chest' ? 1.05 : .82), tip = [p.x, p.y + p.r * .1], l = limb(p.a, p.c, tip, w, 11);
    shade += l; wood += limb([p.a[0] - 2, p.a[1] - 3], [p.c[0] - 2, p.c[1] - 3], [tip[0] - 1, tip[1] - 2], w * .74, 7.5); ridge += limb([p.a[0] - 4, p.a[1] - w * .2], [p.c[0] - 2, p.c[1] - w * .24], [tip[0] - 1, tip[1] - 5], w * .16, 2);
    const r = rng(p.k + 40), dir = Math.atan2(tip[1] - p.c[1], tip[0] - p.c[0]);
    if (p.d > 1) for (const [t, o] of [[1, -.35], [1, .4], [.72, -.8], [.78, .75]]) { const [x, y] = at(p.a, p.c, tip, t); sticks += twigs(x, y, dir + o, p.r * (t === 1 ? .46 : .4), t === 1 ? 10 : 8, 2, r); }
  }
  const trunk = `M${f(-hw * 2.2)} 10C${f(-hw * 1.25)} 2 ${f(-hw)} -36 ${f(-hw * .9)} -86C${f(-hw * .85)} -130 ${f(-hw * .9)} -150 ${f(-hw * .82)} -182Q0 -214 ${f(hw * .82)} -182C${f(hw * .9)} -150 ${f(hw * .85)} -130 ${f(hw * .9)} -86C${f(hw)} -36 ${f(hw * 1.25)} 2 ${f(hw * 2.2)} 10Q${f(hw * 1.5)} 17 ${f(hw)} 9Q${f(hw * .5)} 22 0 14Q${f(-hw * .6)} 22 ${f(-hw)} 9Q${f(-hw * 1.5)} 17 ${f(-hw * 2.2)} 10z`;
  const grain = [-.62, -.34, .1, .4, .66].map((q, i) => `M${f(hw * q * 1.35)} 2Q${f(hw * q)} -24 ${f(hw * q)} ${-44 - i % 2 * 6}M${f(hw * q * .92)} ${-132 - i % 3 * 6}Q${f(hw * q * .86)} -160 ${f(hw * q * (1.05))} ${-186 - i % 2 * 12}`).join('');
  const apples = [], leafy = spots.filter(p => p.d < 3);
  for (let i = 0; leafy.length && i < Math.min(8, s.fruit); i++) { const p = leafy[(i * 5 + 2) % leafy.length], q = Math.floor(i / leafy.length); apples.push(apple(p.x + (q ? .42 : -.46) * p.r, p.y + (q ? .42 : .5) * p.r)); }
  const r = rng(77), litter = Array.from({ length: Math.round(strain * 34) }, (_, i) => `<path d="${leaf(BX + (r() - .5) * 460 * S + (r() - .5) * 60, BY + 8 + r() * 42, r() * 6.283, 14)}" fill="${DRY[1 + i % 2][1 + i % 3]}"/>`).join('');
  const falling = strain > .15 && leafy.length ? [-150, -40, 90, 170].map((x, i) => `<g class="fall" style="animation-delay:${-i * 1.9}s"><path d="${leaf(BX + x * S, BY - 230 * S, i, 15)}" fill="${DRY[1 + i % 2][2]}"/></g>`).join('') : '';
  const C = spots.find(p => p.name === 'core'), L = spots.find(p => p.name === 'legs'), sw = at(C.a, C.c, [C.x, C.y], .62), hv = at(L.a, L.c, [L.x, L.y], .5);
  const swing = seen.has('swing') ? `<path d="M${f(sw[0] - 19)} ${f(sw[1])}V-46M${f(sw[0] + 19)} ${f(sw[1])}V-46" stroke="#e8d3a0" stroke-width="3.500"/><g transform="translate(${f(sw[0])} -40)"><rect x="-28" y="-10" width="56" height="9" rx="3" fill="#b5472f"/><rect x="-28" y="-10" width="56" height="3.500" rx="1.700" fill="#dd7556"/></g>` : '';
  // Canopy shade on the trunk, a knot, and moss that arrives with age.
  const extras = `${leafy.length ? `<path d="M${f(-hw * .86)} -186H${f(hw * .86)}L${f(hw * .88)} -138Q${f(hw * .4)} -152 0 -140T${f(-hw * .88)} -142z" fill="#2a160a" opacity=".3"/>` : ''}<ellipse cx="${f(hw * .42)}" cy="-40" rx="6" ry="9" fill="${DARK}"/><ellipse cx="${f(hw * .42 - 1)}" cy="-41" rx="2.800" ry="5" fill="#3a1f0e"/>${s.stage.n > 3 ? `<path d="M${f(-hw * 1.9)} 8Q${f(-hw * 1.3)} -4 ${f(-hw)} -34Q${f(-hw * .82)} -30 ${f(-hw * .84)} -16T${f(-hw * .5)} 2Q${f(-hw)} 14 ${f(-hw * 1.9)} 8z" fill="${mix('#6fa544', '#8d8446', strain)}"/>` : ''}`;
  const skirt = Array.from({ length: 22 }, (_, i) => { const x = BX + (i / 21 - .5) * hw * 4.6 * S + (r() - .5) * 8, y = BY + 15 * S + r() * 6, q = 9 + r() * 9; return `M${f(x - 5)} ${f(y)}Q${f(x - 4)} ${f(y - q * .6)} ${f(x - 8)} ${f(y - q)}Q${f(x)} ${f(y - q * .7)} ${f(x)} ${f(y - 3)}Q${f(x + 1)} ${f(y - q)} ${f(x + 5)} ${f(y - q * 1.25)}Q${f(x + 4)} ${f(y - q * .5)} ${f(x + 6)} ${f(y)}z`; }).join('');
  const tags = spots.map(p => target(s, p, BX + p.x * S, BY + p.y * S, p.r * S, labels && S > .66)).join('');
  return `${open}
  <ellipse cx="${BX + 14}" cy="${BY + 12}" rx="${f(hw * 2.2 * S + 130 * S)}" ry="${f(24 * S)}" fill="#1d3a1a" opacity=".24"/>${barrels}
  <g transform="translate(${BX} ${BY}) scale(${f(S * 100) / 100}) rotate(${f(strain * 3)})">
    ${spots.map(p => p.d < 3 ? behind(p) : '').join('')}<path d="${sticks}" fill="${DARK}"/>${swing}<path d="${shade}" fill="${DARK}"/><path d="${wood}" fill="${WOOD}"/><path d="${ridge}" fill="${PALE}" opacity=".8"/>
    <path d="${trunk}" fill="${WOOD}"/><path d="M${f(hw * .3)} -196Q${f(hw * .55)} -120 ${f(hw * .42)} -70T${f(hw * .7)} 16Q${f(hw * .85)} 16 ${f(hw)} 9Q${f(hw * 1.5)} 17 ${f(hw * 2.2)} 10C${f(hw * 1.25)} 2 ${f(hw)} -36 ${f(hw * .9)} -86C${f(hw * .85)} -130 ${f(hw * .9)} -150 ${f(hw * .82)} -182z" fill="${DARK}" opacity=".55"/>
    <path d="M${f(-hw * .78)} -176Q${f(-hw * .74)} -120 ${f(-hw * .78)} -84T${f(-hw * 1.25)} -6" stroke="${PALE}" stroke-width="7" fill="none" stroke-linecap="round"/><path d="${grain}" stroke="${DARK}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>${extras}
    ${guest('hive', hv[0], hv[1] + 66, .95)}${spots.map(p => p.d < 3 ? crown(p) : '').join('')}${apples.join('')}
    ${guest('nest', 4, -196, .95)}${face(m, 0, -92, hw / 40)}${guest('ladybird', -hw * .5, -26, .62)}
  </g><path d="${skirt}" fill="${mix('#4c9440', '#85743c', strain)}"/>
  ${litter}${falling}${guest('mushrooms', BX - 128 * S - 40, BY + 22, 1)}${guest('squirrel', BX + 120 * S + 60, BY + 30, 1.15)}${tags}</svg>`;
}
