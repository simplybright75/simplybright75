import { createHash } from 'node:crypto';
import { createDb, ensureSetup } from './db.mjs';
import { createStorage } from './storage.mjs';
import { createAuth, requireAdmin, sessionCookie } from './auth.mjs';
import * as C from './content.mjs';
import * as P from './pages.mjs';
const { Bad } = C;

const SEC = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'permissions-policy': 'camera=(), microphone=(), geolocation=()', 'strict-transport-security': 'max-age=31536000'
};
const res = (body, status = 200, headers = {}) => new Response(body, { status, headers: { ...SEC, ...headers } });
const out = (o, status = 200, headers = {}) => res(JSON.stringify(o), status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
const html = (b, status = 200, cache = true) => res(b, status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': cache ? 'public, max-age=0, must-revalidate' : 'no-store', ...(cache ? { 'netlify-cdn-cache-control': 'public, s-maxage=30, stale-while-revalidate=120' } : {}) });
const sha = s => createHash('sha256').update(s).digest('hex');

let ctxP;
const context = env => ctxP ||= (async () => ({ env, db: await createDb(env), storage: createStorage(env), auth: createAuth(env) }))();

async function limit(db, key, max, minutes) {
  const [r] = await db.q(`insert into rate_limits (key, hits, reset_at) values ($1, 1, now() + make_interval(mins => $2))
    on conflict (key) do update set hits = case when rate_limits.reset_at < now() then 1 else rate_limits.hits + 1 end,
      reset_at = case when rate_limits.reset_at < now() then excluded.reset_at else rate_limits.reset_at end returning hits`, [key, minutes]);
  if (r.hits > max) throw new Bad('Too many attempts. Wait a little and try again.', 429);
}
async function body(req, max = 200_000) {
  const t = await req.text(); if (t.length > max) throw new Bad('That is too large.', 413);
  if ((req.headers.get('content-type') || '').includes('form-urlencoded')) return Object.fromEntries(new URLSearchParams(t));
  try { return JSON.parse(t || '{}') ?? {}; } catch { throw new Bad('Invalid request.'); }
}
const emailOk = e => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(e) && e.length <= 200;

const TYPES = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', avif: 'image/avif' };
function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (b.toString('latin1', 4, 8) === 'ftyp' && /avif|avis/.test(b.toString('latin1', 8, 32))) return 'avif';
  return null;
}

async function track(req, info, ctx) {
  const ua = req.headers.get('user-agent') || '';
  if (/bot|crawl|spider|preview|headless|lighthouse|curl|wget/i.test(ua)) return;
  const b = await body(req, 2000);
  const path = String(b.path || '').slice(0, 200); if (!path.startsWith('/') || path.startsWith('/admin')) return;
  await limit(ctx.db, 'track:' + sha(info.ip).slice(0, 16), 300, 10);
  const [salt] = await ctx.db.q(`select value from settings where key = 'secret.salt'`);
  let ref = ''; try { const h = new URL(b.ref).hostname; if (h !== new URL(info.origin).hostname) ref = h.replace(/^www\./, ''); } catch {}
  await ctx.db.q('insert into analytics_events (visitor, kind, path, referrer, device, country) values ($1,$2,$3,$4,$5,$6)',
    [sha(new Date().toISOString().slice(0, 10) + (salt?.value || '') + info.ip + ua).slice(0, 20), b.kind === 'out' ? 'out' : 'view', b.kind === 'out' ? String(b.label || '').slice(0, 60) : path, ref.slice(0, 100), /tablet|ipad/i.test(ua) ? 'Tablet' : /mobi|android|iphone/i.test(ua) ? 'Phone' : 'Computer', info.country.slice(0, 2)]);
}

async function analytics(db, days) {
  const since = `created_at >= date_trunc('day', now()) - make_interval(days => ${days - 1})`;
  const v = `analytics_events where kind = 'view' and ${since}`;
  const [totals, live, daily, pages, entry, exit, refs, devices, countries, clicks] = await db.batch([
    [`select count(*)::int views, count(distinct visitor)::int visitors, (select count(*)::int from (select visitor from ${v} group by visitor having count(*) = 1) x) as single from ${v}`],
    [`select count(distinct visitor)::int n from analytics_events where created_at > now() - interval '5 minutes'`],
    [`select to_char(d, 'YYYY-MM-DD') as day, count(e.id)::int views, count(distinct e.visitor)::int visitors from generate_series(date_trunc('day', now()) - make_interval(days => ${days - 1}), date_trunc('day', now()), interval '1 day') d left join analytics_events e on e.kind = 'view' and date_trunc('day', e.created_at) = d group by d order by d`],
    [`select path k, count(*)::int n from ${v} group by path order by n desc limit 10`],
    [`select path k, count(*)::int n from (select distinct on (visitor) visitor, path from ${v} order by visitor, id) x group by path order by n desc limit 8`],
    [`select path k, count(*)::int n from (select distinct on (visitor) visitor, path from ${v} order by visitor, id desc) x group by path order by n desc limit 8`],
    [`select referrer k, count(distinct visitor)::int n from ${v} and referrer <> '' group by referrer order by n desc limit 8`],
    [`select device k, count(distinct visitor)::int n from ${v} group by device order by n desc`],
    [`select country k, count(distinct visitor)::int n from ${v} and country <> '' group by country order by n desc limit 8`],
    [`select path k, count(*)::int n from analytics_events where kind = 'out' and ${since} group by path order by n desc limit 8`]
  ]);
  return { ...totals[0], live: live[0].n, daily, pages, entry, exit, refs, devices, countries, clicks };
}

async function adminApi(req, path, info, ctx) {
  const { db, storage, auth } = ctx, method = req.method;
  const me = await requireAdmin(req, { auth, db, origin: info.origin });
  const renew = me.renewed && me.renewed !== me.token ? { 'set-cookie': sessionCookie(encodeURIComponent(me.renewed), info.secure) } : {};
  const ok = (o = {}) => out({ ok: true, ...o }, 200, renew);
  const log = a => db.q('insert into activity_logs (actor, action) values ($1, $2)', [me.email, a]);
  const gcRun = async before => {
    if (!storage || !before.size) return; const after = await C.usedMedia(db);
    for (const u of before) if (!after.has(u)) await storage.del(u.slice(7)).catch(e => console.error('cleanup', e.message));
  };
  const withGc = async fn => { const before = await C.usedMedia(db); const r = await fn(); await gcRun(before); return r; };
  let m;
  if (path === 'data' && method === 'GET') {
    const [S, enquiries, activity, redirects] = await Promise.all([C.loadSite(db, { admin: true }), db.q('select id, name, email, message, status, is_read as read, created_at from enquiries order by created_at desc limit 500'), db.q('select action, actor, created_at from activity_logs order by id desc limit 12'), db.q('select from_path, to_path from redirects order by created_at desc')]);
    return ok({ S, enquiries, activity, redirects, me: me.email, storage: !!storage, notify: !!(ctx.env.RESEND_API_KEY && ctx.env.NOTIFY_EMAIL) });
  }
  if (path === 'analytics' && method === 'GET') return ok({ stats: await analytics(db, Math.min(90, Math.max(1, +new URL(req.url).searchParams.get('days') || 7))) });
  if (path === 'upload' && method === 'POST') {
    if (!storage) throw new Bad('Image storage is not configured yet. Add the STORAGE variables.', 503);
    const b = await body(req, 5_800_000);
    const folder = String(b.folder || 'general').toLowerCase().split('/').map(x => x.replace(/[^a-z0-9-]/g, '')).filter(Boolean).slice(0, 3).join('/') || 'general';
    const name = `${folder}/${crypto.randomUUID()}`;
    const put = async (data, suffix) => {
      const buf = Buffer.from(String(data || ''), 'base64'); const ext = sniff(buf);
      if (!ext) throw new Bad('Only JPG, PNG, WebP or AVIF images are allowed.'); if (buf.length > 4_000_000) throw new Bad('That image is too large.');
      const key = `${name}${suffix}.${ext}`; await storage.put(key, buf, TYPES[ext]); return '/media/' + key;
    };
    return ok({ url: await put(b.data, ''), small: b.small ? await put(b.small, '.sm') : '' });
  }
  if (path === 'cleanup' && method === 'POST') {
    let n = 0; if (storage) { const used = await C.usedMedia(db); for (const o of await storage.list()) if (!used.has('/media/' + o.key) && Date.now() - new Date(o.date) > 864e5) { await storage.del(o.key); n++; } }
    await db.q('delete from rate_limits where reset_at < now()'); return ok({ removed: n });
  }
  if ((m = path.match(/^page\/(\w+)$/)) && method === 'PUT') { const b = await body(req); await withGc(() => C.savePage(db, m[1], b.value)); await log('Updated ' + m[1]); return ok(); }
  if (path === 'tech' && method === 'PUT') { const b = await body(req, 600_000); await withGc(() => C.saveTechList(db, b)); await log('Updated tech stack'); return ok(); }
  if (path === 'categories' && method === 'PUT') { await C.saveCategories(db, (await body(req)).rows); await log('Updated categories'); return ok(); }
  if (path === 'projects/order' && method === 'PUT') { const ids = (await body(req)).ids || []; await db.batch(ids.slice(0, 200).map((id, i) => ['update projects set position = $2 where id = $1', [String(id), i]])); return ok(); }
  if (path === 'testimonials/order' && method === 'PUT') { const ids = (await body(req)).ids || []; await db.batch(ids.slice(0, 200).map((id, i) => ['update testimonials set position = $2 where id = $1', [String(id), i]])); return ok(); }
  if ((m = path.match(/^(projects|testimonials|logs)(?:\/([\w-]+))?$/))) {
    const [, kind, id] = m, table = { projects: 'projects', testimonials: 'testimonials', logs: 'build_logs' }[kind], save = { projects: C.saveProject, testimonials: C.saveTestimonial, logs: C.saveLog }[kind];
    if ((method === 'POST' && !id) || (method === 'PUT' && id)) { const b = await body(req, 600_000); const r = await withGc(() => save(db, id, b)); await log(`Saved ${kind.replace(/s$/, '')}: ${String(b.name || b.title || '').slice(0, 80)}`); return ok(r); }
    if (method === 'DELETE' && id) { await withGc(() => db.q(`delete from ${table} where id = $1`, [id])); await log('Deleted from ' + kind); return ok(); }
  }
  if ((m = path.match(/^enquiries\/(\d+)$/))) {
    if (method === 'PATCH') { const b = await body(req); await db.q('update enquiries set status = coalesce($2, status), is_read = coalesce($3, is_read) where id = $1', [+m[1], ['new', 'contacted', 'resolved', 'archived'].includes(b.status) ? b.status : null, typeof b.read === 'boolean' ? b.read : null]); return ok(); }
    if (method === 'DELETE') { await db.q('delete from enquiries where id = $1', [+m[1]]); await log('Deleted an enquiry'); return ok(); }
  }
  throw new Bad('Not found.', 404);
}

async function authApi(req, path, info, ctx) {
  const { db, auth } = ctx, ipk = sha(info.ip).slice(0, 16);
  const b = req.method === 'POST' ? await body(req, 4000) : {};
  const email = String(b.email || '').trim().toLowerCase();
  const isAdmin = async () => (await db.q('select 1 from admin_users where email = $1', [email])).length > 0;
  const pw = p => { p = String(p || ''); if (p.length < 10 || p.length > 128) throw new Bad('Use a password with at least 10 characters.'); return p; };
  if (path === 'login' && req.method === 'POST') {
    await limit(db, 'login-ip:' + ipk, 10, 15); await limit(db, 'login-email:' + sha(email).slice(0, 16), 8, 15);
    const token = emailOk(email) && await isAdmin() ? await auth.login(email, String(b.password || '').slice(0, 128), info.origin) : null;
    if (!token) throw new Bad('Email or password is wrong.', 401);
    await db.q('insert into activity_logs (actor, action) values ($1, $2)', [email, 'Signed in']);
    return out({ ok: true }, 200, { 'set-cookie': sessionCookie(encodeURIComponent(token), info.secure) });
  }
  if (path === 'forgot' && req.method === 'POST') {
    await limit(db, 'forgot:' + ipk, 4, 30);
    if (emailOk(email) && await isAdmin()) await auth.forgot(email, info.origin);
    return out({ ok: true });
  }
  if (path === 'reset' && req.method === 'POST') { await limit(db, 'reset:' + ipk, 8, 30); await auth.reset(String(b.token || ''), pw(b.password), info.origin); return out({ ok: true }); }
  if (path === 'logout' && req.method === 'POST') {
    try { const me = await requireAdmin(req, { auth, db, origin: info.origin }); await auth.logout(me.token, info.origin); } catch {}
    return out({ ok: true }, 200, { 'set-cookie': sessionCookie('', info.secure, 0) });
  }
  if (path === 'password' && req.method === 'POST') {
    const me = await requireAdmin(req, { auth, db, origin: info.origin }); await limit(db, 'pw:' + ipk, 6, 30);
    const token = await auth.change(me.token, String(b.current || ''), pw(b.password), info.origin);
    return out({ ok: true }, 200, { 'set-cookie': sessionCookie(encodeURIComponent(token), info.secure) });
  }
  throw new Bad('Not found.', 404);
}

async function contact(req, info, ctx) {
  const b = await body(req, 20_000), form = (req.headers.get('content-type') || '').includes('form-urlencoded');
  const done = () => form ? res(null, 303, { location: '/?sent=1#contact' }) : out({ ok: true });
  if (b.website) return done(); // honeypot
  const name = String(b.name || '').trim(), email = String(b.email || '').trim(), message = String(b.message || '').trim();
  if (!name || name.length > 100) throw new Bad('Enter your name.');
  if (!emailOk(email)) throw new Bad('Enter a valid email address.');
  if (!message || message.length > 4000) throw new Bad('Write a short message.');
  await limit(ctx.db, 'contact:' + sha(info.ip).slice(0, 16), 5, 60); await limit(ctx.db, 'contact-all', 60, 60);
  const [dup] = await ctx.db.q(`select 1 from enquiries where email = $1 and message = $2 and created_at > now() - interval '1 day'`, [email, message]);
  if (dup) return done();
  await ctx.db.q('insert into enquiries (name, email, message, ip_hash) values ($1,$2,$3,$4)', [name, email, message, sha(info.ip).slice(0, 16)]);
  const { RESEND_API_KEY: key, NOTIFY_EMAIL: to, NOTIFY_FROM: from } = ctx.env;
  if (key && to) await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ from: from || 'SimplyBright <onboarding@resend.dev>', to, reply_to: email, subject: 'New enquiry from ' + name, text: `${message}\n\n${name} <${email}>` }) }).catch(e => console.error('notify', e.message));
  return done();
}

export async function handle(req, meta = {}, env = process.env) {
  const u = new URL(req.url), path = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, '') : '/';
  const origin = (env.SITE_URL || u.origin).replace(/\/$/, '');
  const info = { origin: u.origin, ip: meta.ip || req.headers.get('x-nf-client-connection-ip') || 'local', country: meta.geo?.country?.code || '', secure: u.protocol === 'https:' };
  const api = path.startsWith('/api/');
  try {
    if (!env.DATABASE_URL) return api ? out({ error: 'DATABASE_URL is not set.' }, 503) : html('<h1>Setup needed</h1><p>Add the DATABASE_URL environment variable in Netlify, then redeploy.</p>', 503, false);
    if (path === '/admin' || path.startsWith('/admin/')) return res(P.adminShell(), 200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' });
    const ctx = await context(env); await ensureSetup(ctx.db, env);
    if (api) {
      // same-origin only for anything that changes data
      if (req.method !== 'GET') { const o = req.headers.get('origin'); if (o && o !== u.origin) return out({ error: 'Cross-site request blocked.' }, 403); if (!o && path.startsWith('/api/admin')) return out({ error: 'Missing origin.' }, 403); }
      if (path === '/api/contact' && req.method === 'POST') return await contact(req, info, ctx);
      if (path === '/api/track' && req.method === 'POST') { await track(req, info, ctx).catch(e => console.error('track', e.message)); return res(null, 204); }
      if (path.startsWith('/api/auth/')) return await authApi(req, path.slice(10), info, ctx);
      if (path.startsWith('/api/admin/')) return await adminApi(req, path.slice(11), info, ctx);
      return out({ error: 'Not found.' }, 404);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return res('Method not allowed', 405);
    if (path.startsWith('/media/')) {
      const key = path.slice(7); const ext = key.split('.').pop();
      const file = /^[\w\-/.]+$/.test(key) && !key.includes('..') && TYPES[ext] && ctx.storage ? await ctx.storage.get(key) : null;
      return file ? res(file, 200, { 'content-type': TYPES[ext], 'cache-control': 'public, max-age=31536000, immutable', 'netlify-cdn-cache-control': 'public, s-maxage=31536000, immutable' }) : res('Not found', 404);
    }
    if (path !== u.pathname) return res(null, 301, { location: path + u.search });
    const S = await C.loadSite(ctx.db);
    if (path === '/sitemap.xml') return res(P.sitemap(S, origin), 200, { 'content-type': 'application/xml' });
    if (path === '/robots.txt') return res(P.robots(origin), 200, { 'content-type': 'text/plain' });
    if (path === '/llms.txt') return res(P.llms(S, origin), 200, { 'content-type': 'text/plain; charset=utf-8' });
    const page = P.renderPage(S, path, origin);
    if (page) return html(page);
    const [r] = await ctx.db.q('select to_path from redirects where from_path = $1', [path]);
    if (r) return res(null, 301, { location: r.to_path });
    return html(P.notFound(S, origin), 404, false);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    const msg = status === 500 ? 'Something went wrong on the server.' : e.message;
    return api ? out({ error: msg }, status) : html(`<h1>Temporarily unavailable</h1><p>Please refresh in a moment.</p>`, status, false);
  }
}
