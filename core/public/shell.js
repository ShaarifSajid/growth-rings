// Loads either the connected lifter or the sample one, and remembers choices in this browser.
import { normalise, lifting } from './train.js';
import { demoData } from './demo.js';

// onFetch runs once we know there is a real account to read.
export async function loadTraining(onFetch = () => {}) {
  const q = new URLSearchParams(location.search);
  const me = await fetch('/api/me').then(r => r.json()).catch(() => null) || { connected: false, canConnect: true, offline: true };
  let notice = q.has('declined') ? 'You chose not to connect. You can change your mind any time.' : q.has('failed') ? 'Hevy sign-in did not finish. Please try again.' : q.has('unconfigured') ? 'Connecting is not set up on this copy yet.' : me.offline ? 'We could not reach the server. Check your connection and reload.' : '';
  // Said once: a reload or a bookmark should not repeat it.
  if (notice && !me.offline) history.replaceState(null, '', location.pathname);
  if (me.connected && !q.has('demo')) {
    onFetch();
    const r = await fetch('/api/training').catch(() => null);
    const body = r && await r.json().catch(() => null);
    if (r?.ok && body) {
      const sessions = lifting(normalise(body), Date.now());
      if (sessions.length) return { live: true, me, user: body.user, sessions, notice };
      notice = 'Your Hevy account has no lifting logged yet. Log a workout, then come back to plant your tree.';
    } else {
      if (r?.status === 401) me.connected = false;
      notice = `${body?.error || 'The server did not answer. Try again in a minute'}.`;
    }
  }
  const d = demoData();
  return { live: false, example: q.has('demo'), me, user: d.user, sessions: normalise(d), notice };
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
