// Pure HTML renderers, used by the server (SSR) and by the admin preview.
import { ICONS } from './icons.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
export const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'item';
export const okUrl = u => /^https?:\/\/\S+\.\S+/i.test(u || '');
const list = s => `<ul class="ticks">${lines(s).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
const paras = s => String(s || '').split(/\n\n+/).filter(x => x.trim()).map(p => `<p>${esc(p)}</p>`).join('');
export const icon = i => { if (!i) return ''; if (i.startsWith('/') || i.startsWith('data:')) return `<img class="ic" src="${esc(i)}" alt="" width="18" height="18">`; const c = ICONS[i]; return c ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${c[1]}</svg>` : ''; };
const ACC = ['red', 'blue', 'green', 'amber'];
export const accent = p => ACC.includes(p.accent) ? p.accent : ({ 'GTM Systems': 'red', 'Automation': 'blue', 'AI & Agents': 'green', 'Data & Intelligence': 'amber' }[p.category] || 'blue');
export const NAVK = ['about', 'expertise', 'projects', 'stack', 'contact'];
const chips = a => `<div class="chips">${a.map(x => `<span>${esc(x)}</span>`).join('')}</div>`;
export const img = (m, alt, sizes, eager) => `<img src="${esc(m.url)}"${m.small ? ` srcset="${esc(m.small)} 640w, ${esc(m.url)} 1600w" sizes="${sizes}"` : ''}${m.width ? ` width="${m.width}" height="${m.height}"` : ''} alt="${esc(m.alt || alt)}"${eager ? '' : ' loading="lazy"'} decoding="async">`;

/* product window previews */
export function preview(kind, p) {
  const bar = t => `<div class="pvbar"><i></i><i></i><i></i><span>${t}</span></div>`;
  const wrap = inner => `<div class="pv" aria-hidden="true">${inner}</div>`;
  if (kind === 'table') return wrap(`${bar('Account intelligence')}<div class="pvb"><div class="row hd"><span>Account</span><span>Signal</span><span>Fit</span><span>Tier</span></div>${[['Northfield', 'Hiring SDRs', 88, 'A'], ['Acme Co', 'New CRM', 74, 'B'], ['Delta Logistics', 'Expansion', 69, 'B'], ['Harbor Labs', 'No signal', 41, 'C'], ['Ridge Energy', 'Funding news', 83, 'A']].map(r => `<div class="row"><span>${r[0]}</span><span>${r[1]}</span><span><em style="--w:${r[2]}%"></em></span><span class="tier t${r[3]}">${r[3]}</span></div>`).join('')}</div>`);
  if (kind === 'kanban') return wrap(`${bar('Lead pipeline')}<div class="pvb kan">${[['New', ['Web form', 'Ad lead', 'Referral']], ['Routed', ['Demo request', 'Pricing page']], ['Follow up', ['Overdue call', 'Proposal']], ['Won', ['Closed deal']]].map(c => `<div><h6>${c[0]}</h6>${c[1].map((x, i) => `<div class="card${x === 'Overdue call' ? ' late' : ''}">${x}<small>Owner ${'ABC'[i]}</small></div>`).join('')}</div>`).join('')}</div>`);
  if (kind === 'report') return wrap(`${bar('Weekly market brief')}<div class="pvb rep"><aside><span class="on">Competitor A</span><span>Competitor B</span><span>Competitor C</span></aside><article><h6>Pricing page changed</h6><p>A new usage based tier appears beside the two existing plans. <sup>1</sup></p><div class="diff"><s>Two plans, billed yearly</s><ins>Three plans, monthly option</ins></div><h6>Messaging shift</h6><p>Homepage now leads with workflow automation. <sup>2</sup></p><small>[1] pricing snapshot &nbsp; [2] home snapshot</small></article></div>`);
  if (kind === 'dashboard') return wrap(`${bar('Revenue analytics')}<div class="pvb dash"><div class="kpis">${[['Pipeline', '420'], ['Win rate', '24%'], ['Cycle', '38d']].map(k => `<div><small>${k[0]}</small><strong>${k[1]}</strong></div>`).join('')}</div><svg viewBox="0 0 300 90" preserveAspectRatio="none"><path d="M0 70 30 62 60 66 90 48 120 52 150 40 180 44 210 28 240 32 270 18 300 14V90H0Z"/><path d="M0 70 30 62 60 66 90 48 120 52 150 40 180 44 210 28 240 32 270 18 300 14" fill="none" stroke-width="2"/></svg><div class="bars">${[['Search', 82], ['Social', 54], ['Outbound', 67], ['Referral', 38]].map(b => `<div><span>${b[0]}</span><em style="--w:${b[1]}%"></em></div>`).join('')}</div></div>`);
  const nodes = (p?.nodes || []).slice(0, 4);
  return wrap(`${bar(esc(p?.name || 'Project'))}<div class="pvb flow">${nodes.map(n => `<span>${esc(n.label)}</span>`).join('<i>•</i>') || `<span>${esc(p?.name || '')}</span>`}</div>`);
}
export const coverMedia = p => (p.media || []).find(m => m.cover) || (p.media || [])[0];
export const cover = p => { const m = coverMedia(p); return m ? `<div class="pv">${img(m, p.name + ' cover', '(max-width:720px) 92vw, 600px')}</div>` : preview(p.preview, p); };
export const card = (p, big) => `<article class="proj ac-${accent(p)}${big ? ' big' : ''}" data-cat="${esc(p.category)}" data-q="${esc([p.name, p.summary, p.category, ...p.tech].join(' ').toLowerCase())}"><a href="/projects/${esc(p.slug)}" class="pvlink" aria-label="View ${esc(p.name)}">${cover(p)}</a><div class="pbody"><div class="meta"><span class="cat">${esc(p.category)}</span></div><h3><a href="/projects/${esc(p.slug)}">${esc(p.name)}</a></h3><p>${esc(p.summary)}</p>${chips(p.tech.slice(0, 5))}<a class="more" href="/projects/${esc(p.slug)}">View case study<span class="vh"> of ${esc(p.name)}</span></a></div></article>`;

export const social = S => [['LinkedIn', S.settings.linkedin], ['X', S.settings.x], ['GitHub', S.settings.github]].filter(([, u]) => okUrl(u)).map(([n, u]) => `<a class="soc" href="${esc(u)}" target="_blank" rel="noopener me" data-out="${n}">${n}</a>`).join('');

function techSection(S) {
  const cats = S.techCats;
  return `<div class="filters" role="group" aria-label="Filter tools by category"><button class="on" data-tf="all" aria-pressed="true">All tools</button>${cats.map(c => `<button data-tf="${esc(c)}" aria-pressed="false">${esc(c)}</button>`).join('')}</div>
  <div class="cloud">${cats.map((c, i) => `<div class="cluster c${i}" data-c="${esc(c)}"><h3>${esc(c)}</h3><ul>${S.tech.filter(t => t.category === c).map((t, j) => `<li class="bub s${t.size}" tabindex="0" style="--d:${(-(j * 1.3 + i * .7) % 7).toFixed(1)}s;--t:${6 + ((j * 3 + i) % 5)}s"><span class="in">${t.logo ? `<img class="${t.logo.includes('pipedream') ? 'wm' : ''}" src="${esc(t.logo)}" alt="" width="20" height="20" loading="lazy">` : `<b class="mono">${esc(t.mono || t.name.slice(0, 2))}</b>`}<span>${esc(t.name)}</span></span><span class="tip" role="tooltip">${esc(t.tip)}</span></li>`).join('')}</ul></div>`).join('')}</div>`;
}
const shead = (S, k) => { const [h, t] = S.page.heads[k] || [k, '']; const sub = t || (k === 'expertise' ? S.settings.brand : ''); return `<header><h2>${esc(h)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</header>`; };
export const published = S => S.projects.filter(p => p.status === 'published');

export function aboutBlock(S, Tag = 'h2') {
  const a = S.page.about;
  const [h] = S.page.heads.about || ['About'];
  const cap = a.caption || 'Your go-to GTM engineer.';
  return `<section class="wrap sec" id="about"><header><${Tag}>${esc(h)}</${Tag}></header><div class="about">${a.photo ? `<div class="photo-wrap"><img class="photo-img" src="${esc(a.photo)}" alt="${esc(a.name)}" width="420" height="525" loading="lazy"><p class="photo-tag">${esc(cap)}</p></div>` : `<div class="photo mark" aria-hidden="true">${esc((a.name || 'S').slice(0, 1))}</div>`}<div class="about-copy"><h3>${esc(a.name)}</h3><p class="role">${esc(a.role)}</p>${paras(a.text)}</div></div></section>`;
}
const SHOW = 4;
export const SECT = {
  about: S => aboutBlock(S),
  expertise: S => `<section class="wrap sec" id="expertise">${shead(S, 'expertise')}<div class="exp">${S.page.expertise.map((e, i) => { const more = e.items.length - SHOW; return `<div class="exrow glass"><div><h3>${esc(e.title)}</h3><p>${esc(e.text)}</p></div><div class="exlist${more > 0 ? ' fold' : ''}"><ul id="ex${i}">${e.items.map(x => `<li>${icon(x.icon)}<span>${esc(x.text)}</span></li>`).join('')}</ul>${more > 0 ? `<button class="exmore" aria-expanded="false" aria-controls="ex${i}" data-more="${more}"><span>Show ${more} more</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>` : ''}</div></div>`; }).join('')}</div></section>`,
  projects: S => { const feat = published(S).filter(p => p.featured).slice(0, 4); return feat.length ? `<section class="wrap sec" id="projects">${shead(S, 'projects')}<div class="showcase">${feat.map((p, i) => card(p, i === 0 || i === 3)).join('')}</div><div class="center"><a class="btn" href="/projects">${esc(S.page.labels.viewAll)}</a></div></section>` : ''; },
  stack: S => `<section class="wrap sec" id="stack">${shead(S, 'stack')}${techSection(S)}</section>`,
  process: S => `<section class="wrap sec" id="process">${shead(S, 'process')}<ol class="process">${S.page.process.map((s, i) => `<li><b>${i + 1}</b><div><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div></li>`).join('')}</ol></section>`,
  logs: S => { const lg = S.logs.filter(l => l.status === 'published').slice(0, 3); return lg.length ? `<section class="wrap sec minor" id="logs">${shead(S, 'logs')}<div class="logs">${lg.map(l => `<a href="/logs/${esc(l.slug)}"><span class="muted sm">${esc(l.category)}, ${esc(l.date)}</span><h3>${esc(l.title)}</h3><p>${esc(l.excerpt)}</p></a>`).join('')}</div></section>` : ''; },
  testimonials: S => { const tm = S.testimonials.filter(t => t.status === 'published'); return tm.length ? `<section class="wrap sec minor" id="testimonials">${shead(S, 'testimonials')}<div class="swipe${tm.length > 1 ? ' many' : ''}" tabindex="0" role="region" aria-label="Testimonials, swipe or use arrow keys">${tm.map(t => `<figure><blockquote>${esc(t.quote)}</blockquote><figcaption>${t.image ? `<img class="av" src="${esc(t.image)}" alt="" width="42" height="42" loading="lazy">` : `<span class="av" aria-hidden="true">${esc(t.name.slice(0, 1))}</span>`}<span><b>${esc(t.name)}</b><small>${esc([t.role, t.company].filter(Boolean).join(', '))}</small></span>${t.logo ? `<img class="clogo" src="${esc(t.logo)}" alt="${esc(t.company)} logo" loading="lazy">` : ''}</figcaption></figure>`).join('')}</div>${tm.length > 1 ? `<div class="snav"><button class="btn sm" data-sw="-1" aria-label="Previous testimonial">‹</button><div class="dots">${tm.map((t, i) => `<button data-dot="${i}" aria-label="Testimonial ${i + 1}"${i ? '' : ' class="on"'}></button>`).join('')}</div><button class="btn sm" data-sw="1" aria-label="Next testimonial">›</button></div>` : ''}</section>` : ''; },
  contact: S => {
    const [h, t] = S.page.heads.contact, L = S.page.labels, s = S.settings;
    const book = okUrl(s.bookingUrl) ? `<a class="btn red" href="${esc(s.bookingUrl)}" target="_blank" rel="noopener" data-out="Book a call">${esc(L.book)}</a>` : `<button class="btn red" type="button" data-book>${esc(L.book)}</button>`;
    return `<section class="wrap sec" id="contact"><div class="contact glass"><div><h2>${esc(h)}</h2><p>${esc(t)}</p><div class="cta bookrow">${book}</div>${s.email ? `<p class="mail"><a href="mailto:${esc(s.email)}" data-out="Email">${esc(s.email)}</a> <button class="btn sm" type="button" data-copy="${esc(s.email)}">Copy</button></p>` : ''}<div class="socs">${social(S)}</div></div>
<form id="cform" novalidate method="post" action="/api/contact"><label>${esc(L.name)}<input id="f-name" name="name" autocomplete="name" maxlength="100" required><small id="e-name"></small></label><label>${esc(L.email)}<input id="f-email" name="email" type="email" autocomplete="email" maxlength="200" required><small id="e-email"></small></label><label>${esc(L.message)}<textarea id="f-message" name="message" rows="5" maxlength="4000" required></textarea><small id="e-message"></small></label><input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><button class="btn red" type="submit">${esc(L.send)}</button><p class="fstat" role="status"></p></form></div></section>`;
  }
};
export const shown = S => S.page.order.filter(k => SECT[k] && !S.page.hidden[k] && (k !== 'about' || S.page.about.home));

export function home(S) {
  const h = S.page.hero, parts = h.title.split('&'), end = s => esc(s).replace(/\.$/, '<em>.</em>');
  const title = parts.length === 2 ? `${esc(parts[0])}<span>&amp;</span>${end(parts[1])}` : end(h.title);
  return `<section class="hero wrap" id="top"><div class="hcopy">${S.settings.availability ? `<p class="avail"><i></i>${esc(S.settings.availability)}</p>` : ''}<h1>${title}</h1><p class="lede">${esc(h.text)}</p><div class="cta"><a class="btn red" href="/#projects">${esc(h.primary)}</a><a class="btn" href="/#contact">${esc(h.secondary)}</a></div><ul class="focus">${h.focus.map(x => `<li>${icon(x.icon)}<span>${esc(x.text)}</span></li>`).join('')}</ul></div></section>${shown(S).map(k => SECT[k](S)).join('')}`;
}
export function nav(S, active) {
  return `<a class="word" href="/" aria-label="SimplyBright, home">Simply<b>Bright</b></a><nav id="links" aria-label="Main">${NAVK.filter(k => !S.page.hidden[k]).map(k => { const href = k === 'about' && !S.page.about.home ? '/about' : '/#' + k; return `<a href="${href}" data-nav="${k}" class="${k === 'contact' ? 'ncta' : ''}${active === k ? ' on' : ''}"${active === k ? ' aria-current="true"' : ''}>${esc(S.page.nav[k])}</a>`; }).join('')}</nav><button id="burger" aria-label="Menu" aria-expanded="false" aria-controls="links"><i></i><i></i></button>`;
}
export function footer(S) {
  return `<div class="wrap foot"><div><a class="word" href="/">Simply<b>Bright</b></a><p>${esc(S.settings.footer)}</p></div><nav aria-label="Footer">${NAVK.filter(k => !S.page.hidden[k]).map(k => `<a href="${k === 'about' && !S.page.about.home ? '/about' : '/#' + k}">${esc(S.page.nav[k])}</a>`).join('')}</nav><div class="socs">${social(S)}</div><div class="fline"><span>© ${new Date().getFullYear()} SimplyBright</span><a href="#top" class="totop">${esc(S.page.labels.top)}</a></div></div>`;
}
export function archive(S) {
  const r = published(S);
  return `<section class="wrap page"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">Projects</span></nav><h1>All projects</h1><p class="lede">Filter by category or search by name, tool or topic.</p><div class="tools"><label class="vh" for="q">Search projects</label><input id="q" type="search" placeholder="Search projects"><div class="filters">${['All', ...S.categories].map((c, i) => `<button data-cat="${esc(c)}" class="${i ? '' : 'on'}" aria-pressed="${!i}">${esc(c)}</button>`).join('')}</div></div><h2 class="vh">Project list</h2><div id="res" class="grid">${r.map(p => card(p)).join('')}</div><p class="empty" id="none" hidden>No projects match. Clear the search or choose All.</p></section>`;
}
export function study(S, p) {
  const sec = (k, t, h) => h ? `<section id="cs-${k}"><h2>${t}</h2>${h}</section>` : '';
  const txt = s => s && s.trim() ? paras(s) : '', ls = s => lines(s).length ? list(s) : '';
  const nm = id => p.nodes.find(n => n.id === id)?.label || '';
  const arch = p.nodes.length ? sec('arch', 'System architecture and workflow', `<p class="muted">Pulses show the direction of data. Select a component to inspect it.</p><div id="csdg"></div><details class="steps"><summary>Read the architecture as text</summary><ol>${p.nodes.map(n => `<li><b>${esc(n.label)}</b>. ${esc(n.desc)}${p.edges.some(e => e.from === n.id) ? ` Sends to ${esc(p.edges.filter(e => e.from === n.id).map(e => nm(e.to)).join(', '))}.` : ''}</li>`).join('')}</ol></details>`) : '';
  const shots = p.media.length ? sec('shots', 'Screenshots', `<div class="gallery">${p.media.map((m, i) => `<figure><button type="button" data-zoom="${i}" aria-label="View ${esc(m.title || m.alt || 'image ' + (i + 1))} full size">${img(m, p.name, '(max-width:720px) 92vw, 400px')}</button>${m.caption || m.title ? `<figcaption>${esc(m.caption || m.title)}</figcaption>` : ''}</figure>`).join('')}</div>`) : '';
  const about = sec('overview', 'Overview', txt(p.overview)) + sec('problem', 'Problem being solved', txt(p.problem)) + sec('objectives', 'Objectives', ls(p.objectives)) + sec('solution', 'Solution', txt(p.solution)) + sec('built', 'What was built', txt(p.built));
  const body = (p.layout === 'visual' ? shots + about + arch : about + arch + shots)
    + sec('stack', 'Technology stack', p.tech.length ? chips(p.tech) : '') + sec('how', 'How the system works', txt(p.how))
    + sec('archnote', 'Architecture notes', txt(p.archNotes))
    + sec('impl', 'Implementation details', ls(p.implementation)) + sec('test', 'Testing and validation', txt(p.testing)) + sec('dec', 'Challenges and technical decisions', txt(p.challenges) + txt(p.decisions))
    + sec('results', 'Project outcomes', ls(p.outcomes) + (p.metrics.length ? `<div class="metrics">${p.metrics.map(m => `<div><strong>${esc(m.value)}</strong><span>${esc(m.label)}</span></div>`).join('')}</div>` : ''))
    + sec('next', 'Lessons and future improvements', ls(p.lessons) + ls(p.future));
  return `<article class="wrap page case ac-${accent(p)}"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/projects">Projects</a> / <span aria-current="page">${esc(p.name)}</span></nav><div class="meta"><span class="cat">${esc(p.category)}</span></div><h1>${esc(p.name)}</h1><p class="lede">${esc(p.summary)}</p><div class="cta">${okUrl(p.demoUrl) ? `<a class="btn red" target="_blank" rel="noopener" href="${esc(p.demoUrl)}" data-out="Live demo">Live demo</a>` : ''}${okUrl(p.sourceUrl) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(p.sourceUrl)}" data-out="Source code">Source code</a>` : ''}<a class="btn" href="/#contact">Discuss a system like this</a></div>
${p.layout === 'visual' ? '' : `<div class="chero">${cover(p)}</div>`}<div class="cgrid"><nav class="toc" aria-label="Case study sections">${[...body.matchAll(/<section id="(cs-\w+)"><h2>(.*?)<\/h2>/g)].map(m => `<a href="#${m[1]}">${m[2]}</a>`).join('')}</nav><div class="cbody">${body}</div></div></article>`;
}
/* small, safe markdown for build notes */
function hl(code) {
  return esc(code).replace(/(\/\/[^\n]*|#[^\n&]*$)|(&quot;.*?&quot;|&#39;.*?&#39;)|\b(const|let|var|function|return|if|else|for|while|import|from|export|def|class|await|async|select|insert|update|where|create|table|SELECT|FROM|WHERE|INSERT|UPDATE|CREATE|TABLE)\b/gm,
    (m, c, s, k) => c ? `<span class="tc">${c}</span>` : s ? `<span class="ts">${s}</span>` : `<span class="tk">${k}</span>`);
}
const inline = s => esc(s)
  .replace(/!\[([^\]]*)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g, '<img src="$2" alt="$1" loading="lazy">')
  .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/|#)[^\s)]*)\)/g, '<a href="$2" rel="noopener">$1</a>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
export function markdown(src) {
  return String(src || '').replace(/\r/g, '').split(/(```[\s\S]*?```)/).map(part => {
    if (part.startsWith('```')) return `<pre><code>${hl(part.replace(/^```\w*\n?|```$/g, ''))}</code></pre>`;
    return part.split(/\n\n+/).map(b => {
      b = b.trim(); if (!b) return '';
      const h = b.match(/^(#{1,3})\s+(.*)$/); if (h) return `<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`;
      const ls = b.split('\n');
      if (ls.every(l => /^[-*]\s+/.test(l))) return `<ul>${ls.map(l => `<li>${inline(l.replace(/^[-*]\s+/, ''))}</li>`).join('')}</ul>`;
      if (ls.every(l => /^\d+\.\s+/.test(l))) return `<ol>${ls.map(l => `<li>${inline(l.replace(/^\d+\.\s+/, ''))}</li>`).join('')}</ol>`;
      return `<p>${ls.map(inline).join('<br>')}</p>`;
    }).join('');
  }).join('');
}
export function logPage(l) {
  return `<article class="wrap page narrow"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">${esc(l.title)}</span></nav><span class="muted sm">${esc(l.category)}, <time datetime="${esc(l.date)}">${esc(l.date)}</time>, by ${esc(l.author || 'SimplyBright')}</span><h1>${esc(l.title)}</h1><p class="lede">${esc(l.excerpt)}</p>${l.cover ? `<img class="lcover" src="${esc(l.cover)}" alt="">` : ''}<div class="prose">${markdown(l.content)}</div>${l.tags?.length ? chips(l.tags) : ''}</article>`;
}
