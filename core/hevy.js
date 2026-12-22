// Everything that talks to Hevy.
import { createHash } from 'node:crypto';

export class HevyError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function makeHevy({ clientId, clientSecret, redirectUri, web = 'https://hevy.com', api = 'https://api.hevyapp.com' }) {
  async function token(params) {
    const r = await fetch(`${web}/api/token`, {
      method: 'POST',
      body: new URLSearchParams({ ...params, client_id: clientId, client_secret: clientSecret }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new HevyError(r.status >= 500 ? 502 : 401, 'Hevy did not accept the sign-in');
    const t = await r.json();
    return { ...t, expires_at: Date.now() + (t.expires_in ?? 3600) * 1000 };
  }

  // A refresh token works once. Requests that arrive together share one refresh,
  // and stragglers still holding the old cookie get the same answer for a minute.
  const refreshes = new Map();
  function refresh(refreshToken) {
    const k = createHash('sha256').update(refreshToken).digest('hex');
    if (!refreshes.has(k)) {
      const p = token({ grant_type: 'refresh_token', refresh_token: refreshToken });
      refreshes.set(k, p);
      p.catch(() => refreshes.delete(k));
      setTimeout(() => refreshes.delete(k), 60000).unref();
    }
    return refreshes.get(k);
  }

  async function get(path, headers) {
    for (let attempt = 0; ; attempt++) {
      let r;
      try { r = await fetch(api + path, { headers, signal: AbortSignal.timeout(20000) }); }
      catch { if (attempt < 1) { await sleep(400); continue; } throw new HevyError(502, 'Hevy did not respond'); }
      if (r.ok) return r.json();
      if (r.status === 404) return {}; // a page past the end, or an account with nothing in it
      if (r.status >= 500 && attempt < 1) { await sleep(400); continue; }
      if (r.status === 429) throw new HevyError(429, 'A lot of trees are being planted right now. Try again in five minutes');
      if (r.status === 401 || r.status === 403) throw new HevyError(401, 'Your Hevy connection has ended. Connect again');
      throw new HevyError(502, `Hevy answered with an error (${r.status})`);
    }
  }

  async function pages(path, field, size, headers) {
    const at = p => get(`${path}?page=${p}&pageSize=${size}`, headers);
    const first = await at(1);
    const out = [first[field] || []];
    let next = 2;
    const worker = async () => {
      while (next <= (first.page_count || 1)) { const p = next++; out[p - 1] = (await at(p))[field] || []; }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return out.flat();
  }

  return {
    authorizeUrl: state => `${web}/oauth/authorize?${new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, state })}`,
    exchange: code => token({ grant_type: 'authorization_code', code }),
    refresh,
    userInfo: headers => get('/v1/user/info', headers),
    // Only the fields the apps use leave this function.
    async training(headers) {
      const [workouts, templates] = await Promise.all([
        pages('/v1/workouts', 'workouts', 10, headers),
        pages('/v1/exercise_templates', 'exercise_templates', 100, headers),
      ]);
      const used = new Set();
      // A workout saved while we page through can push another onto two pages.
      const slim = [...new Map(workouts.map(w => [w.id, w])).values()].map(w => ({
        id: w.id, title: w.title, start_time: w.start_time, end_time: w.end_time,
        exercises: (w.exercises || []).map(e => {
          used.add(e.exercise_template_id);
          return {
            title: e.title, exercise_template_id: e.exercise_template_id,
            sets: (e.sets || []).map(({ type, weight_kg, reps, distance_meters, duration_seconds }) => ({ type, weight_kg, reps, distance_meters, duration_seconds })),
          };
        }),
      }));
      return {
        workouts: slim,
        templates: templates.filter(t => used.has(t.id)).map(({ id, title, type, primary_muscle_group }) => ({ id, title, type, primary_muscle_group })),
      };
    },
  };
}
