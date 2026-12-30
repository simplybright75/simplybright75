// Small progressive enhancement. Pages already arrive complete from the server.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
document.documentElement.classList.add('js');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, smooth = still ? 'auto' : 'smooth';
const nav = $('#nav'), burger = $('#burger');
const menu = o => { nav.classList.toggle('open', o); burger.setAttribute('aria-expanded', o); };
burger.onclick = () => menu(!nav.classList.contains('open'));

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2600); }

/* analytics: no cookies, skipped for the signed-in owner */
let owner = false; try { owner = !!localStorage.getItem('sb_owner'); } catch {}
const track = o => { if (owner || navigator.doNotTrack === '1') return; fetch('/api/track', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: location.pathname, ...o }), keepalive: true }).catch(() => {}); };
track({ ref: document.referrer });

/* navigation highlight */
const setActive = k => $$('#links a').forEach(a => { const on = a.dataset.nav === k; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
if (location.pathname === '/') {
  let lock = 0;
  const spy = () => { if (Date.now() < lock) return; let cur = '', top = -1e9; $$('#links a').forEach(a => { const e = document.getElementById(a.dataset.nav); if (!e) return; const t = e.getBoundingClientRect().top; if (t < innerHeight * .4 && t > top) { top = t; cur = a.dataset.nav; } }); if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && $('#contact')) cur = 'contact'; setActive(cur); };
  let wait; addEventListener('scroll', () => { if (!wait) wait = requestAnimationFrame(() => { wait = 0; spy(); }); }, { passive: true }); spy();
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="/#"]'); const el = a && document.getElementById(a.getAttribute('href').slice(2)); if (!el) return; e.preventDefault(); menu(false); lock = Date.now() + 900; setActive(a.getAttribute('href').slice(2)); history.replaceState(null, '', a.getAttribute('href')); jump(el); });
}
// sections use content-visibility, so measure twice
function jump(el) { const go = b => scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - 84), behavior: b }); go(smooth); setTimeout(() => { if (Math.abs(el.getBoundingClientRect().top - 84) > 24) go(smooth); }, 650); }
if (location.hash.length > 1) { const el = document.getElementById(location.hash.slice(1)); if (el) setTimeout(() => jump(el), 120); }

document.addEventListener('click', e => {
  const c = e.target.closest('[data-copy]'); if (c) (navigator.clipboard?.writeText(c.dataset.copy) ?? Promise.reject()).then(() => toast('Copied'), () => toast('Select the text and copy it'));
  const o = e.target.closest('[data-out]'); if (o) track({ kind: 'out', label: o.dataset.out });
  const m = e.target.closest('.exmore'); if (m) { const box = m.parentElement, open = box.classList.toggle('open'); m.setAttribute('aria-expanded', open); $('span', m).textContent = open ? 'Show less' : `Show ${m.dataset.more} more`; }
  if (e.target.closest('[data-book]')) { const f = $('#f-message'); if (f) { if (!f.value) f.value = 'Hi, I would like to book a call. Times that work for me: '; f.focus(); } }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });

/* tech filters */
$$('[data-tf]').forEach(b => b.onclick = () => { $$('[data-tf]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); $$('.cluster').forEach(c => c.hidden = b.dataset.tf !== 'all' && c.dataset.c !== b.dataset.tf); });

/* testimonials */
const sw = $('.swipe');
if (sw) {
  const f = $$('figure', sw), dots = $$('[data-dot]'); let cur = 0, t;
  const x = i => f[i].offsetLeft - f[0].offsetLeft;
  const mark = () => { dots.forEach((d, i) => d.classList.toggle('on', i === cur)); f.forEach((el, i) => el.classList.toggle('dim', i !== cur)); };
  const go = i => { cur = Math.max(0, Math.min(f.length - 1, i)); sw.scrollTo({ left: x(cur), behavior: smooth }); mark(); };
  sw.onscroll = () => { clearTimeout(t); t = setTimeout(() => { cur = f.reduce((b, _, i) => Math.abs(x(i) - sw.scrollLeft) < Math.abs(x(b) - sw.scrollLeft) ? i : b, 0); mark(); }, 80); };
  sw.onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(cur + (e.key === 'ArrowRight' ? 1 : -1)); } };
  $$('[data-sw]').forEach(b => b.onclick = () => go(cur + +b.dataset.sw)); dots.forEach(d => d.onclick = () => go(+d.dataset.dot)); mark();
}

/* contact form */
const form = $('#cform');
if (form) {
  const stat = $('.fstat', form), btn = $('button[type=submit]', form), label = btn.textContent;
  if (new URLSearchParams(location.search).get('sent')) { stat.className = 'fstat ok'; stat.textContent = 'Thank you. Your message was received.'; }
  form.onsubmit = async ev => {
    ev.preventDefault(); if (btn.disabled) return;
    const v = Object.fromEntries(new FormData(form)); let bad;
    const rules = { name: v.name.trim() ? '' : 'Enter your name.', email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim()) ? '' : 'Enter a valid email address.', message: v.message.trim() ? '' : 'Write a short message.' };
    for (const [k, m] of Object.entries(rules)) { const i = form.elements[k]; $('#e-' + k).textContent = m; i.setAttribute('aria-invalid', !!m); i.setAttribute('aria-describedby', 'e-' + k); if (m && !bad) bad = i; }
    stat.className = 'fstat'; stat.textContent = ''; if (bad) return bad.focus();
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const r = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v) });
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error);
      form.reset(); stat.className = 'fstat ok'; stat.textContent = 'Thank you. Your message was received.';
    } catch (e) { stat.className = 'fstat err'; stat.textContent = e.message || 'Could not send. Check your connection and try again.'; }
    btn.disabled = false; btn.textContent = label;
  };
}

/* project archive */
const q = $('#q');
if (q) {
  let cat = 'All';
  const run = () => { const t = q.value.trim().toLowerCase(); let n = 0; $$('#res .proj').forEach(c => { const ok = (cat === 'All' || c.dataset.cat === cat) && (!t || c.dataset.q.includes(t)); c.hidden = !ok; n += ok; }); $('#none').hidden = !!n; };
  q.oninput = run; $$('[data-cat]').filter(b => b.tagName === 'BUTTON').forEach(b => b.onclick = () => { cat = b.dataset.cat; $$('button[data-cat]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); run(); });
}

/* case study: diagram and image viewer load only when needed */
const raw = $('#data');
if (raw) {
  const p = JSON.parse(raw.textContent), box = $('#csdg');
  if (box) {
    const io = new IntersectionObserver(async ([en]) => { if (!en.isIntersecting) return; io.disconnect(); const { Diagram } = await import('./diagram.js'); Diagram(box, p.nodes, p.edges, { inspect: true, flow: p.flow }); }, { rootMargin: '400px' });
    io.observe(box);
  }
  const shots = $$('[data-zoom]');
  if (shots.length) {
    let i = 0, d;
    const show = () => { const m = p.media[i]; $('img', d).src = m.url; $('img', d).alt = m.alt || m.title || p.name; $('p', d).textContent = [m.caption || m.title, `${i + 1} of ${p.media.length}`].filter(Boolean).join('. '); };
    const step = n => { i = (i + n + p.media.length) % p.media.length; show(); };
    shots.forEach(b => b.onclick = () => {
      if (!d) { d = document.createElement('dialog'); d.className = 'zoom'; d.setAttribute('aria-label', 'Image viewer'); d.innerHTML = '<img alt=""><p></p><div class="cta"><button class="btn sm" data-s="-1">Previous</button><button class="btn sm" data-s="0" autofocus>Close</button><button class="btn sm" data-s="1">Next</button></div>'; document.body.append(d);
        d.onclick = e => { const s = e.target.dataset.s; if (s === '0' || e.target === d) d.close(); else if (s) step(+s); };
        d.onkeydown = e => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }; }
      i = +b.dataset.zoom; show(); d.showModal();
    });
  }
}
