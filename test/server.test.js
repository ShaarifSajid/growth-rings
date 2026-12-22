import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createApp } from '../core/server.js';

const dir = fileURLToPath(new URL('../apps/rings/public/', import.meta.url));
async function world(t, { expires = 3600, env = {} } = {}) {
  const f = { tokens: 0, live: new Set(['r0']), access: new Set(), status: 200, seen: [], big: 'x'.repeat(2500) };
  const fake = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://h'); f.seen.push(url.pathname + url.search);
    const send = (s, b) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (url.pathname === '/api/token') {
      let b = ''; for await (const c of req) b += c;
      const p = new URLSearchParams(b); f.tokens++;
      if (p.get('client_secret') !== 'shh') return send(401, {});
      if (p.get('grant_type') === 'refresh_token') { if (!f.live.delete(p.get('refresh_token'))) return send(400, {}); }
      else if (p.get('code') !== 'good') return send(400, {});
      const k = f.tokens, a = `a${k}${f.big}`, r = `r${k}${f.big}`; f.live.add(r); f.access.add(a);
      return send(200, { access_token: a, refresh_token: r, expires_in: p.get('grant_type') === 'refresh_token' ? 3600 : expires, ...(p.get('code') ? { user_id: f.noId ? undefined : 'u1', username: 'jane' } : {}) });
    }
    if (f.status !== 200) return send(f.status, {});
    if (!f.access.has((req.headers.authorization || '').slice(7)) && req.headers['api-key'] !== 'mine') return send(401, {});
    const page = +url.searchParams.get('page');
    if (url.pathname === '/v1/workouts') { assert.ok(+url.searchParams.get('pageSize') <= 10); return send(200, { page, page_count: 7, workouts: [{ id: `p${page}`, title: 't', description: 'private words', start_time: '2026-01-01T10:00:00Z', exercises: [{ title: 'Bench', notes: 'secret note', exercise_template_id: 'b', sets: [{ type: 'normal', weight_kg: 50, reps: 5 }] }] }] }); }
    if (url.pathname === '/v1/exercise_templates') return send(200, { page, page_count: 1, exercise_templates: [{ id: 'b', title: 'Bench', type: 'weight_reps', primary_muscle_group: 'chest' }, { id: 'unused' }] });
    return send(200, { data: { name: 'Local' } });
  }).listen(0, '127.0.0.1');
  await once(fake, 'listening');
  const host = `http://127.0.0.1:${fake.address().port}`;
  const { server } = createApp({ name: 'Test App', publicDir: dir, port: 1, env: { HEVY_CLIENT_ID: 'id', HEVY_CLIENT_SECRET: 'shh', SESSION_SECRET: 's'.repeat(40), ...env }, hevyHosts: { web: host, api: host } });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { for (const s of [fake, server]) { s.closeAllConnections(); s.close(); } });
  const at = `http://127.0.0.1:${server.address().port}`;
  const jar = new Map();
  const go = async (path, o = {}) => {
    const r = await fetch(at + path, { redirect: 'manual', ...o, headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } });
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split(/=(.*)/s); /Max-Age=0/.test(c) ? jar.delete(k) : jar.set(k, v); assert.match(c, /HttpOnly/); assert.match(c, /SameSite=Lax/); assert.ok(c.length < 4096); }
    return r;
  };
  const login = async () => { const l = new URL((await go('/auth/login')).headers.get('location')); return go(`/oauth/callback?code=good&state=${l.searchParams.get('state')}`); };
  return { f, go, jar, login, at };
}

test('sign in, load every page in order, and send only what is needed', async t => {
  const { f, go, login, jar } = await world(t);
  assert.equal((await go('/api/training')).status, 401);
  assert.equal((await login()).headers.get('location'), '/');
  assert.ok(![...jar.values()].join().includes('xxxxxxxxxx'), 'token is not readable in the cookie');
  assert.equal((await (await go('/api/me')).json()).name, 'jane');
  const text = await (await go('/api/training')).text(), d = JSON.parse(text);
  assert.deepEqual(d.workouts.map(w => w.id), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
  assert.equal(d.templates.length, 1); assert.doesNotMatch(text, /secret note|private words/);
  const calls = f.seen.length; await go('/api/training'); assert.equal(f.seen.length, calls, 'second load is cached');
  await go('/auth/logout', { method: 'POST' });
  assert.equal(jar.size, 0); assert.equal((await go('/api/training')).status, 401);
});
test('a wrong or missing state is refused', async t => {
  const { f, go } = await world(t);
  await go('/auth/login');
  assert.equal((await go('/oauth/callback?code=good&state=forged')).headers.get('location'), '/?failed=1');
  assert.equal((await go('/oauth/callback?code=good')).headers.get('location'), '/?failed=1');
  assert.equal(f.tokens, 0);
});
test('declining and bad codes come back politely', async t => {
  const { go } = await world(t);
  assert.equal((await go('/oauth/callback?error=access_denied')).headers.get('location'), '/?declined=1');
  const s = new URL((await go('/auth/login')).headers.get('location')).searchParams.get('state');
  assert.equal((await go(`/oauth/callback?code=bad&state=${s}`)).headers.get('location'), '/?failed=1');
});
test('an expired token refreshes once, even for simultaneous requests', async t => {
  const { f, login, jar, at, go } = await world(t, { expires: 1 });
  await login();
  const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const rs = await Promise.all([1, 2, 3].map(() => fetch(at + '/api/training', { headers: { cookie } })));
  assert.deepEqual(rs.map(r => r.status), [200, 200, 200]);
  assert.equal(f.tokens, 2, 'one sign-in plus one refresh');
  assert.equal((await go('/api/training')).status, 200);
});
test('rate limits and a revoked connection are explained', async t => {
  const { f, go, login, jar } = await world(t);
  await login(); f.status = 429;
  const r = await go('/api/training'); assert.equal(r.status, 429); assert.match((await r.json()).error, /five minutes/); assert.ok(jar.size);
  f.status = 401; assert.equal((await go('/api/training')).status, 401); assert.equal(jar.size, 0);
});
test('a personal key works locally and is ignored on a public site', async t => {
  const local = await world(t, { env: { HEVY_API_KEY: 'mine' } });
  assert.equal((await (await local.go('/api/training')).json()).user, 'Local');
  const pub = await world(t, { env: { HEVY_API_KEY: 'mine', PUBLIC_URL: 'https://x.example' } });
  assert.equal((await pub.go('/api/training')).status, 401);
  assert.throws(() => createApp({ name: 'x', publicDir: dir, env: { PUBLIC_URL: 'https://x.example', HEVY_CLIENT_ID: 'a', HEVY_CLIENT_SECRET: 'b', SESSION_SECRET: 'short' } }), /SESSION_SECRET/);
});
test('files outside the public folders are not served', async t => {
  const { go } = await world(t);
  for (const p of ['/..%2fserver.js', '/core/..%2fserver.js', '/%2e%2e%2f%2e%2e%2f%2e%2e%2fpackage.json']) assert.equal((await go(p)).status, 404, p);
  assert.equal((await go('/')).status, 200); assert.match(await (await go('/privacy')).text(), /Test App and your data/);
});

test('an account with nothing logged is empty, not an error', async t => {
  const { f, login, go } = await world(t);
  await login(); f.status = 404;
  const r = await go('/api/training'); assert.equal(r.status, 200); assert.deepEqual((await r.json()).workouts, []);
});
test('two tabs opened together fetch from Hevy once', async t => {
  const { f, login, jar, at } = await world(t);
  await login(); const before = f.seen.length, cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const get = () => fetch(at + '/api/training', { headers: { cookie } });
  assert.deepEqual((await Promise.all([get(), get(), get()])).map(r => r.status), [200, 200, 200]);
  assert.equal(f.seen.length - before, 8, 'seven workout pages and one of exercises');
});
test('two people never share data when Hevy leaves out the user id', async t => {
  const { f, login, go } = await world(t);
  f.noId = true;
  await login(); await go('/api/training'); const n = f.seen.length;
  await login(); await go('/api/training');
  assert.ok(f.seen.length > n + 1, 'the second sign-in must not be served from the first one');
});
test('odd addresses and link checkers get sensible answers', async t => {
  const { at } = await world(t);
  assert.equal((await fetch(at + '/%')).status, 400);
  assert.equal((await fetch(at + '/', { method: 'HEAD' })).status, 200);
});
