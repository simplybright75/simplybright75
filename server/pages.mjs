import { esc, nav, footer, home, archive, study, logPage, aboutBlock, coverMedia, published } from '../public/assets/render.js';

const clip = (s, n = 160) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s\S*$/, '') + '…' : s; };
const abs = (origin, u) => !u ? '' : /^https?:/.test(u) ? u : origin + u;
const json = o => JSON.stringify(o).replace(/</g, '\\u003c');

export function shell({ S, origin, path, title, desc, image, type = 'website', body, active = '', ld = [], data, script = 'site.js', noindex = false }) {
  const st = S.settings, canon = origin + path, og = abs(origin, image || st.ogImage);
  const org = { '@type': 'Organization', '@id': origin + '/#org', name: 'SimplyBright', url: origin + '/', description: st.brand, sameAs: [st.linkedin, st.x, st.github].filter(Boolean), ...(st.email ? { email: st.email } : {}) };
  const graph = { '@context': 'https://schema.org', '@graph': [org, { '@type': 'WebSite', '@id': origin + '/#site', name: 'SimplyBright', url: origin + '/', publisher: { '@id': origin + '/#org' } }, { '@type': 'WebPage', url: canon, name: title, description: desc, isPartOf: { '@id': origin + '/#site' } }, ...ld] };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
${noindex || st.allowIndexing === false ? '<meta name="robots" content="noindex,nofollow">' : `<link rel="canonical" href="${esc(canon)}">`}
<meta property="og:site_name" content="SimplyBright"><meta property="og:type" content="${type}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(canon)}">
${og ? `<meta property="og:image" content="${esc(og)}"><meta name="twitter:image" content="${esc(og)}">` : ''}<meta name="twitter:card" content="${og ? 'summary_large_image' : 'summary'}"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}">
${st.searchVerification ? `<meta name="google-site-verification" content="${esc(st.searchVerification)}">` : ''}
<meta name="theme-color" content="#0a0a0c"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&family=Space+Grotesk:wght@300;500;600;700&display=swap">
<link rel="stylesheet" href="/assets/app.css">
<script type="application/ld+json">${json(graph)}</script>
<script type="module" src="/assets/${script}"></script></head>
<body id="top"><a class="skip" href="#main">Skip to content</a><div id="site"><header id="nav">${nav(S, active)}</header><main id="main" tabindex="-1">${body}</main><footer id="footer">${footer(S)}</footer></div><div id="toast" role="status"></div>
${data ? `<script type="application/json" id="data">${json(data)}</script>` : ''}</body></html>`;
}

const crumbs = (origin, list) => ({ '@type': 'BreadcrumbList', itemListElement: list.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + p })) });

export function renderPage(S, path, origin) {
  const st = S.settings, base = { S, origin, path };
  if (path === '/') return shell({ ...base, title: st.seoTitle, desc: st.seoDesc, body: home(S) });
  if (path === '/about' && !S.page.hidden.about) return shell({ ...base, title: `About ${S.page.about.name} | SimplyBright`, desc: clip(S.page.about.text || st.seoDesc), active: 'about', body: `<div class="page">${aboutBlock(S, 'h1')}</div>` });
  if (path === '/projects') return shell({ ...base, title: 'Projects: GTM, AI Automation and Analytics Systems | SimplyBright', desc: 'Case studies of prospect intelligence, CRM automation, AI research agents and revenue analytics, with architecture and workflow for each.', active: 'projects', body: archive(S), ld: [crumbs(origin, [['Home', '/'], ['Projects', '/projects']])] });
  let m = path.match(/^\/projects\/([a-z0-9-]+)$/);
  if (m) {
    const p = published(S).find(p => p.slug === m[1]); if (!p) return null;
    const cov = coverMedia(p), image = p.socialImage || cov?.url;
    return shell({ ...base, title: p.seoTitle || `${p.name} | SimplyBright`, desc: p.seoDesc || clip(p.summary), image, type: 'article', active: 'projects', body: study(S, p), data: { nodes: p.nodes, edges: p.edges, flow: p.flow, media: p.media, name: p.name },
      ld: [{ '@type': 'CreativeWork', name: p.name, description: p.summary, url: origin + path, author: { '@id': origin + '/#org' }, ...(p.published ? { datePublished: p.published } : {}), dateModified: p.updated, keywords: p.tech.join(', '), ...(image ? { image: abs(origin, image) } : {}) }, crumbs(origin, [['Home', '/'], ['Projects', '/projects'], [p.name, path]])] });
  }
  m = path.match(/^\/logs\/([a-z0-9-]+)$/);
  if (m) {
    const l = S.logs.find(l => l.slug === m[1] && l.status === 'published'); if (!l) return null;
    return shell({ ...base, title: l.seoTitle || `${l.title} | SimplyBright`, desc: l.seoDesc || clip(l.excerpt), image: l.cover, type: 'article', body: logPage(l),
      ld: [{ '@type': 'BlogPosting', headline: l.title, description: l.excerpt, datePublished: l.date, dateModified: l.updated, author: { '@type': 'Organization', name: l.author }, publisher: { '@id': origin + '/#org' }, mainEntityOfPage: origin + path, ...(l.cover ? { image: abs(origin, l.cover) } : {}) }, crumbs(origin, [['Home', '/'], [l.title, path]])] });
  }
  return null;
}
export const notFound = (S, origin) => shell({ S, origin, path: '/404', title: 'Page not found | SimplyBright', desc: 'That page does not exist.', noindex: true, body: '<section class="wrap page"><h1>Page not found</h1><p class="lede">The link may be old, or the page was unpublished.</p><div class="cta"><a class="btn red" href="/">Go home</a><a class="btn" href="/projects">See projects</a></div></section>' });

export function sitemap(S, origin) {
  const u = [['/'], ['/projects'], ...(S.page.hidden.about ? [] : [['/about']]), ...published(S).map(p => ['/projects/' + p.slug, p.updated]), ...S.logs.filter(l => l.status === 'published').map(l => ['/logs/' + l.slug, l.updated])];
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${S.settings.allowIndexing === false ? '' : u.map(([p, d]) => `<url><loc>${esc(origin + p)}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('')}</urlset>`;
}
export const robots = origin => `User-agent: *\nDisallow: /admin\nDisallow: /api/\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
export const llms = (S, origin) => `# SimplyBright\n\n> ${S.settings.brand}\n\n## Projects\n${published(S).map(p => `- [${p.name}](${origin}/projects/${p.slug}): ${p.summary}`).join('\n')}\n\n## Build notes\n${S.logs.filter(l => l.status === 'published').map(l => `- [${l.title}](${origin}/logs/${l.slug}): ${l.excerpt}`).join('\n')}\n`;
export const adminShell = () => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>Admin | SimplyBright</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&family=Space+Grotesk:wght@300;500;600;700&display=swap"><link rel="stylesheet" href="/assets/app.css"><link rel="stylesheet" href="/assets/admin.css"><script type="module" src="/assets/admin.js"></script></head><body><div id="admin"><p class="wrap page">Loading</p></div><div id="modal" hidden></div><div id="toast" role="status"></div><noscript>The admin needs JavaScript.</noscript></body></html>`;
