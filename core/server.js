import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { makeHevy, HevyError } from './hevy.js';
import { makeSessions } from './session.js';

const CORE = fileURLToPath(new URL('./public/', import.meta.url));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const CACHE_MS = 5 * 60 * 1000;

export function loadEnv(file) {
  const env = { ...process.env };
  if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !env[m[1]]) env[m[1]] = m[2];
  }
  return env;
}

export function createApp({ name, publicDir, env = {}, port = 4100, hevyHosts = {} }) {
  const publicUrl = (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
  const base = publicUrl || `http://localhost:${port}`;
  const oauthReady = Boolean(env.HEVY_CLIENT_ID && env.HEVY_CLIENT_SECRET);
  if (publicUrl && oauthReady && (env.SESSION_SECRET || '').length < 32) throw new Error('SESSION_SECRET must be at least 32 characters on a public site');
  const localKey = !publicUrl && !env.HOST && env.HEVY_API_KEY ? env.HEVY_API_KEY : null;
  const sessions = makeSessions(env.SESSION_SECRET || randomBytes(32).toString('hex'), { secure: base.startsWith('https:') });
  const hevy = makeHevy({ clientId: env.HEVY_CLIENT_ID, clientSecret: env.HEVY_CLIENT_SECRET, redirectUri: `${base}/oauth/callback`, ...hevyHosts });

  // Short memory-only cache, so a page reload does not refetch years of workouts.
  const cache = new Map(), pending = new Map();
  const sweep = setInterval(() => { for (const [k, v] of cache) if (v.until < Date.now()) cache.delete(k); }, 60000);
  sweep.unref();

  const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': MIME['.js'].replace('text/javascript', 'application/json'), 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  const redirect = (res, to) => { res.writeHead(302, { Location: to, 'Cache-Control': 'no-store' }); res.end(); };

  async function training(req, res) {
    let key, headers, user;
    const s = localKey ? null : sessions.read(req);
    if (localKey) { key = 'local'; headers = { 'api-key': localKey }; }
    else {
      if (!s) return json(res, 401, { error: 'Not connected' });
      key = s.uid; user = s.name;
    }
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return json(res, 200, hit.data);
    if (s) {
      let access = s.access;
      if (s.exp < Date.now() + 60000) {
        const t = await hevy.refresh(s.refresh);
        access = t.access_token;
        sessions.write(res, { ...s, access, refresh: t.refresh_token, exp: t.expires_at });
      }
      headers = { Authorization: `Bearer ${access}` };
    } else {
      const info = await hevy.userInfo(headers);
      user = (info.data || info).name || 'You';
    }
    // Everyone shares one Hevy rate limit, so tabs opened together share one fetch.
    if (!pending.has(key)) {
      const p = hevy.training(headers).then(d => {
        const data = { user, ...d };
        if (pending.get(key) === p) cache.set(key, { data, until: Date.now() + CACHE_MS }); // not if they disconnected meanwhile
        return data;
      }).finally(() => { if (pending.get(key) === p) pending.delete(key); });
      pending.set(key, p);
    }
    json(res, 200, await pending.get(key));
  }

  async function callback(url, req, res) {
    const expected = Buffer.from(sessions.takeState(req, res) || '');
    const got = Buffer.from(url.searchParams.get('state') || '');
    if (url.searchParams.get('error')) return redirect(res, '/?declined=1');
    const code = url.searchParams.get('code');
    if (!code || !expected.length || expected.length !== got.length || !timingSafeEqual(expected, got)) return redirect(res, '/?failed=1');
    try {
      const t = await hevy.exchange(code);
      sessions.write(res, { uid: t.user_id || randomBytes(16).toString('hex'), name: t.username, access: t.access_token, refresh: t.refresh_token, exp: t.expires_at });
      redirect(res, '/');
    } catch { redirect(res, '/?failed=1'); }
  }

  async function file(root, rel, res) {
    const path = normalize(join(root, rel));
    if (!path.startsWith(normalize(root.endsWith(sep) ? root : root + sep))) return json(res, 404, { error: 'Not found' });
    try {
      let body = await readFile(path);
      if (path.endsWith('.html')) body = body.toString('utf8').replaceAll('{{name}}', name).replaceAll('{{url}}', base);
      res.writeHead(200, { 'Content-Type': MIME[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(body);
    } catch { json(res, 404, { error: 'Not found' }); }
  }

  const server = createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    try {
      let url, path;
      try { url = new URL(req.url, base); path = decodeURIComponent(url.pathname); } catch { return json(res, 400, { error: 'Bad address' }); }
      const method = req.method === 'HEAD' ? 'GET' : req.method, at = `${method} ${url.pathname}`;
      if (at === 'GET /healthz') return json(res, 200, { ok: true });
      if (at === 'GET /api/me') {
        const s = localKey ? { name: 'You' } : sessions.read(req);
        return json(res, 200, { connected: Boolean(s), name: s?.name || null, canConnect: oauthReady, local: Boolean(localKey) });
      }
      if (at === 'GET /api/training') return await training(req, res);
      if (at === 'GET /auth/login') {
        if (!oauthReady) return redirect(res, '/?unconfigured=1');
        const state = randomBytes(24).toString('base64url');
        sessions.setState(res, state);
        return redirect(res, hevy.authorizeUrl(state));
      }
      if (at === 'GET /oauth/callback') return await callback(url, req, res);
      if (at === 'POST /auth/logout') {
        const s = sessions.read(req);
        if (s) { cache.delete(s.uid); pending.delete(s.uid); }
        sessions.clear(res);
        return json(res, 200, { ok: true });
      }
      if (method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
      if (path === '/privacy') return await file(CORE, 'privacy.html', res);
      if (path.startsWith('/core/')) return await file(CORE, path.slice(6), res);
      return await file(publicDir, path === '/' ? 'index.html' : path.slice(1), res);
    } catch (e) {
      const known = e instanceof HevyError;
      if (!known) console.error(e.message);
      if (known && e.status === 401) sessions.clear(res);
      if (!res.headersSent) json(res, known ? e.status : 500, { error: known ? e.message : 'Something went wrong here' });
    }
  });
  server.on('close', () => clearInterval(sweep));
  return { server, start: () => server.listen(port, env.HOST || (publicUrl ? '0.0.0.0' : '127.0.0.1'), () => console.log(`${name}: ${base}`)) };
}
