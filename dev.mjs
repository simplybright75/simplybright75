// Local test server: uses .env (Neon or local Postgres) if DATABASE_URL is set, or renders a read-only preview from starter.js.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from './server/handler.mjs';
import { renderPage, notFound } from './server/pages.mjs';

try { process.loadEnvFile?.('.env'); } catch {}
const PUB = fileURLToPath(new URL('./public', import.meta.url));
const MIME = { css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
const dbUrl = process.env.DATABASE_URL || '';
const isLocalPg = /localhost|127\.0\.0\.1/.test(dbUrl);
const env = {
  ...(isLocalPg ? { LOCAL_PG: '1' } : {}),
  LOCAL_AUTH: process.env.LOCAL_AUTH || 'test-password-123',
  LOCAL_MEDIA: process.env.LOCAL_MEDIA || './.media',
  DATABASE_URL: dbUrl,
  ADMIN_EMAIL: process.env.ADMIN_EMAIL || 'olalekanbright387@gmail.com',
  NEON_AUTH_URL: process.env.NEON_AUTH_URL || '',
  STORAGE_ENDPOINT: process.env.STORAGE_ENDPOINT || '',
  STORAGE_ACCESS_KEY_ID: process.env.STORAGE_ACCESS_KEY_ID || '',
  STORAGE_SECRET_ACCESS_KEY: process.env.STORAGE_SECRET_ACCESS_KEY || '',
  STORAGE_BUCKET: process.env.STORAGE_BUCKET || 'media',
  STORAGE_REGION: process.env.STORAGE_REGION || 'eu-central-1'
};

let previewSite;
function getPreviewSite() {
  if (previewSite) return previewSite;
  const LOGOS = JSON.parse(fs.readFileSync(new URL('./scripts/logos-map.json', import.meta.url), 'utf8'));
  const src = fs.readFileSync(new URL('./scripts/starter.js', import.meta.url), 'utf8');
  const { SEED, CATS } = new Function('LOGOS', src + ';return {SEED,CATS}')(LOGOS);
  const S = SEED();
  S.page.order = ['about', 'expertise', 'projects', 'stack', 'process', 'logs', 'testimonials', 'contact'];
  S.page.labels = { ...S.page.labels, book: 'Book a call' };
  S.settings = { ...S.settings, bookingUrl: '', ogImage: '/og.png', searchVerification: '', allowIndexing: true };
  S.techCats = CATS;
  S.tech = S.tech.map(t => ({ ...t, category: CATS[t.cat] }));
  S.projects = S.projects.map(p => ({ ...p, status: p.published ? 'published' : 'draft', updated: '2026-12-30' }));
  S.logs = S.logs.map(l => ({ ...l, slug: l.id, excerpt: l.summary, content: l.body, category: l.type, status: l.published ? 'published' : 'draft', updated: l.date, author: 'SimplyBright' }));
  S.testimonials = S.testimonials.map(t => ({ ...t, status: t.published ? 'published' : 'draft' }));
  return (previewSite = S);
}

const port = process.env.PORT || 8888;
http.createServer(async (req, r) => {
  const u = new URL(req.url, 'http://' + req.headers.host);
  const file = path.join(PUB, u.pathname);
  if (file.startsWith(PUB) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    r.writeHead(200, { 'content-type': MIME[file.split('.').pop()] || 'application/octet-stream' });
    return fs.createReadStream(file).pipe(r);
  }
  if (!dbUrl) {
    if (u.pathname.startsWith('/admin') || u.pathname.startsWith('/api/')) {
      r.writeHead(503, { 'content-type': 'text/html; charset=utf-8' });
      return r.end('<!doctype html><body style="background:#0a0a0c;color:#eeebe6;font-family:system-ui;padding:40px;max-width:600px;margin:auto"><h2>Database not connected yet</h2><p>Add <code>DATABASE_URL=...</code> from Neon to <code>.env</code> in the project root, then restart <code>node dev.mjs</code> to test <code>/admin</code>.</p><p><a href="/" style="color:#ff8a8e">Back to homepage preview</a></p></body>');
    }
    const S = getPreviewSite();
    const pageHtml = renderPage(S, u.pathname, u.origin) || notFound(S, u.origin);
    r.writeHead(pageHtml.includes('Page not found') ? 404 : 200, { 'content-type': 'text/html; charset=utf-8' });
    return r.end(pageHtml);
  }
  const chunks = []; for await (const c of req) chunks.push(c);
  const out = await handle(new Request(u, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), {}, env);
  const h = Object.fromEntries(out.headers); const sc = out.headers.getSetCookie(); if (sc.length) h['set-cookie'] = sc;
  r.writeHead(out.status, h); r.end(Buffer.from(await out.arrayBuffer()));
}).listen(port, () => console.log('http://localhost:' + port + (dbUrl ? ' (connected to DB)' : ' (preview mode - add DATABASE_URL in .env for /admin)')));
