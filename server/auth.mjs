// Neon Auth (managed Better Auth) is called from the server only. The browser holds one HttpOnly cookie.
import { Bad } from './content.mjs';
const COOKIE = 'sb_session';
const readCookie = (req, name) => (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1) || '';
export const sessionCookie = (value, secure, maxAge = 60 * 60 * 24 * 7) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;

export function createAuth(env) {
  if (env.LOCAL_AUTH) return localAuth(env);
  const base = (env.NEON_AUTH_URL || '').replace(/\/$/, '');
  const call = async (path, { method = 'POST', body, origin, cookie } = {}) => {
    if (!base) throw new Bad('Login is not configured yet. Add NEON_AUTH_URL.', 503);
    const r = await fetch(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const data = await r.json().catch(() => ({}));
    const set = (r.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).filter(c => /session_token=./.test(c));
    return { ok: r.ok, status: r.status, data, cookie: set.join('; ') };
  };
  return {
    async login(email, password, origin) {
      const r = await call('/sign-in/email', { body: { email, password }, origin });
      return r.ok && r.cookie ? r.cookie : null;
    },
    async user(token, origin) {
      const r = await call('/get-session', { method: 'GET', cookie: token, origin });
      return r.ok && r.data?.user ? { email: String(r.data.user.email).toLowerCase(), renewed: r.cookie } : null;
    },
    async logout(token, origin) { await call('/sign-out', { body: {}, cookie: token, origin }); },
    async forgot(email, origin) {
      const r = await call('/request-password-reset', { body: { email, redirectTo: origin + '/admin/reset' }, origin });
      if (!r.ok) console.error('reset request failed', r.status, r.data?.code || r.data?.message);
    },
    async reset(token, password, origin) {
      const r = await call('/reset-password', { body: { token, newPassword: password }, origin });
      if (!r.ok) throw new Bad(r.data?.message || 'That reset link is invalid or expired. Request a new one.');
    },
    async change(token, current, next, origin) {
      const r = await call('/change-password', { body: { currentPassword: current, newPassword: next, revokeOtherSessions: true }, cookie: token, origin });
      if (!r.ok) throw new Bad('Your current password is not right.');
      return r.cookie || token;
    }
  };
}
function localAuth(env) { // used only by the local test server
  const sessions = new Map(); let pw = env.LOCAL_AUTH;
  return {
    login: async (e, p) => { if (p !== pw) return null; const t = 't=' + crypto.randomUUID(); sessions.set(t, e); return t; },
    user: async t => sessions.has(t) ? { email: sessions.get(t) } : null,
    logout: async t => { sessions.delete(t); }, forgot: async () => {},
    reset: async (t, p) => { if (t !== 'good') throw new Bad('That reset link is invalid or expired. Request a new one.'); pw = p; },
    change: async (t, c, n) => { if (c !== pw) throw new Bad('Your current password is not right.'); pw = n; return t; }
  };
}

export async function requireAdmin(req, { auth, db, origin }) {
  const token = decodeURIComponent(readCookie(req, COOKIE));
  const user = token && await auth.user(token, origin);
  if (user) {
    const [row] = await db.q('select 1 from admin_users where email = $1', [user.email]);
    if (row) return { ...user, token };
  }
  throw new Bad('Please sign in.', 401);
}
