import { esc, icon, study, slugify, markdown } from './render.js';
import { ICONS } from './icons.js';
import { TYPES, Diagram, drawSVG, autoPos, ranks } from './diagram.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = $('#admin');
let D = null, sec = 'overview', draft = null, tab = 'Basics', dirty = false;
const S = () => D.S;
const clone = o => JSON.parse(JSON.stringify(o));
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3200); }

async function api(path, method = 'GET', body) {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && !path.startsWith('auth/')) { D = null; loginView(); }
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
}
const load = async () => { D = await api('admin/data'); };
async function save(fn, msg = 'Saved', after) {
  try { await fn(); await load(); dirty = false; toast(msg); if (after) after(); else view(); } catch (e) { toast(e.message); }
}
function ask(msg, ok, yes) {
  const m = $('#modal'); m.hidden = false;
  m.innerHTML = `<div class="box" role="alertdialog" aria-modal="true" aria-label="Confirm"><p>${esc(msg)}</p><div class="cta"><button class="btn red" id="m-ok">${esc(ok)}</button><button class="btn" id="m-no">Cancel</button></div></div>`;
  const close = () => { m.hidden = true; m.innerHTML = ''; };
  $('#m-ok').onclick = () => { close(); yes(); }; $('#m-no').onclick = close; $('#m-no').focus();
  m.onkeydown = e => { if (e.key === 'Escape') close(); };
}
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

/* ---------- form helpers: fields bind to an object by dotted path ---------- */
const get = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
const put = (o, p, v) => { const k = p.split('.'), last = k.pop(); k.reduce((a, x) => a[x] ??= {}, o)[last] = v; };
let fid = 0;
const F = (o, p, label, extra = '') => `<label>${label}<input id="f${++fid}" data-f="${p}" value="${esc(get(o, p))}" ${extra}></label>`;
const A = (o, p, label, rows = 3, hint = '') => `<label>${label}${hint ? ` <span class="muted sm">${hint}</span>` : ''}<textarea id="f${++fid}" data-f="${p}" rows="${rows}">${esc(get(o, p))}</textarea></label>`;
const Sel = (o, p, label, opts) => `<label>${label}<select id="f${++fid}" data-f="${p}">${opts.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}"${String(get(o, p) ?? '') === String(v) ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select></label>`;
const C = (o, p, label) => `<label class="check"><input type="checkbox" id="f${++fid}" data-f="${p}"${get(o, p) ? ' checked' : ''}> ${label}</label>`;
function bind(box, o) {
  $$('[data-f]', box).forEach(i => i.oninput = i.onchange = () => { put(o, i.dataset.f, i.type === 'checkbox' ? i.checked : i.type === 'number' ? +i.value : i.value); dirty = true; });
}
const move = (a, i, d) => { const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; dirty = true; };
const arrows = (k, i) => `<button class="btn sm" type="button" data-up="${k}:${i}" aria-label="Move up">↑</button><button class="btn sm" type="button" data-down="${k}:${i}" aria-label="Move down">↓</button><button class="btn sm danger" type="button" data-del="${k}:${i}" aria-label="Remove">✕</button>`;

/* ---------- uploads: images are resized in the browser first ---------- */
function resize(file, max, q = .84) {
  return new Promise((ok, no) => {
    if (!/^image\/(jpeg|png|webp|avif|gif|svg\+xml)$/.test(file.type)) return no(new Error('Choose an image file.'));
    if (file.size > 15e6) return no(new Error('Choose an image under 15 MB.'));
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const w0 = im.naturalWidth || 512, h0 = im.naturalHeight || 512, k = Math.min(1, max / Math.max(w0, h0)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      let d = c.toDataURL('image/webp', q); if (!d.startsWith('data:image/webp')) d = c.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', q);
      ok({ data: d.split(',')[1], width: c.width, height: c.height }); };
    im.onerror = () => no(new Error('That image could not be read.')); im.src = u;
  });
}
async function upload(file, folder, { max = 1600, small = false } = {}) {
  const big = await resize(file, max), sm = small && Math.max(big.width, big.height) > 640 ? await resize(file, 640) : null;
  const r = await api('admin/upload', 'POST', { folder, data: big.data, small: sm?.data });
  return { url: r.url, small: r.small, width: big.width, height: big.height };
}
const pick = (o, p, label, hint, folder, max) => `<div class="group"><span>${label} <span class="muted sm">${hint}</span></span>${get(o, p) ? `<img class="thumb" src="${esc(get(o, p))}" alt="${esc(label)} preview">` : ''}<div class="acts"><label class="btn sm up">Upload<input type="file" accept="image/*" hidden data-pick="${p}" data-folder="${folder}" data-max="${max}"></label>${get(o, p) ? `<button class="btn sm danger" type="button" data-clear="${p}">Remove</button>` : ''}</div></div>`;
function bindPick(box, o, redraw) {
  $$('[data-pick]', box).forEach(i => i.onchange = async () => { if (!i.files[0]) return; try { toast('Uploading…'); const r = await upload(i.files[0], i.dataset.folder, { max: +i.dataset.max }); put(o, i.dataset.pick, r.url); dirty = true; redraw(); toast('Uploaded. Remember to save.'); } catch (e) { toast(e.message); } });
  $$('[data-clear]', box).forEach(b => b.onclick = () => { put(o, b.dataset.clear, ''); dirty = true; redraw(); });
}

/* ---------- login ---------- */
function loginView(mode = location.pathname.endsWith('/reset') ? 'reset' : 'login', msg = '') {
  const params = new URLSearchParams(location.search), token = params.get('token');
  if (mode === 'reset' && !token) { msg = params.get('error') ? 'That link is invalid or expired. Ask for a new one.' : ''; mode = 'forgot'; }
  const t = { login: ['Sign in', 'Sign in'], forgot: ['Set or reset password', 'Email me a link'], reset: ['Choose a new password', 'Save password'] }[mode];
  root.innerHTML = `<main class="login"><form class="box" novalidate><a class="word" href="/">Simply<b>Bright</b></a><h1>${t[0]}</h1>
  ${mode === 'reset' ? '' : '<label>Email<input name="email" type="email" autocomplete="username" required></label>'}
  ${mode === 'forgot' ? '' : `<label>${mode === 'reset' ? 'New password (10 characters or more)' : 'Password'}<input name="password" type="password" autocomplete="${mode === 'reset' ? 'new-password' : 'current-password'}" required></label>`}
  ${mode === 'reset' ? '<label>Type it again<input name="again" type="password" autocomplete="new-password" required></label>' : ''}
  <button class="btn red" type="submit">${t[1]}</button><p class="fstat err" role="alert">${esc(msg)}</p>
  <button class="linkbtn" type="button" data-mode>${mode === 'login' ? 'First time or forgot password? Set it here' : 'Back to sign in'}</button></form></main>`;
  const f = $('form', root), st = $('.fstat', f);
  $('[data-mode]', f).onclick = () => { history.replaceState(null, '', '/admin'); loginView(mode === 'login' ? 'forgot' : 'login'); };
  f.onsubmit = async e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(f)), b = $('button[type=submit]', f); st.className = 'fstat err'; st.textContent = '';
    if (mode === 'reset' && v.password !== v.again) return st.textContent = 'The two passwords do not match.';
    b.disabled = true;
    try {
      if (mode === 'login') { await api('auth/login', 'POST', v); try { localStorage.setItem('sb_owner', '1'); } catch {} await start(); return; }
      if (mode === 'forgot') { await api('auth/forgot', 'POST', v); st.className = 'fstat ok'; st.textContent = 'If that is the admin email, a link is on its way. Check spam too. It expires in 1 hour.'; }
      if (mode === 'reset') { await api('auth/reset', 'POST', { token, password: v.password }); history.replaceState(null, '', '/admin'); loginView('login'); toast('Password saved. Sign in now.'); return; }
    } catch (err) { st.textContent = err.message; }
    b.disabled = false;
  };
}

/* ---------- shell ---------- */
const SECTIONS = [['overview', 'Overview'], ['analytics', 'Visitors'], ['home', 'Homepage'], ['projects', 'Projects'], ['categories', 'Project Categories'], ['testimonials', 'Testimonials'], ['tech', 'Tech Stack'], ['logs', 'Build Logs'], ['enquiries', 'Enquiries'], ['settings', 'Website Settings'], ['seo', 'SEO Settings'], ['account', 'Account']];
function go(k) {
  const next = () => { dirty = false; sec = k; draft = null; location.hash = k; view(); scrollTo(0, 0); };
  dirty ? ask('Leave without saving your changes?', 'Leave', next) : next();
}
function view() {
  const news = D.enquiries.filter(e => e.status === 'new' && !e.read).length;
  root.innerHTML = `<div class="adm"><aside><a class="word" href="/" target="_blank">Simply<b>Bright</b></a><nav aria-label="Admin">${SECTIONS.map(([k, t]) => `<button data-sec="${k}" class="${k === sec ? 'on' : ''}"${k === sec ? ' aria-current="page"' : ''}>${t}${k === 'enquiries' && news ? ` <span class="n">${news}</span>` : ''}</button>`).join('')}</nav><div class="afoot"><a href="/" target="_blank">View website</a><button id="out">Sign out</button></div></aside><main class="apage" id="ap"></main></div>`;
  $$('[data-sec]').forEach(b => b.onclick = () => go(b.dataset.sec));
  $('.adm aside nav .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  $('#out').onclick = async () => { await api('auth/logout', 'POST', {}).catch(() => {}); try { localStorage.removeItem('sb_owner'); } catch {} D = null; dirty = false; loginView('login'); };
  (PAGES[sec] || PAGES.overview)($('#ap'));
}
const head = (t, btn = '') => `<div class="ahead"><h1>${t}</h1>${btn}</div>`;
const rows = (items, empty) => items.length ? `<ul class="rows">${items.join('')}</ul>` : `<p class="empty">${empty}</p>`;
const when = d => new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const PAGES = {};
PAGES.overview = el => {
  const s = S(), samples = [...s.projects, ...s.testimonials, ...s.logs].filter(x => x.sample).length;
  el.innerHTML = head('Overview') + `<div class="stats">${[['Published projects', s.projects.filter(p => p.status === 'published').length], ['Drafts', s.projects.filter(p => p.status === 'draft').length], ['New enquiries', D.enquiries.filter(e => e.status === 'new').length], ['Build notes', s.logs.length]].map(x => `<div><strong>${x[1]}</strong><span>${x[0]}</span></div>`).join('')}</div>
  ${samples ? `<p class="note">${samples} items are still starter content (invented names, quotes and figures). Visitors will read them as real, so replace them before you share the site. Each one has a "starter content" tick you can clear.</p>` : ''}
  ${D.storage ? '' : '<p class="note">Image uploads are off until the storage variables are added in Netlify.</p>'}
  <h2>Recent activity</h2>${rows(D.activity.map(a => `<li><span>${esc(a.action)}</span><span class="muted sm">${when(a.created_at)}</span></li>`), 'Nothing yet.')}
  <h2>Housekeeping</h2><button class="btn sm" id="clean">Delete unused uploads</button>`;
  $('#clean').onclick = () => api('admin/cleanup', 'POST', {}).then(r => toast(`Removed ${r.removed} unused files`), e => toast(e.message));
};
let days = 7;
PAGES.analytics = async el => {
  el.innerHTML = head('Visitors') + '<p class="muted">Loading</p>';
  let a; try { a = (await api('admin/analytics?days=' + days)).stats; } catch (e) { el.innerHTML = head('Visitors') + `<p class="note">${esc(e.message)}</p>`; return; }
  if (sec !== 'analytics') return;
  const max = Math.max(1, ...a.daily.map(d => d.views)), list = (t, l) => `<div class="panel"><b>${t}</b>${l.length ? `<ul class="kv">${l.map(x => `<li><span>${esc(x.k)}</span><b>${x.n}</b></li>`).join('')}</ul>` : '<p class="muted sm">No data yet.</p>'}</div>`;
  el.innerHTML = head('Visitors', `<div class="filters">${[[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']].map(([n, t]) => `<button data-d="${n}" class="${n === days ? 'on' : ''}">${t}</button>`).join('')}</div>`) +
    `<div class="stats">${[['Visitors', a.visitors], ['Page views', a.views], ['On the site now', a.live], ['Left after one page', a.visitors ? Math.round(100 * a.single / Math.max(1, a.visitors)) + '%' : '0%']].map(x => `<div><strong>${x[1]}</strong><span>${x[0]}</span></div>`).join('')}</div>
    <h2>Page views per day</h2><div class="barchart" role="img" aria-label="Daily page views: ${a.daily.map(d => d.day + ' ' + d.views).join(', ')}">${a.daily.map(d => `<div title="${d.day}: ${d.views} views, ${d.visitors} visitors"><i style="height:${d.views / max * 100}%"></i></div>`).join('')}</div><p class="muted sm">${a.daily[0]?.day} to ${a.daily.at(-1)?.day}, peak ${max === 1 && !a.views ? 0 : max}</p>
    <div class="cols">${list('Where they came in', a.entry)}${list('Where they left', a.exit)}${list('Most viewed pages', a.pages)}${list('Clicks out (calls, links)', a.clicks)}${list('Came from', a.refs)}${list('Devices', a.devices)}${list('Countries', a.countries)}</div>
    <p class="muted sm">No cookies are used. A returning person counts again each new day. Your own visits are not counted on devices where you signed in.</p>`;
  $$('[data-d]', el).forEach(b => b.onclick = () => { days = +b.dataset.d; PAGES.analytics(el); });
};

/* ---------- homepage ---------- */
let hp = null;
const SEC_NAMES = { about: 'About', expertise: 'Expertise', projects: 'Projects', stack: 'Tech stack', process: 'How it works', logs: 'Build logs', testimonials: 'Testimonials', contact: 'Contact' };
const iconOpts = v => [['', 'No icon'], ...Object.entries(ICONS).map(([k, i]) => [k, i[0]]), ...(v && v.startsWith('/') ? [[v, 'Uploaded icon']] : [])];
function iconRow(path, item) { return `<span class="ipv">${icon(item.icon)}</span><input data-f="${path}.text" value="${esc(item.text)}" aria-label="Text"><select data-f="${path}.icon" aria-label="Icon" data-redraw>${iconOpts(item.icon).map(([v, t]) => `<option value="${esc(v)}"${item.icon === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select><label class="btn sm up" title="64 by 64 pixels">Icon<input type="file" accept="image/*" hidden data-pick="${path}.icon" data-folder="icons" data-max="96"></label>`; }
const open = new Set(['order']);
PAGES.home = el => {
  if (!hp || !dirty) hp = clone(S().page);
  const p = hp;
  if (!p.order.includes('about')) p.order.unshift('about');
  const box = (k, t, inner, saveKeys) => `<details class="panel" data-box="${k}"${open.has(k) ? ' open' : ''}><summary>${t}</summary>${inner}${saveKeys ? `<button class="btn red sm" type="button" data-save="${saveKeys}">Save ${t.toLowerCase()}</button>` : ''}</details>`;
  el.innerHTML = head('Homepage') + box('order', 'Sections and order', `<p class="muted sm">The first one sits right under the top banner. Move About up to feature it.</p><ul class="rows">${p.order.map((k, i) => { const on = k === 'about' ? p.about.home && !p.hidden.about : !p.hidden[k]; return `<li><span>${i + 1}. ${SEC_NAMES[k] || k}</span><label class="check"><input type="checkbox" data-show="${k}"${on ? ' checked' : ''}> Show</label><div class="acts"><button class="btn sm" data-ord="${i}:-1" aria-label="Move ${SEC_NAMES[k]} up">↑</button><button class="btn sm" data-ord="${i}:1" aria-label="Move ${SEC_NAMES[k]} down">↓</button></div></li>`; }).join('')}</ul>`, 'order,hidden,about')
  + box('hero', 'Top banner', F(p, 'hero.title', 'Headline') + A(p, 'hero.text', 'Short text') + F(p, 'hero.primary', 'First button') + F(p, 'hero.secondary', 'Second button') + `<span>Focus areas</span>${p.hero.focus.map((x, i) => `<div class="irow">${iconRow('hero.focus.' + i, x)}${arrows('focus', i)}</div>`).join('')}<button class="btn sm" type="button" data-add="focus">Add focus area</button>`, 'hero')
  + box('about', 'About', F(p, 'about.name', 'Name') + F(p, 'about.role', 'Role') + F(p, 'about.caption', 'Caption under photo (e.g. Your go-to GTM engineer.)') + A(p, 'about.text', 'Your story', 6, 'blank line starts a new paragraph') + pick(p, 'about.photo', 'Photo', 'portrait, about 800 by 1000', 'about', 1000) + C(p, 'about.home', 'Show About on the homepage') , 'about')
  + box('expertise', 'Expertise', p.expertise.map((g, i) => `<div class="group">${F(p, `expertise.${i}.title`, 'Group title')}${F(p, `expertise.${i}.text`, 'Group description')}<p class="muted sm">The first 4 show. The rest open with the arrow.</p>${g.items.map((x, k) => `<div class="irow">${iconRow(`expertise.${i}.items.${k}`, x)}${arrows('item-' + i, k)}</div>`).join('')}<div class="acts"><button class="btn sm" type="button" data-add="item-${i}">Add skill</button><button class="btn sm danger" type="button" data-del="group:${i}">Delete group</button></div></div>`).join('') + '<button class="btn sm" type="button" data-add="group">Add group</button>', 'expertise')
  + box('process', 'How it works', F(p, 'heads.process.0', 'Section heading (e.g. How I work)') + p.process.map((x, i) => `<div class="group">${F(p, `process.${i}.title`, `Step ${i + 1}`)}${A(p, `process.${i}.text`, 'Description', 2)}<div class="acts">${arrows('step', i)}</div></div>`).join('') + '<button class="btn sm" type="button" data-add="step">Add step</button>', 'process,heads')
  + box('heads', 'Section titles', Object.keys(SEC_NAMES).filter(k => p.heads[k]).map(k => `<div class="group">${F(p, `heads.${k}.0`, SEC_NAMES[k] + ' title')}${F(p, `heads.${k}.1`, 'Line under it')}</div>`).join(''), 'heads')
  + box('words', 'Menu and button words', Object.keys(p.nav).map(k => F(p, 'nav.' + k, 'Menu: ' + k)).join('') + Object.keys(p.labels).map(k => F(p, 'labels.' + k, 'Button or field: ' + k)).join(''), 'nav,labels');
  const redraw = () => { const y = scrollY; PAGES.home(el); scrollTo(0, y); };
  bind(el, p); bindPick(el, p, redraw);
  $$('[data-redraw]', el).forEach(s => s.addEventListener('change', redraw));
  $$('details', el).forEach(d => d.ontoggle = () => d.open ? open.add(d.dataset.box) : open.delete(d.dataset.box));
  $$('[data-show]', el).forEach(c => c.onchange = () => { const k = c.dataset.show; if (k === 'about') { p.about.home = c.checked; delete p.hidden.about; } else if (c.checked) delete p.hidden[k]; else p.hidden[k] = true; dirty = true; });
  $$('[data-ord]', el).forEach(b => b.onclick = () => { const [i, d] = b.dataset.ord.split(':').map(Number); move(p.order, i, d); redraw(); });
  const listOf = k => k === 'focus' ? p.hero.focus : k === 'step' ? p.process : k === 'group' ? p.expertise : p.expertise[+k.split('-')[1]].items;
  $$('[data-add]', el).forEach(b => b.onclick = () => { const k = b.dataset.add; listOf(k).push(k === 'group' ? { title: 'New group', text: '', items: [] } : k === 'step' ? { title: 'New step', text: '' } : { text: '', icon: '' }); dirty = true; redraw(); });
  for (const [attr, d] of [['up', -1], ['down', 1]]) $$(`[data-${attr}]`, el).forEach(b => b.onclick = () => { const [k, i] = b.dataset[attr].split(':'); move(listOf(k), +i, d); redraw(); });
  $$('[data-del]', el).forEach(b => b.onclick = () => { const [k, i] = b.dataset.del.split(':'); ask('Remove this?', 'Remove', () => { listOf(k).splice(+i, 1); dirty = true; redraw(); }); });
  $$('[data-save]', el).forEach(b => b.onclick = () => save(async () => { for (const k of b.dataset.save.split(',')) await api('admin/page/' + k, 'PUT', { value: p[k] }); }, 'Saved. The website updates within a minute.', () => { hp = null; view(); }));
};

/* ---------- projects ---------- */
const blank = () => ({ name: '', slug: '', category: S().categories[0] || '', summary: '', tech: [], status: 'draft', featured: false, sample: false, media: [], nodes: [], edges: [], metrics: [], preview: 'auto', layout: 'system', flow: 'custom', accent: '', demoUrl: '', sourceUrl: '', socialImage: '', position: S().projects.length, ...Object.fromEntries(['overview', 'problem', 'objectives', 'solution', 'built', 'how', 'archNotes', 'implementation', 'testing', 'challenges', 'decisions', 'outcomes', 'lessons', 'future', 'seoTitle', 'seoDesc'].map(k => [k, ''])) });
const badge = s => `<span class="badge ${s === 'published' ? 'ok' : ''}">${s}</span>`;
PAGES.projects = el => {
  if (draft) return editor(el);
  const list = S().projects;
  el.innerHTML = head('Projects', '<button class="btn red sm" id="new">New project</button>') + rows(list.map((p, i) => `<li><div>${esc(p.name)}<small>${esc(p.category || 'No category')} ${badge(p.status)} ${p.featured ? '<span class="badge">featured</span>' : ''} ${p.sample ? '<span class="badge">starter content</span>' : ''}</small></div><div class="acts"><button class="btn sm" data-ed="${p.id}">Edit</button><button class="btn sm" data-pv="${p.id}">Preview</button><button class="btn sm" data-pub="${p.id}">${p.status === 'published' ? 'Unpublish' : 'Publish'}</button><button class="btn sm" data-o="${i}:-1" aria-label="Move ${esc(p.name)} up">↑</button><button class="btn sm" data-o="${i}:1" aria-label="Move ${esc(p.name)} down">↓</button><button class="btn sm danger" data-rm="${p.id}">Delete</button></div></li>`), 'No projects yet.');
  const find = id => list.find(p => p.id === id);
  $('#new').onclick = () => { draft = blank(); tab = 'Basics'; view(); };
  $$('[data-ed]', el).forEach(b => b.onclick = () => { draft = clone(find(b.dataset.ed)); tab = 'Basics'; view(); scrollTo(0, 0); });
  $$('[data-pv]', el).forEach(b => b.onclick = () => showPreview(find(b.dataset.pv)));
  $$('[data-pub]', el).forEach(b => b.onclick = () => { const p = find(b.dataset.pub); save(() => api('admin/projects/' + p.id, 'PUT', { ...p, status: p.status === 'published' ? 'draft' : 'published' }), p.status === 'published' ? 'Unpublished' : 'Published'); });
  $$('[data-rm]', el).forEach(b => b.onclick = () => ask(`Delete "${find(b.dataset.rm).name}" and its images? This cannot be undone.`, 'Delete', () => save(() => api('admin/projects/' + b.dataset.rm, 'DELETE'), 'Deleted')));
  $$('[data-o]', el).forEach(b => b.onclick = () => { const [i, d] = b.dataset.o.split(':').map(Number), ids = list.map(p => p.id); move(ids, i, d); save(() => api('admin/projects/order', 'PUT', { ids }), 'Order saved'); });
};
function showPreview(p) {
  const d = document.createElement('dialog'); d.className = 'preview'; d.setAttribute('aria-label', 'Project preview');
  d.innerHTML = `<div class="bar"><span>Preview of ${esc(p.name || 'new project')} (${p.status})</span><button class="btn sm" autofocus>Close</button></div>${study(S(), { ...p, media: p.media || [] })}`;
  document.body.append(d); d.showModal();
  if (p.nodes.length) Diagram($('#csdg', d), p.nodes, p.edges, { inspect: true, flow: p.flow });
  d.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); });
  $('.bar button', d).onclick = () => d.close(); d.onclose = () => d.remove();
}
const TABS = ['Basics', 'Story', 'Build', 'Results', 'Images', 'Architecture', 'SEO'];
function editor(el) {
  const p = draft;
  el.innerHTML = head(p.id ? esc(p.name) : 'New project', '<button class="btn sm" id="back">All projects</button>') + `<div class="tabs" role="tablist">${TABS.map(t => `<button class="btn sm ${t === tab ? 'red' : ''}" role="tab" aria-selected="${t === tab}" data-t="${t}">${t}</button>`).join('')}</div><div class="panel" id="tb"></div><div class="savebar"><button class="btn red" id="sv">Save</button><button class="btn" id="pv">Preview</button><span class="muted sm">Status: ${p.status}</span></div>`;
  const tb = $('#tb');
  if (tab === 'Basics') tb.innerHTML = F(p, 'name', 'Title') + F(p, 'slug', 'URL name (leave empty to use the title)') + Sel(p, 'category', 'Category', [['', 'No category'], ...S().categories]) + A(p, 'summary', 'Short description') + `<label>Technologies <span class="muted sm">separate with commas</span><input id="tech" value="${esc(p.tech.join(', '))}"></label>` + Sel(p, 'status', 'Status', [['draft', 'Draft (hidden)'], ['published', 'Published'], ['archived', 'Archived (hidden)']]) + C(p, 'featured', 'Feature on the homepage (first 4 featured show)') + C(p, 'sample', 'This is starter content') + Sel(p, 'preview', 'Card picture when there are no images', [['auto', 'Flow of its components'], ['table', 'Account table'], ['kanban', 'Pipeline board'], ['report', 'Research report'], ['dashboard', 'Dashboard']]) + Sel(p, 'accent', 'Accent colour', [['', 'By category'], 'red', 'blue', 'green', 'amber']) + Sel(p, 'layout', 'Page layout', [['system', 'Architecture first'], ['visual', 'Images first']]);
  if (tab === 'Story') tb.innerHTML = A(p, 'overview', 'Overview', 5) + A(p, 'problem', 'Problem', 4) + A(p, 'objectives', 'Objectives', 5, 'one per line') + A(p, 'solution', 'Solution', 4) + A(p, 'built', 'What was built', 4);
  if (tab === 'Build') tb.innerHTML = A(p, 'how', 'Workflow explanation', 5) + A(p, 'archNotes', 'Architecture explanation', 4) + A(p, 'implementation', 'Implementation details', 5, 'one per line') + A(p, 'testing', 'Testing and validation', 3) + A(p, 'challenges', 'Challenges', 4) + A(p, 'decisions', 'Technical decisions', 4);
  if (tab === 'Results') tb.innerHTML = `<p class="muted sm">Only publish figures you can back up.</p>` + A(p, 'outcomes', 'Outcomes', 4, 'one per line') + `<span>Metrics</span>${p.metrics.map((m, i) => `<div class="irow"><input data-f="metrics.${i}.value" value="${esc(m.value)}" aria-label="Value" placeholder="Value"><input data-f="metrics.${i}.label" value="${esc(m.label)}" aria-label="Label" placeholder="Label">${arrows('metric', i)}</div>`).join('')}<button class="btn sm" type="button" data-addm>Add metric</button>` + A(p, 'lessons', 'Lessons learned', 4, 'one per line') + A(p, 'future', 'Future improvements', 4, 'one per line') + F(p, 'demoUrl', 'Live demo link', 'type="url" placeholder="https://"') + F(p, 'sourceUrl', 'GitHub link', 'type="url" placeholder="https://"');
  if (tab === 'Images') mediaTab(tb, el);
  if (tab === 'Architecture') flowEditor(tb);
  if (tab === 'SEO') tb.innerHTML = F(p, 'seoTitle', 'Page title for Google (under 60 characters)') + A(p, 'seoDesc', 'Description for Google (under 160 characters)') + pick(p, 'socialImage', 'Social sharing image', '1200 by 630', 'projects/' + (slugify(p.slug || p.name)) + '/social', 1200);
  const redraw = () => { const y = scrollY; editor(el); scrollTo(0, y); };
  if (tab !== 'Images' && tab !== 'Architecture') { bind(tb, p); bindPick(tb, p, redraw); }
  const tech = $('#tech'); if (tech) tech.oninput = () => { p.tech = tech.value.split(',').map(x => x.trim()).filter(Boolean); dirty = true; };
  const am = $('[data-addm]', tb); if (am) am.onclick = () => { p.metrics.push({ value: '', label: '' }); dirty = true; redraw(); };
  if (tab === 'Results') { for (const [a, d] of [['up', -1], ['down', 1]]) $$(`[data-${a}]`, tb).forEach(b => b.onclick = () => { move(p.metrics, +b.dataset[a].split(':')[1], d); redraw(); }); $$('[data-del]', tb).forEach(b => b.onclick = () => { p.metrics.splice(+b.dataset.del.split(':')[1], 1); dirty = true; redraw(); }); }
  $$('[data-t]', el).forEach(b => b.onclick = () => { tab = b.dataset.t; editor(el); });
  $('#back').onclick = () => { const done = () => { dirty = false; draft = null; view(); }; dirty ? ask('Leave without saving your changes?', 'Leave', done) : done(); };
  $('#pv').onclick = () => showPreview(p);
  $('#sv').onclick = async () => {
    try { const r = await api('admin/projects' + (p.id ? '/' + p.id : ''), p.id ? 'PUT' : 'POST', p); await load(); dirty = false; draft = clone(S().projects.find(x => x.id === r.id)); toast('Saved'); view(); } catch (e) { toast(e.message); }
  };
}
const KINDS = [['screenshot', 'Screenshot'], ['architecture', 'Architecture diagram'], ['workflow', 'Workflow'], ['dashboard', 'Dashboard'], ['interface', 'App interface'], ['auth', 'Authentication'], ['database', 'Database'], ['evidence', 'Implementation evidence'], ['additional', 'Other']];
let upKind = 'screenshot';
function mediaTab(tb, el) {
  const p = draft, folder = () => `projects/${slugify(p.slug || p.name || 'draft')}/`;
  if (!p.media.some(m => m.cover) && p.media[0]) p.media[0].cover = true;
  tb.innerHTML = `${D.storage ? '' : '<p class="note">Uploads are off until storage is set up in Netlify.</p>'}<p class="muted sm">Add as many as you like. 1600 by 1000 works well. They are resized for you. Save the project after changes.</p>
  <label>Type for new images<select id="upk">${KINDS.map(([v, t]) => `<option value="${v}"${v === upKind ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
  <label class="btn up">Choose images<input type="file" accept="image/*" multiple hidden id="files"></label><p class="muted sm" id="prog" role="status"></p>
  <div class="mediagrid">${p.media.map((m, i) => `<div class="item"><img src="${esc(m.small || m.url)}" alt="${esc(m.alt || 'Upload ' + (i + 1))}" loading="lazy"><div class="acts"><button class="btn sm ${m.cover ? 'red' : ''}" type="button" data-cover="${i}">${m.cover ? 'Cover' : 'Make cover'}</button>${arrows('media', i)}<label class="btn sm up">Replace<input type="file" accept="image/*" hidden data-rep="${i}"></label></div>${F(p, `media.${i}.title`, 'Title')}${F(p, `media.${i}.alt`, 'Alt text (describe the picture)')}${F(p, `media.${i}.caption`, 'Caption')}${Sel(p, `media.${i}.kind`, 'Type', KINDS)}${A(p, `media.${i}.description`, 'Notes (optional)', 2)}</div>`).join('')}</div>`;
  bind(tb, p);
  const redraw = () => { const y = scrollY; mediaTab(tb, el); scrollTo(0, y); };
  $('#upk').onchange = e => upKind = e.target.value;
  $('#files').onchange = async e => {
    const files = [...e.target.files]; let n = 0;
    for (const f of files) { $('#prog').textContent = `Uploading ${++n} of ${files.length}`; try { const r = await upload(f, folder() + upKind, { small: true }); p.media.push({ ...r, kind: upKind, title: '', alt: f.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' '), caption: '', description: '', cover: !p.media.length }); dirty = true; } catch (err) { toast(err.message); } }
    redraw();
  };
  $$('[data-rep]', tb).forEach(i => i.onchange = async () => { try { toast('Uploading…'); const m = p.media[+i.dataset.rep]; Object.assign(m, await upload(i.files[0], folder() + m.kind, { small: true })); dirty = true; redraw(); } catch (e) { toast(e.message); } });
  $$('[data-cover]', tb).forEach(b => b.onclick = () => { p.media.forEach((m, i) => m.cover = i === +b.dataset.cover); dirty = true; redraw(); });
  for (const [a, d] of [['up', -1], ['down', 1]]) $$(`[data-${a}]`, tb).forEach(b => b.onclick = () => { move(p.media, +b.dataset[a].split(':')[1], d); redraw(); });
  $$('[data-del]', tb).forEach(b => b.onclick = () => ask('Remove this image?', 'Remove', () => { p.media.splice(+b.dataset.del.split(':')[1], 1); dirty = true; redraw(); }));
}

/* ---------- architecture editor ---------- */
const NW = 136, NH = 58;
let mode = 'move', sel = null;
const TEMPLATES = {
  line: ['Straight pipeline', [['Source', 'source'], ['Process', 'process'], ['Database', 'store'], ['Result', 'output']], [[0, 1], [1, 2], [2, 3]]],
  merge: ['Many sources into one', [['Web forms', 'source'], ['Ads', 'source'], ['Inbox', 'source'], ['Intake', 'process'], ['CRM', 'app']], [[0, 3], [1, 3], [2, 3], [3, 4]]],
  hub: ['Hub and spoke', [['Agent', 'agent'], ['CRM', 'app'], ['Database', 'store'], ['Email', 'app'], ['Dashboard', 'output']], [[0, 1], [0, 2], [0, 3], [2, 4]]],
  loop: ['Loop with review', [['Planner', 'agent'], ['Writer', 'agent'], ['Human review', 'app'], ['Publish', 'output']], [[0, 1], [1, 2], [2, 3], [2, 1, true]]]
};
function arrange(p, how) {
  const r = ranks(p.nodes, p.edges), cols = [];
  p.nodes.forEach(n => (cols[r[n.id]] ||= []).push(n));
  const C2 = cols.filter(Boolean), m = Math.max(1, ...C2.map(c => c.length));
  if (how === 'circle') { const R = Math.max(130, p.nodes.length * 34); p.nodes.forEach((n, i) => { const a = i / p.nodes.length * Math.PI * 2 - Math.PI / 2; n.x = Math.round(20 + R * 1.3 + Math.cos(a) * R * 1.3); n.y = Math.round(20 + R + Math.sin(a) * R); }); }
  else C2.forEach((c, i) => c.forEach((n, j) => { if (how === 'across') { n.x = 20 + i * (NW + 56); n.y = 20 + Math.round((m - c.length) * 41 + j * 82); } else { n.x = 20 + Math.round((m - c.length) * 76 + j * 152); n.y = 20 + i * (NH + 46); } }));
  p.flow = 'custom'; dirty = true;
}
function flowEditor(box) {
  const p = draft;
  if (p.nodes.length && p.nodes.some(n => n.x === undefined)) { const was = dirty; autoPos(p.nodes, p.edges); dirty = was; }
  const name = id => p.nodes.find(n => n.id === id)?.label || 'Unnamed', node = p.nodes.find(n => n.id === sel);
  box.innerHTML = `<div class="two">${Sel(p, 'flow', 'On the website', [['custom', 'Exactly as I placed it'], ['auto', 'Automatic'], ['down', 'Top to bottom'], ['across', 'Left to right']])}<label>Start again from a template<select id="tpl"><option value="">Keep this one</option><option value="empty">Empty canvas</option>${Object.entries(TEMPLATES).map(([k, t]) => `<option value="${k}">${t[0]}</option>`).join('')}</select></label></div>
  <div class="tbar"><button type="button" class="btn sm ${mode === 'move' ? 'red' : ''}" data-m="move" aria-pressed="${mode === 'move'}">Move</button><button type="button" class="btn sm ${mode === 'connect' ? 'red' : ''}" data-m="connect" aria-pressed="${mode === 'connect'}">Connect</button><button type="button" class="btn sm" id="addn">Add box</button><button type="button" class="btn sm" data-ar="across">Horizontal</button><button type="button" class="btn sm" data-ar="down">Vertical</button><button type="button" class="btn sm" data-ar="circle">Circle</button></div>
  <p class="muted sm">${mode === 'move' ? 'Drag a box anywhere. Tap it to edit. Arrow keys also move it.' : sel ? `Now tap the box that "${esc(name(sel))}" sends to.` : 'Tap the box the arrow starts from.'}</p>
  <div class="canvas"><svg id="cv" aria-label="Architecture canvas"></svg></div>
  ${node ? `<div class="edit"><h3>Selected box</h3><div class="two"><label>Name<input id="n-label" value="${esc(node.label)}" maxlength="60"></label><label>Type<select id="n-type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${k === node.type ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label></div><label>What it does<textarea id="n-desc" rows="2">${esc(node.desc)}</textarea></label><div class="acts">${arrows('node', p.nodes.indexOf(node))}</div></div>` : ''}
  <h3>Connections</h3><ul class="rows">${p.edges.map((e, i) => `<li><span>${esc(name(e.from))} to ${esc(name(e.to))}</span><input data-el="${i}" value="${esc(e.label)}" placeholder="Line label" aria-label="Line label"><select data-ed2="${i}" aria-label="Direction">${[['forward', 'One way'], ['both', 'Both ways'], ['none', 'No arrow']].map(([v, t]) => `<option value="${v}"${(e.direction || 'forward') === v ? ' selected' : ''}>${t}</option>`).join('')}</select><label class="check"><input type="checkbox" data-eb="${i}"${e.back ? ' checked' : ''}> Dashed loop</label><div class="acts"><button type="button" class="btn sm" data-flip="${i}">Flip</button><button type="button" class="btn sm danger" data-de="${i}">Delete</button></div></li>`).join('') || '<li class="muted">No connections yet. Choose Connect.</li>'}</ul>
  <h3>How visitors see it</h3><div id="live"></div>`;
  const cv = $('#cv'), W = Math.max(640, ...p.nodes.map(n => n.x + NW + 140)), H = Math.max(420, ...p.nodes.map(n => n.y + NH + 140));
  cv.setAttribute('viewBox', `0 0 ${W} ${H}`); cv.setAttribute('width', W); cv.setAttribute('height', H);
  const draw = () => {
    if (!p.nodes.length) { cv.innerHTML = '<text class="nlab" x="20" y="30">Empty. Choose Add box.</text>'; return; }
    const d = new DOMParser().parseFromString(drawSVG(p.nodes, p.edges, false, sel, true).svg, 'text/html').querySelector('svg');
    $$('.pulse', d).forEach(x => x.remove()); cv.innerHTML = d.innerHTML;
  };
  const live = () => { const el = $('#live'); if (!el) return; el.innerHTML = ''; p.nodes.length ? Diagram(el, p.nodes, p.edges, { inspect: true, flow: p.flow }) : el.innerHTML = '<p class="empty">Add a box to start.</p>'; };
  const again = () => { const y = scrollY, sx = $('.canvas', box).scrollLeft, sy = $('.canvas', box).scrollTop; flowEditor(box); $('.canvas', box).scrollTo(sx, sy); scrollTo(0, y); };
  draw(); live();
  const tap = id => {
    if (mode === 'connect' && sel && sel !== id) { if (p.edges.some(e => e.from === sel && e.to === id)) toast('Those are already connected'); else { p.edges.push({ from: sel, to: id, label: '', direction: 'forward', back: false }); dirty = true; } sel = null; }
    else sel = id;
    again();
  };
  const pt = ev => new DOMPoint(ev.clientX, ev.clientY).matrixTransform(cv.getScreenCTM().inverse());
  let drag = null;
  cv.onpointerdown = ev => { const g = ev.target.closest('.node'); if (!g) return; const n = p.nodes.find(x => x.id === g.dataset.node), q = pt(ev); drag = { n, dx: q.x - n.x, dy: q.y - n.y, sx: ev.clientX, sy: ev.clientY, moved: false }; if (mode === 'move') ev.preventDefault(); cv.setPointerCapture(ev.pointerId); };
  cv.onpointermove = ev => { if (!drag || mode !== 'move') return; if (!drag.moved && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 6) return; drag.moved = true; const q = pt(ev); drag.n.x = Math.max(0, Math.round((q.x - drag.dx) / 10) * 10); drag.n.y = Math.max(0, Math.round((q.y - drag.dy) / 10) * 10); draw(); };
  cv.onpointerup = () => { if (!drag) return; const g = drag; drag = null; if (g.moved) { p.flow = 'custom'; dirty = true; sel = g.n.id; again(); } else tap(g.n.id); };
  cv.onpointercancel = () => drag = null;
  cv.onkeydown = ev => { const g = ev.target.closest('.node'); if (!g) return; const n = p.nodes.find(x => x.id === g.dataset.node), mv = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[ev.key]; if (mv) { ev.preventDefault(); n.x = Math.max(0, n.x + mv[0]); n.y = Math.max(0, n.y + mv[1]); p.flow = 'custom'; dirty = true; draw(); $(`[data-node="${n.id}"]`, cv).focus(); } else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tap(n.id); } };
  $('[data-f="flow"]', box).onchange = e => { p.flow = e.target.value; dirty = true; live(); };
  $('#tpl').onchange = e => { const k = e.target.value; if (!k) return; ask('Replace the current architecture?', 'Replace', () => { if (k === 'empty') { p.nodes = []; p.edges = []; } else { const t = TEMPLATES[k], ids = t[1].map((_, i) => 'n' + Date.now().toString(36) + i); p.nodes = t[1].map((n, i) => ({ id: ids[i], label: n[0], type: n[1], desc: '' })); p.edges = t[2].map(x => ({ from: ids[x[0]], to: ids[x[1]], label: '', direction: 'forward', back: !!x[2] })); arrange(p, 'across'); } sel = null; dirty = true; again(); }); };
  $$('[data-m]', box).forEach(b => b.onclick = () => { mode = b.dataset.m; sel = null; again(); });
  $$('[data-ar]', box).forEach(b => b.onclick = () => { arrange(p, b.dataset.ar); again(); });
  $('#addn').onclick = () => { const id = 'n' + Date.now().toString(36); p.nodes.push({ id, label: 'New box', type: 'process', desc: '', x: 20 + (p.nodes.length % 3) * 30, y: p.nodes.length ? Math.max(...p.nodes.map(n => n.y)) + 90 : 20 }); sel = id; dirty = true; again(); };
  if (node) {
    $('#n-label').onchange = e => { node.label = e.target.value; dirty = true; again(); };
    $('#n-type').onchange = e => { node.type = e.target.value; dirty = true; again(); };
    $('#n-desc').oninput = e => { node.desc = e.target.value; dirty = true; }; $('#n-desc').onchange = live;
    for (const [a, d] of [['up', -1], ['down', 1]]) $$(`[data-${a}^="node:"]`, box).forEach(b => b.onclick = () => { move(p.nodes, p.nodes.indexOf(node), d); again(); });
    $('[data-del^="node:"]', box).onclick = () => { p.nodes = p.nodes.filter(n => n !== node); p.edges = p.edges.filter(e => e.from !== node.id && e.to !== node.id); sel = null; dirty = true; again(); };
  }
  $$('[data-el]', box).forEach(i => i.onchange = () => { p.edges[+i.dataset.el].label = i.value; dirty = true; draw(); live(); });
  $$('[data-ed2]', box).forEach(i => i.onchange = () => { p.edges[+i.dataset.ed2].direction = i.value; dirty = true; draw(); live(); });
  $$('[data-eb]', box).forEach(i => i.onchange = () => { p.edges[+i.dataset.eb].back = i.checked; dirty = true; draw(); live(); });
  $$('[data-flip]', box).forEach(b => b.onclick = () => { const e = p.edges[+b.dataset.flip]; [e.from, e.to] = [e.to, e.from]; dirty = true; again(); });
  $$('[data-de]', box).forEach(b => b.onclick = () => { p.edges.splice(+b.dataset.de, 1); dirty = true; again(); });
}

/* ---------- simple lists ---------- */
let cats = null;
PAGES.categories = el => {
  if (!cats || !dirty) cats = S().categories.map(n => ({ from: n, name: n }));
  el.innerHTML = head('Project Categories') + `<div class="panel">${cats.map((c, i) => `<div class="irow"><input data-f="${i}.name" value="${esc(c.name)}" aria-label="Category name">${arrows('cat', i)}</div>`).join('')}<div class="acts"><button class="btn sm" id="add">Add category</button><button class="btn red sm" id="sv">Save categories</button></div></div>`;
  bind(el, cats); const redraw = () => PAGES.categories(el);
  $('#add').onclick = () => { cats.push({ name: '' }); dirty = true; redraw(); };
  for (const [a, d] of [['up', -1], ['down', 1]]) $$(`[data-${a}]`, el).forEach(b => b.onclick = () => { move(cats, +b.dataset[a].split(':')[1], d); redraw(); });
  $$('[data-del]', el).forEach(b => b.onclick = () => { cats.splice(+b.dataset.del.split(':')[1], 1); dirty = true; redraw(); });
  $('#sv').onclick = () => save(() => api('admin/categories', 'PUT', { rows: cats }), 'Saved', () => { cats = null; view(); });
};

function itemPage(el, { kind, title, list, make, label, sub, form, orderable }) {
  if (draft) {
    el.innerHTML = head(draft.id ? 'Edit' : 'New', '<button class="btn sm" id="back">Back</button>') + `<div class="panel" id="tb">${form(draft)}</div><div class="savebar"><button class="btn red" id="sv">Save</button></div>`;
    const redraw = () => { const y = scrollY; view(); scrollTo(0, y); };
    bind($('#tb'), draft); bindPick($('#tb'), draft, redraw);
    return { editing: true, redraw, done: () => {
      $('#back').onclick = () => { const done = () => { dirty = false; draft = null; view(); }; dirty ? ask('Leave without saving?', 'Leave', done) : done(); };
      $('#sv').onclick = () => save(() => api(`admin/${kind}${draft.id ? '/' + draft.id : ''}`, draft.id ? 'PUT' : 'POST', draft), 'Saved', () => { draft = null; view(); });
    } };
  }
  el.innerHTML = head(title, '<button class="btn red sm" id="new">Add new</button>') + rows(list.map((x, i) => `<li><div>${esc(label(x))}<small>${sub(x)} ${badge(x.status)} ${x.sample ? '<span class="badge">starter content</span>' : ''}</small></div><div class="acts"><button class="btn sm" data-ed="${i}">Edit</button><button class="btn sm" data-pub="${i}">${x.status === 'published' ? 'Unpublish' : 'Publish'}</button>${orderable ? `<button class="btn sm" data-o="${i}:-1" aria-label="Move up">↑</button><button class="btn sm" data-o="${i}:1" aria-label="Move down">↓</button>` : ''}<button class="btn sm danger" data-rm="${i}">Delete</button></div></li>`), 'Nothing yet.');
  $('#new').onclick = () => { draft = make(); view(); };
  $$('[data-ed]', el).forEach(b => b.onclick = () => { draft = clone(list[+b.dataset.ed]); view(); scrollTo(0, 0); });
  $$('[data-pub]', el).forEach(b => b.onclick = () => { const x = list[+b.dataset.pub]; save(() => api(`admin/${kind}/${x.id}`, 'PUT', { ...x, status: x.status === 'published' ? 'draft' : 'published' }), 'Updated'); });
  $$('[data-rm]', el).forEach(b => b.onclick = () => ask('Delete this? It cannot be undone.', 'Delete', () => save(() => api(`admin/${kind}/${list[+b.dataset.rm].id}`, 'DELETE'), 'Deleted')));
  $$('[data-o]', el).forEach(b => b.onclick = () => { const [i, d] = b.dataset.o.split(':').map(Number), ids = list.map(x => x.id); move(ids, i, d); save(() => api(`admin/${kind}/order`, 'PUT', { ids }), 'Order saved'); });
  return {};
}
PAGES.testimonials = el => itemPage(el, {
  kind: 'testimonials', title: 'Testimonials', list: S().testimonials, orderable: true, label: x => x.name, sub: x => esc([x.role, x.company].filter(Boolean).join(', ')),
  make: () => ({ quote: '', name: '', role: '', company: '', image: '', logo: '', status: 'draft', sample: false, position: S().testimonials.length }),
  form: d => A(d, 'quote', 'What they said', 5) + F(d, 'name', 'Name') + F(d, 'role', 'Role') + F(d, 'company', 'Company') + pick(d, 'image', 'Their photo', 'square, 200 by 200', 'testimonials', 200) + pick(d, 'logo', 'Company logo', 'about 180 by 60', 'logos', 240) + Sel(d, 'status', 'Status', [['draft', 'Hidden'], ['published', 'Published']]) + C(d, 'sample', 'This is starter content')
}).done?.();

PAGES.logs = el => {
  const r = itemPage(el, {
    kind: 'logs', title: 'Build Logs', list: S().logs, label: x => x.title, sub: x => esc(x.category) + ', ' + x.date,
    make: () => ({ title: '', slug: '', excerpt: '', content: '', cover: '', author: 'SimplyBright', date: new Date().toISOString().slice(0, 10), category: 'Project log', tags: [], seoTitle: '', seoDesc: '', status: 'draft', sample: false }),
    form: d => F(d, 'title', 'Title') + F(d, 'slug', 'URL name (leave empty to use the title)') + A(d, 'excerpt', 'Short summary', 2) +
      `<div class="tbar" role="toolbar" aria-label="Formatting">${[['Heading', '\n\n## Heading\n\n'], ['Bold', '**bold**'], ['Link', '[text](https://)'], ['List', '\n\n- item\n- item\n\n'], ['Code', '\n\n```js\ncode\n```\n\n']].map(([t, v]) => `<button type="button" class="btn sm" data-ins="${esc(v)}">${t}</button>`).join('')}<label class="btn sm up">Image<input type="file" accept="image/*" hidden id="logimg"></label></div>` +
      A(d, 'content', 'Content', 14) + `<details><summary>Preview</summary><div class="prose" id="mdp">${markdown(d.content)}</div></details>` + pick(d, 'cover', 'Cover image', '1600 by 900', 'logs', 1600) + F(d, 'author', 'Author') + F(d, 'date', 'Date', 'type="date"') + F(d, 'category', 'Category') + `<label>Tags <span class="muted sm">separate with commas</span><input id="tags" value="${esc(d.tags.join(', '))}"></label>` + F(d, 'seoTitle', 'Google title (optional)') + A(d, 'seoDesc', 'Google description (optional)', 2) + Sel(d, 'status', 'Status', [['draft', 'Draft'], ['published', 'Published']]) + C(d, 'sample', 'This is starter content')
  });
  r.done?.();
  if (!r.editing) return;
  const ta = $('textarea[data-f="content"]');
  const insert = v => { ta.setRangeText(v, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); ta.focus(); };
  ta.addEventListener('input', () => $('#mdp').innerHTML = markdown(ta.value));
  $$('[data-ins]').forEach(b => b.onclick = () => insert(b.dataset.ins));
  $('#logimg').onchange = async e => { try { toast('Uploading…'); const u = await upload(e.target.files[0], 'logs'); insert(`\n\n![describe the image](${u.url})\n\n`); } catch (err) { toast(err.message); } };
  $('#tags').oninput = e => { draft.tags = e.target.value.split(',').map(x => x.trim()).filter(Boolean); dirty = true; };
};

/* ---------- tech stack ---------- */
let td = null;
PAGES.tech = el => {
  if (!td || !dirty) td = { cats: clone(S().techCats), tech: clone(S().tech), was: clone(S().techCats) };
  el.innerHTML = head('Tech Stack') + `<p class="muted sm">Logos: square, 64 by 64, transparent background.</p>${td.cats.map((c, i) => { const items = td.tech.map((t, k) => [t, k]).filter(([t]) => t.category === td.was[i]); return `<details class="panel" data-c="${i}"${open.has('t' + i) ? ' open' : ''}><summary>${esc(c)} (${items.length})</summary><label>Category name<input data-cn="${i}" value="${esc(c)}"></label>${items.map(([t, k]) => `<div class="group"><div class="irow">${t.logo ? `<img class="ic" src="${esc(t.logo)}" alt="">` : ''}<input data-f="tech.${k}.name" value="${esc(t.name)}" aria-label="Tool name"><select data-f="tech.${k}.size" aria-label="Bubble size">${[[1, 'Small'], [2, 'Medium'], [3, 'Large']].map(([v, n]) => `<option value="${v}"${+t.size === v ? ' selected' : ''}>${n}</option>`).join('')}</select></div><input data-f="tech.${k}.tip" value="${esc(t.tip)}" aria-label="Short description" placeholder="Short description"><input data-f="tech.${k}.logo" value="${esc(t.logo)}" aria-label="Logo link" placeholder="Logo link (or upload)"><div class="acts"><label class="btn sm up">Upload logo<input type="file" accept="image/*" hidden data-pick="tech.${k}.logo" data-folder="tools" data-max="128"></label>${arrows('tool', k)}</div></div>`).join('')}<button class="btn sm" data-addt="${i}">Add tool</button></details>`; }).join('')}<div class="savebar"><button class="btn red" id="sv">Save tech stack</button></div>`;
  const redraw = () => { const y = scrollY; PAGES.tech(el); scrollTo(0, y); };
  bind(el, td); bindPick(el, td, redraw);
  $$('details', el).forEach(d => d.ontoggle = () => d.open ? open.add('t' + d.dataset.c) : open.delete('t' + d.dataset.c));
  $$('[data-cn]', el).forEach(i => i.onchange = () => { const k = +i.dataset.cn, v = i.value.trim(); if (!v || td.cats.includes(v)) return redraw(); td.tech.forEach(t => { if (t.category === td.was[k]) t.category = v; }); td.cats[k] = td.was[k] = v; dirty = true; redraw(); });
  $$('[data-addt]', el).forEach(b => b.onclick = () => { td.tech.push({ id: '', name: 'New tool', category: td.cats[+b.dataset.addt], size: 2, tip: '', mono: '', logo: '' }); dirty = true; redraw(); });
  for (const [a, d] of [['up', -1], ['down', 1]]) $$(`[data-${a}]`, el).forEach(b => b.onclick = () => { const k = +b.dataset[a].split(':')[1], same = td.tech.map((t, i) => [t, i]).filter(([t]) => t.category === td.tech[k].category).map(x => x[1]), j = same[same.indexOf(k) + d]; if (j === undefined) return; [td.tech[k], td.tech[j]] = [td.tech[j], td.tech[k]]; dirty = true; redraw(); });
  $$('[data-del]', el).forEach(b => b.onclick = () => ask('Remove this tool?', 'Remove', () => { td.tech.splice(+b.dataset.del.split(':')[1], 1); dirty = true; redraw(); }));
  $('#sv').onclick = () => save(() => api('admin/tech', 'PUT', td), 'Saved', () => { td = null; view(); });
};

/* ---------- enquiries ---------- */
let eq = { q: '', status: 'all' }, reading = null;
PAGES.enquiries = el => {
  el.innerHTML = head('Enquiries') + `${D.notify ? '' : '<p class="note">Messages are saved here. Email alerts are not set up, so check this page.</p>'}<div class="irow"><input id="eq" type="search" placeholder="Search name, email or message" aria-label="Search enquiries" value="${esc(eq.q)}"><select id="es" aria-label="Filter by status">${['all', 'new', 'contacted', 'resolved', 'archived'].map(s => `<option${s === eq.status ? ' selected' : ''}>${s}</option>`).join('')}</select></div><div id="el"></div>`;
  const draw = () => {
    const t = eq.q.toLowerCase(), list = D.enquiries.filter(e => (eq.status === 'all' ? e.status !== 'archived' : e.status === eq.status) && (!t || `${e.name} ${e.email} ${e.message}`.toLowerCase().includes(t)));
    $('#el').innerHTML = rows(list.map(e => `<li><div><button class="linkbtn" data-r="${e.id}" aria-expanded="${reading === e.id}">${e.read ? esc(e.name) : `<b>${esc(e.name)}</b>`}</button><small>${esc(e.email)}, ${when(e.created_at)} ${badge(e.status)}</small>${reading === e.id ? `<p class="msg">${esc(e.message)}</p><div class="acts">${['new', 'contacted', 'resolved', 'archived'].map(s => `<button class="btn sm ${e.status === s ? 'red' : ''}" data-st="${e.id}:${s}">${s}</button>`).join('')}<a class="btn sm" href="mailto:${esc(e.email)}">Reply</a><button class="btn sm danger" data-x="${e.id}">Delete</button></div>` : ''}</div></li>`), 'No enquiries here.');
    $$('[data-r]', el).forEach(b => b.onclick = async () => { const e = D.enquiries.find(x => x.id === +b.dataset.r); reading = reading === e.id ? null : e.id; if (!e.read) { e.read = true; api('admin/enquiries/' + e.id, 'PATCH', { read: true }).catch(() => {}); } draw(); });
    $$('[data-st]', el).forEach(b => b.onclick = () => { const [id, s] = b.dataset.st.split(':'); save(() => api('admin/enquiries/' + id, 'PATCH', { status: s })); });
    $$('[data-x]', el).forEach(b => b.onclick = () => ask('Delete this message?', 'Delete', () => save(() => api('admin/enquiries/' + b.dataset.x, 'DELETE'), 'Deleted')));
  };
  $('#eq').oninput = e => { eq.q = e.target.value; draw(); }; $('#es').onchange = e => { eq.status = e.target.value; draw(); }; draw();
};

/* ---------- settings ---------- */
let st = null;
function settingsForm(el, title, form, msg) {
  if (!st || !dirty) st = clone(S().settings);
  el.innerHTML = head(title) + `<div class="panel">${form(st)}</div><div class="savebar"><button class="btn red" id="sv">Save</button></div>`;
  const redraw = () => settingsForm(el, title, form, msg);
  bind(el, st); bindPick(el, st, redraw);
  $('#sv').onclick = () => save(() => api('admin/page/site', 'PUT', { value: st }), msg, () => { st = null; view(); });
}
PAGES.settings = el => settingsForm(el, 'Website Settings', s => F(s, 'email', 'Contact email shown on the site', 'type="email"') + F(s, 'bookingUrl', 'Book a call link (Calendly or Google Calendar)', 'type="url" placeholder="https://"') + F(s, 'linkedin', 'LinkedIn link', 'type="url" placeholder="https://"') + F(s, 'github', 'GitHub link', 'type="url" placeholder="https://"') + F(s, 'x', 'X link', 'type="url" placeholder="https://"') + F(s, 'availability', 'Availability line') + A(s, 'brand', 'Brand description', 3) + F(s, 'footer', 'Footer line'), 'Saved. The website updates within a minute.');
PAGES.seo = el => {
  settingsForm(el, 'SEO Settings', s => F(s, 'seoTitle', 'Homepage title for Google') + A(s, 'seoDesc', 'Homepage description for Google', 3) + pick(s, 'ogImage', 'Default social sharing image', '1200 by 630', 'social', 1200) + F(s, 'searchVerification', 'Google Search Console verification code') + C(s, 'allowIndexing', 'Let search engines list the website'), 'Saved');
  el.insertAdjacentHTML('beforeend', `<p class="muted sm">Sitemap: ${location.origin}/sitemap.xml</p><h2>Old links that now redirect</h2>${rows(D.redirects.map(r => `<li><span>${esc(r.from_path)} to ${esc(r.to_path)}</span></li>`), 'None. These appear when you change a published URL name.')}`);
};
PAGES.account = el => {
  el.innerHTML = head('Account') + `<p class="muted">Signed in as ${esc(D.me)}</p><form class="panel" id="pw"><label>Current password<input name="current" type="password" autocomplete="current-password" required></label><label>New password (10 or more)<input name="password" type="password" autocomplete="new-password" minlength="10" required></label><button class="btn red" type="submit">Change password</button></form>`;
  $('#pw').onsubmit = e => { e.preventDefault(); const f = e.target; api('auth/password', 'POST', Object.fromEntries(new FormData(f))).then(() => { f.reset(); toast('Password changed'); }, x => toast(x.message)); };
};

/* ---------- start ---------- */
async function start() {
  try { await load(); } catch (e) { if (e.message !== 'Please sign in.') loginView('login', e.message); else loginView(); return; }
  sec = location.hash.slice(1) || 'overview'; if (location.pathname !== '/admin') history.replaceState(null, '', '/admin'); view();
}
location.pathname.endsWith('/reset') ? loginView('reset') : start();
