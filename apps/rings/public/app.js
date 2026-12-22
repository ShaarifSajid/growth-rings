import { loadTraining, store, disconnect, defaultUnit, download } from '/core/shell.js';
import { esc, DAY } from '/core/train.js';
import { buildRings, findings, totals, weekAt, SECTORS } from './rings.js';
import { drawTrunk, drawLabels } from './draw.js';
import { live, stageOf, usualGoal, mood, speech, VISITORS } from './life.js';
import { treeSVG, guestSVG, dryness, FEEL } from './tree.js';
import { treeCard } from './card.js';

const $ = id => document.getElementById(id);
const T = await loadTraining(() => { $('loading').textContent = 'Fetching your workouts. A long history can take a moment.'; }), now = Date.now();
const box = store('rings', T.live ? T.user : 'demo');
const saved = box.get();
let unit = saved.unit || defaultUnit();
let R, found, S, last, upto, focus = null, lit = null, hover = null, pinned = null, playing = 0, said = null;
const c = $('c'), g = c.getContext('2d');
const sans = (s, w = 400) => `${w} ${s}px ui-rounded,"SF Pro Rounded","Avenir Next",system-ui,sans-serif`;
const date = (t, o) => new Date(t).toLocaleDateString(undefined, o);
let geo = { cx: 0, cy: 0, size: 1 };
const keep = () => box.set({ ...saved, unit });

function load() {
  R = buildRings(T.sessions, now, unit); found = findings(R); last = R.weeks.length - 1; upto = last;
  // Changing the goal only affects this week onwards, so old streaks stay as they were.
  // The day of slack is for people who change time zone, where Monday starts a few hours off.
  saved.goals ||= [[0, usualGoal(R)]];
  S = live(R, t => saved.goals.reduce((n, [from, goal]) => t > from - DAY ? goal : n, saved.goals[0][1]), now);
  $('age').max = last; $('age').value = upto;
}
const days = () => Math.floor((now - T.sessions.filter(s => s.ex.some(e => e.group)).at(-1)?.t) / DAY) || 0;

const barrel = full => `<svg viewBox="0 0 34 40" aria-hidden="true"><path d="M5 5h24q5 15 0 30H5Q0 20 5 5z" fill="${full ? '#3a9fd6' : '#e3e9df'}"/><path d="M3 13h28M3 27h28" stroke="${full ? '#1f6f9c' : '#c3ccbe'}" stroke-width="3"/></svg>`;
function drawGame() {
  const s = S[upto], today = upto === last, m = mood(s.health), pc = Math.round(s.health);
  $('tree').innerHTML = treeSVG(s);
  $('bubble').textContent = said || speech(s, days());
  for (const b of document.querySelectorAll('.branch')) {
    const tell = () => { const k = +b.dataset.k, d = s.dry[k]; said = `${SECTORS[k][0].toUpperCase() + SECTORS[k].slice(1)}: ${FEEL[dryness(d)].toLowerCase()}. ${d === 99 ? 'Never trained' : d === 0 ? 'Trained this week' : d === 1 ? `Last trained ${today ? 'last week' : 'the week before'}` : `Last trained ${d} weeks ${today ? 'ago' : 'earlier'}`}, ${Math.round(s.share[k] * 100)}% of your sets ${today ? 'in the last' : 'over those'} eight weeks.`; $('bubble').textContent = said; said = null; };
    b.onclick = tell; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tell(); } };
  }
  $('panel').innerHTML = `<div class="card top"><span class="streak">${s.streak}</span><div><h3>week streak</h3><small>Best: ${s.best}</small></div><div class="barrels" style="flex:none" role="img" aria-label="${s.barrels} of 2 rain barrels full">${barrel(s.barrels > 0)}${barrel(s.barrels > 1)}</div></div>
  <div class="card"><input id="name" aria-label="Your tree's name" maxlength="20" value="${esc(saved.name || 'Twig')}"><div class="line"><b>Health: ${m}</b><span>${pc}</span></div><div class="bar ${m}"><i style="width:${pc}%"></i></div><div class="line"><b>${s.stage.name}</b><span>${s.stage.next ? `${s.stage.left.toLocaleString()} set${s.stage.left === 1 ? '' : 's'} to ${s.stage.next}` : 'Fully grown'}</span></div><div class="bar grow"><i style="width:${Math.round(s.stage.part * 100)}%"></i></div></div>
  <div class="card"><h3>${today ? 'This week' : `Week of ${esc(date(R.weeks[upto].t, { day: 'numeric', month: 'short', year: 'numeric' }))}`}</h3><small style="margin:2px 0 10px">${today ? 'Finish all three to grow an apple.' : s.ripe ? 'All three done, so an apple grew.' : 'Not all three, so no apple.'} ${s.fruit} grown ${today ? 'so far' : 'by then'}.</small>${s.quests.map(q => `<div class="quest${q.done ? ' done' : ''}"><span class="t">${q.done ? '✓' : ''}</span><div><b>${esc(q.text)}</b><div class="bar"><i style="width:${Math.min(100, q.have / q.need * 100)}%"></i></div></div><span>${Math.min(q.have, q.need)}/${q.need}</span></div>`).join('')}
  ${today ? `<div class="line gap" style="align-items:center"><label for="goal">Weekly goal<small>Changes count from this week on</small></label><select id="goal">${[1, 2, 3, 4, 5, 6].map(n => `<option value="${n}"${n === s.goal ? ' selected' : ''}>${n} workout${n > 1 ? 's' : ''}</option>`).join('')}</select></div>` : ''}</div>`;
  $('name').onchange = () => { saved.name = $('name').value.trim() || 'Twig'; $('name').value = saved.name; keep(); };
  if (today) $('goal').onchange = () => { const from = R.weeks[last].t; saved.goals = [...saved.goals.filter(x => Math.abs(x[0] - from) > DAY), [from, +$('goal').value]]; keep(); load(); draw(); $('goal').focus(); };
  $('guests').innerHTML = VISITORS.map(v => { const on = v.got(s); return `<div class="guest${on ? '' : ' no'}">${guestSVG(v.key)}<p><b>${v.name}</b>${on ? v.did : v.how}</p></div>`; }).join('');
  $('count').textContent = `${VISITORS.filter(v => v.got(s)).length} of ${VISITORS.length} have moved in`;
  $('now').hidden = today;
}
function drawRings() {
  if (c.clientWidth < 200) return;
  const w = c.clientWidth, h = Math.min(w * .9, 620), d = Math.min(2, devicePixelRatio || 1);
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.height = h + 'px'; }
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
  geo = { cx: w / 2, cy: h / 2, size: Math.min(h / 2 - 54, w / 2 - (w < 520 ? 66 : 124)) };
  drawTrunk(g, R, geo.cx, geo.cy, geo.size, { upto, focus, hover: hover ?? pinned });
  drawLabels(g, R, geo.cx, geo.cy, geo.size, w < 520 ? (s, k) => sans(13, k) : sans, lit, upto);
}
function draw() {
  const when = date(R.weeks[upto].t, { month: 'long', year: 'numeric' });
  $('agelabel').textContent = upto === last ? 'Today' : when; $('age').setAttribute('aria-valuetext', when);
  drawGame(); drawRings(); if (hover === null && pinned === null) showWeek();
}
function showWeek() {
  const i = hover ?? pinned, t = totals({ weeks: R.weeks.slice(0, upto + 1) });
  if (i === null) { $('week').innerHTML = `<h3>${t.weeks} ring${t.weeks > 1 ? 's' : ''}, one per week</h3><p style="margin-top:8px"><b>${t.sessions}</b> workout${t.sessions === 1 ? '' : 's'} and <b>${t.sets.toLocaleString()}</b> working set${t.sets === 1 ? '' : 's'} ${upto === last ? 'since' : 'from'} ${date(R.start, { month: 'long', year: 'numeric' })}${upto === last ? '' : ` to ${date(R.weeks[upto].t, { month: 'long', year: 'numeric' })}`}.</p><p>${matchMedia('(hover:none)').matches ? 'Tap' : 'Point at'} a ring to see its week.</p>`; return; }
  const w = R.weeks[i], top = w.by.map((v, k) => [v, SECTORS[k]]).filter(x => x[0]).sort((a, b) => b[0] - a[0]);
  $('week').innerHTML = `<h3>Week of ${esc(date(w.t, { day: 'numeric', month: 'short', year: 'numeric' }))}</h3><p style="margin-top:8px">${w.sessions ? `<b>${w.sessions}</b> workout${w.sessions > 1 ? 's' : ''}, <b>${w.sets}</b> set${w.sets > 1 ? 's' : ''}. ${top.length === 1 ? 'All' : 'Most'} went to ${top.slice(0, 2).map(x => `${x[1]} (${Math.round(x[0])})`).join(' and ')}.` : w.scar ? 'No lifting logged. Part of a longer break.' : 'No lifting logged this week.'}</p>${w.records.slice(0, 3).map(r => `<p class="rec">Record: ${esc(r.name)}, ${esc(r.text)}</p>`).join('')}`;
}
function showFindings() {
  $('findings').innerHTML = found.length ? found.map((f, i) => `<button type="button" class="find" data-i="${i}" aria-pressed="false"><h3>${esc(f.title)}</h3><p>${esc(f.text)}</p>${f.act ? `<p class="act">${esc(f.act)}</p>` : ''}</button>`).join('') : '<h3>Your tree is still young</h3><p>Insights about breaks, balance and seasons appear once there is enough history.</p>';
  for (const b of document.querySelectorAll('.find')) b.onclick = () => {
    const on = b.getAttribute('aria-pressed') !== 'true', f = found[b.dataset.i];
    for (const x of document.querySelectorAll('.find')) x.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-pressed', on); focus = on ? f.focus : null; lit = on ? f.sector ?? null : null;
    drawRings();
  };
}
function at(e) {
  const b = c.getBoundingClientRect(), x = e.clientX - b.left - geo.cx, y = e.clientY - b.top - geo.cy;
  const i = weekAt(R, Math.hypot(x, y) / geo.size, Math.atan2(x, -y));
  return i !== null && i <= upto ? i : null;
}
c.onpointermove = e => { if (e.pointerType !== 'mouse') return; const i = at(e); if (i !== hover) { hover = i; drawRings(); showWeek(); } };
c.onpointerleave = () => { hover = null; drawRings(); showWeek(); };
c.onclick = e => { const i = at(e); pinned = i === pinned ? null : i; drawRings(); showWeek(); };
function go(i) { upto = i; if (pinned > i) pinned = null; $('age').value = i; draw(); }
$('age').oninput = () => { stop(); go(+$('age').value); };
$('now').onclick = () => { stop(); go(last); };
function stop() { cancelAnimationFrame(playing); playing = 0; $('play').textContent = 'Watch it grow'; $('bubble').setAttribute('aria-live', 'polite'); }
$('play').onclick = () => {
  if (playing) return stop();
  const t0 = performance.now(), ms = Math.min(16000, Math.max(5000, last * 90));
  $('play').textContent = 'Stop'; $('bubble').setAttribute('aria-live', 'off');
  const step = t => { const k = Math.min(1, Math.max(0, (t - t0) / ms)), i = Math.round(k * last); if (i !== upto) go(i); if (k < 1) playing = requestAnimationFrame(step); else stop(); };
  playing = requestAnimationFrame(step);
};
$('poster').onclick = async () => {
  const p = document.createElement('canvas'); p.width = 2400; p.height = 3200; const q = p.getContext('2d'), t = totals(R);
  q.fillStyle = '#17382a'; q.fillRect(0, 0, 2400, 3200);
  drawTrunk(q, R, 1200, 1270, 860, {}); drawLabels(q, R, 1200, 1270, 860, (s, w) => sans(44, w));
  q.fillStyle = '#f1f5e6'; q.textAlign = 'center'; q.font = sans(150, 800); q.fillText(`${t.weeks} week${t.weeks > 1 ? 's' : ''} of growth`, 1200, 2600);
  q.font = sans(58); q.fillStyle = '#b9cbb4'; q.fillText(`${date(R.start, { month: 'long', year: 'numeric' })} to ${date(now, { month: 'long', year: 'numeric' })}`, 1200, 2710);
  q.fillText(`${t.sessions} workout${t.sessions > 1 ? 's' : ''}, ${t.sets.toLocaleString()} set${t.sets > 1 ? 's' : ''}, ${t.records} record${t.records === 1 ? '' : 's'}`, 1200, 2800);
  q.font = sans(40); q.fillText(`${T.live ? T.user : 'Sample lifter'}. Drawn by Growth Rings from a Hevy log`, 1200, 3060);
  await download(p, 'growth-rings.png');
};
$('share').onclick = async () => {
  stop(); $('share').disabled = true;
  try {
    const c = await treeCard(S[upto], { name: saved.name || 'Twig', when: date(upto === last ? now : R.weeks[upto].t, { month: 'long', year: 'numeric' }), font: sans, example: T.example });
    // Phones get their own share sheet. Everyone else gets the file.
    const file = matchMedia('(pointer:coarse)').matches && new File([await new Promise(r => c.toBlob(r, 'image/png'))], 'my-tree.png', { type: 'image/png' });
    if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') return download(c, 'my-tree.png'); });
    else await download(c, 'my-tree.png');
  } catch { $('bubble').textContent = 'That picture did not work. Please try again.'; }
  $('share').disabled = false;
};
$('unit').onclick = () => { unit = unit === 'lb' ? 'kg' : 'lb'; keep(); load(); all(); };
$('leave').onclick = () => { box.drop(); disconnect(); };
$('who').textContent = T.live ? `${T.user}'s tree` : '';
$('connect').hidden = T.live || !T.me.canConnect; $('start').hidden = !T.me.canConnect && !T.me.connected; if (T.me.connected) { $('start').textContent = 'Try again'; $('start').href = '/'; } $('leave').hidden = !T.me.connected || T.me.local || T.example;
if (T.notice) { $('notice').textContent = T.notice; $('notice').hidden = false; }
function all() { focus = lit = hover = pinned = null; const t = totals(R); c.setAttribute('aria-label', `Tree trunk with ${t.weeks} rings, one per week. ${found.map(f => f.title).join('. ')}.`); $('unit').textContent = unit === 'lb' ? 'Show kg' : 'Show lb'; showWeek(); showFindings(); draw(); }
// Signed out, people see what this is before they see anyone's numbers. The sample only appears when asked for.
const view = T.live ? 'tree' : T.example ? 'example' : 'welcome';
document.body.dataset.view = view;
try {
if (view === 'welcome') {
  $('hero').innerHTML = treeSVG({ stage: stageOf(3600), sets: 3600, health: 100, dry: [0, 0, 0, 0, 0, 0], share: [.18, .17, .14, .18, .17, .16], best: 12, streak: 8, barrels: 1, fruit: 7, healed: true, workouts: 200 });
} else {
  load();
  // Greet new growth since the last visit.
  const grown = S[last].sets - (saved.sets ?? S[last].sets), stageUp = saved.stage !== undefined && S[last].stage.n > saved.stage;
  if (grown > 0) { said = stageUp ? `I have reached a new stage: ${S[last].stage.name}! Thank you for the ${grown} new set${grown > 1 ? 's' : ''}.` : `${grown} new set${grown > 1 ? 's' : ''} since your last visit. I can feel it.`; $('scene').classList.add('pop'); }
  saved.sets = S[last].sets; saved.stage = S[last].stage.n; keep();
  all(); said = null;
  const ro = new ResizeObserver(() => drawRings()); ro.observe($('inside'));
}
} catch (e) {
  console.error(e);
  document.body.dataset.view = 'loading'; $('loading').textContent = 'Something went wrong while drawing your tree. Reload to try again.';
}
