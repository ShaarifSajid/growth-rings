// Sign-in state lives in an encrypted, http-only cookie, so there is no token database to leak.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const CHUNK = 3500; // browsers cap a cookie near 4 KB; long tokens are split

export function makeSessions(secret, { secure }) {
  const key = createHash('sha256').update(secret).digest();
  const flags = `Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;

  function seal(obj) {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
  }
  function open(text) {
    try {
      const b = Buffer.from(text, 'base64url');
      const d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
      d.setAuthTag(b.subarray(12, 28));
      return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
    } catch { return null; }
  }
  function cookies(req) {
    const out = {};
    for (const part of (req.headers.cookie || '').split(';')) {
      const i = part.indexOf('=');
      if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    }
    return out;
  }
  const add = (res, line) => res.appendHeader('Set-Cookie', line);

  return {
    read(req) {
      const c = cookies(req);
      let s = '';
      for (let i = 0; c['s' + i]; i++) s += c['s' + i];
      return s ? open(s) : null;
    },
    write(res, obj) {
      const s = seal(obj);
      let i = 0;
      for (; i * CHUNK < s.length; i++) add(res, `s${i}=${s.slice(i * CHUNK, (i + 1) * CHUNK)}; ${flags}; Max-Age=2592000`);
      for (; i < 5; i++) add(res, `s${i}=; ${flags}; Max-Age=0`);
    },
    clear(res) { for (let i = 0; i < 5; i++) add(res, `s${i}=; ${flags}; Max-Age=0`); },
    setState(res, v) { add(res, `st=${v}; ${flags}; Max-Age=600`); },
    takeState(req, res) { add(res, `st=; ${flags}; Max-Age=0`); return cookies(req).st || null; },
  };
}
