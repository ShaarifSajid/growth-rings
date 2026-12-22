// Loads either the connected lifter or the sample one, and remembers choices in this browser.
import { normalise } from './train.js';
import { demoData } from './demo.js';

export async function loadTraining() {
  const q = new URLSearchParams(location.search);
  const me = await fetch('/api/me').then(r => r.json()).catch(() => ({ connected: false, canConnect: false }));
  let notice = q.has('declined') ? 'You declined on Hevy, so here is the sample lifter.' : q.has('failed') ? 'Hevy sign-in did not finish. Please try again.' : q.has('unconfigured') ? 'Connecting is not set up on this copy yet.' : '';
  if (me.connected && !q.has('demo')) {
    const r = await fetch('/api/training').catch(() => null);
    const body = r && await r.json().catch(() => null);
    if (r?.ok && body) {
      const sessions = normalise(body);
      if (sessions.length) return { live: true, me, user: body.user, sessions, notice };
      notice = 'Your Hevy account has no logged sets yet, so here is the sample lifter.';
    } else notice = `${body?.error || 'We could not reach the server'}. Showing the sample lifter.`;
  }
  const d = demoData();
  return { live: false, me, user: d.user, sessions: normalise(d), notice };
}
export function store(app, who) {
  const key = `${app}:${who}`;
  return {
    get: () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } },
    set: v => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } },
    drop: () => { try { localStorage.removeItem(key); } catch { /* storage blocked */ } },
  };
}
export async function disconnect() { await fetch('/auth/logout', { method: 'POST' }); location.href = '/'; }
export const defaultUnit = () => /-(US|LR|MM)$/i.test(navigator.language) ? 'lb' : 'kg';
export function download(canvas, name) {
  return new Promise(done => canvas.toBlob(b => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); done();
  }, 'image/png'));
}
