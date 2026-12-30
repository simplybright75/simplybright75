import { slugify } from '../public/assets/render.js';

export class Bad extends Error { constructor(m, status = 400) { super(m); this.status = status; } }
const s = (v, max = 20000) => String(v ?? '').slice(0, max);
const int = (v, d = 0) => Number.isFinite(+v) ? Math.round(+v) : d;
const url = v => { v = s(v, 500).trim(); if (v && !/^(https?:\/\/|\/)[^\s"<>]+$/i.test(v)) throw new Bad('Links must start with https://'); return v; };
const arr = v => Array.isArray(v) ? v : [];
const uid = () => crypto.randomUUID().slice(0, 12);
const oneOf = (v, list) => list.includes(v) ? v : list[0];

// [object key, column, max length]
const TEXT = [['summary', 'summary', 600], ['overview'], ['problem'], ['objectives'], ['solution'], ['built'], ['how'], ['archNotes', 'arch_notes'], ['implementation'], ['testing'], ['challenges'], ['decisions'], ['outcomes'], ['lessons'], ['future'], ['seoTitle', 'seo_title', 120], ['seoDesc', 'seo_desc', 320]].map(([k, c, m]) => [k, c || k, m || 20000]);
const PAGE_KEYS = ['nav', 'hero', 'order', 'hidden', 'about', 'labels', 'heads'];

export async function loadSite(db, { admin = false } = {}) {
  const only = w => admin ? '' : ` where ${w}`;
  const [settings, cats, techCats, tech, projects, media, ptech, nodes, edges, groups, items, steps, tms, logs] = await db.batch([
    [`select key, value from settings where key not like 'secret.%'`],
    ['select id, name from project_categories order by position, id'],
    ['select id, name from technology_categories order by position, id'],
    ['select t.*, c.name as category from technologies t join technology_categories c on c.id = t.category_id order by t.position, t.name'],
    [`select p.*, c.name as category from projects p left join project_categories c on c.id = p.category_id${only(`p.status = 'published'`)} order by p.position, p.created_at`],
    ['select * from project_media order by position, id'],
    ['select * from project_technologies order by position'],
    ['select * from architecture_nodes order by position'],
    ['select * from architecture_edges order by position, id'],
    ['select * from expertise_groups order by position, id'],
    ['select * from expertise_items order by position, id'],
    ['select * from process_steps order by position, id'],
    [`select * from testimonials${only(`status = 'published'`)} order by position, created_at`],
    [`select * from build_logs${only(`status = 'published' and date <= current_date`)} order by date desc, created_at desc`]
  ]);
  const by = (rows, id) => rows.filter(r => r.project_id === id);
  const set = Object.fromEntries(settings.map(r => [r.key, r.value]));
  const day = d => d ? new Date(d).toISOString().slice(0, 10) : '';
  return {
    settings: set.site || {},
    page: {
      ...Object.fromEntries(PAGE_KEYS.map(k => [k, set['page.' + k]])),
      expertise: groups.map(g => ({ title: g.title, text: g.body, items: items.filter(i => i.group_id === g.id).map(i => ({ text: i.label, icon: i.icon })) })),
      process: steps.map(x => ({ title: x.title, text: x.body }))
    },
    categories: cats.map(c => c.name),
    techCats: techCats.map(c => c.name),
    tech: tech.map(t => ({ id: t.id, name: t.name, category: t.category, size: t.size, tip: t.tip, mono: t.mono, logo: t.logo_url })),
    projects: projects.map(p => ({
      id: p.id, slug: p.slug, name: p.name, category: p.category || '', ...Object.fromEntries(TEXT.map(([k, c]) => [k, p[c]])),
      demoUrl: p.demo_url, sourceUrl: p.source_url, socialImage: p.social_image, metrics: p.metrics || [], preview: p.preview, layout: p.layout, flow: p.flow, accent: p.accent,
      status: p.status, featured: p.featured, position: p.position, sample: p.is_sample, updated: day(p.updated_at), published: day(p.published_at),
      tech: by(ptech, p.id).map(t => t.name),
      media: by(media, p.id).map(m => ({ url: m.url, small: m.url_small, kind: m.kind, title: m.title, alt: m.alt, caption: m.caption, description: m.description, width: m.width, height: m.height, cover: m.is_cover })),
      nodes: by(nodes, p.id).map(n => ({ id: n.id, label: n.label, type: n.type, desc: n.description, ...(n.x === null ? {} : { x: n.x, y: n.y }) })),
      edges: by(edges, p.id).map(e => ({ from: e.from_node, to: e.to_node, label: e.label, direction: e.direction, back: e.dashed }))
    })),
    testimonials: tms.map(t => ({ id: t.id, quote: t.quote, name: t.name, role: t.role, company: t.company, image: t.image_url, logo: t.logo_url, status: t.status, position: t.position, sample: t.is_sample })),
    logs: logs.map(l => ({ id: l.id, slug: l.slug, title: l.title, excerpt: l.excerpt, content: l.content, cover: l.cover_url, author: l.author, date: day(l.date), category: l.category, tags: l.tags, seoTitle: l.seo_title, seoDesc: l.seo_desc, status: l.status, sample: l.is_sample, updated: day(l.updated_at) }))
  };
}

/* ---------- writes ---------- */
export async function saveProject(db, id, p) {
  const name = s(p.name, 160).trim();
  if (!name) throw new Bad('Give the project a title.');
  const isNew = !id; id ||= uid();
  const slug = slugify(p.slug || name);
  const [clash] = await db.q('select id from projects where slug = $1 and id <> $2', [slug, id]);
  if (clash) throw new Bad('Another project already uses that URL name.');
  const [old] = isNew ? [] : await db.q('select slug, status from projects where id = $1', [id]);
  if (!isNew && !old) throw new Bad('That project no longer exists.', 404);
  const [cat] = await db.q('select id from project_categories where name = $1', [s(p.category, 80)]);
  const status = oneOf(p.status, ['draft', 'published', 'archived']);
  const cols = {
    slug, name, category_id: cat?.id ?? null, ...Object.fromEntries(TEXT.map(([k, c, m]) => [c, s(p[k], m)])),
    demo_url: url(p.demoUrl), source_url: url(p.sourceUrl), social_image: url(p.socialImage),
    metrics: JSON.stringify(arr(p.metrics).slice(0, 12).map(m => ({ value: s(m.value, 40), label: s(m.label, 80) })).filter(m => m.value || m.label)),
    preview: oneOf(p.preview, ['auto', 'table', 'kanban', 'report', 'dashboard']), layout: oneOf(p.layout, ['system', 'visual']),
    flow: oneOf(p.flow, ['auto', 'down', 'across', 'custom']), accent: oneOf(p.accent, ['', 'red', 'blue', 'green', 'amber']),
    status, featured: !!p.featured, position: int(p.position), is_sample: !!p.sample
  };
  const keys = Object.keys(cols), vals = Object.values(cols);
  const list = [[
    `insert into projects (id, ${keys.join(',')}, published_at) values ($1, ${keys.map((_, i) => '$' + (i + 2)).join(',')}, ${status === 'published' ? 'now()' : 'null'})
     on conflict (id) do update set ${keys.map(k => `${k} = excluded.${k}`).join(', ')}, updated_at = now(), published_at = coalesce(projects.published_at, excluded.published_at)`,
    [id, ...vals]
  ]];
  for (const t of ['project_media', 'project_technologies', 'architecture_edges', 'architecture_nodes']) list.push([`delete from ${t} where project_id = $1`, [id]]);
  const media = arr(p.media).slice(0, 60);
  const coverAt = Math.max(0, media.findIndex(m => m.cover));
  media.forEach((m, i) => list.push(['insert into project_media (project_id,url,url_small,kind,title,alt,caption,description,width,height,is_cover,position) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',
    [id, url(m.url), url(m.small), s(m.kind, 30) || 'screenshot', s(m.title, 160), s(m.alt, 300), s(m.caption, 300), s(m.description, 1000), int(m.width) || null, int(m.height) || null, i === coverAt, i]]));
  [...new Set(arr(p.tech).map(t => s(t, 60).trim()).filter(Boolean))].slice(0, 30).forEach((t, i) =>
    list.push(['insert into project_technologies (project_id,name,position,technology_id) values ($1,$2,$3,(select id from technologies where lower(name) = lower($2) limit 1))', [id, t, i]]));
  const ids = new Set();
  arr(p.nodes).slice(0, 40).forEach((n, i) => {
    const nid = s(n.id, 40); if (!nid || ids.has(nid)) return; ids.add(nid);
    list.push(['insert into architecture_nodes (project_id,id,label,type,description,x,y,position) values ($1,$2,$3,$4,$5,$6,$7,$8)',
      [id, nid, s(n.label, 60) || 'Step', oneOf(n.type, ['process', 'source', 'agent', 'store', 'app', 'output']), s(n.desc, 600), n.x === undefined ? null : int(n.x), n.y === undefined ? null : int(n.y), i]]);
  });
  arr(p.edges).slice(0, 80).forEach((e, i) => {
    if (ids.has(e.from) && ids.has(e.to) && e.from !== e.to) list.push(['insert into architecture_edges (project_id,from_node,to_node,label,direction,dashed,position) values ($1,$2,$3,$4,$5,$6,$7)',
      [id, e.from, e.to, s(e.label, 40), oneOf(e.direction, ['forward', 'both', 'none']), !!e.back, i]]);
  });
  if (old && old.slug !== slug && old.status === 'published') {
    list.push(['delete from redirects where from_path = $1', [`/projects/${slug}`]]);
    list.push(['update redirects set to_path = $2 where to_path = $1', [`/projects/${old.slug}`, `/projects/${slug}`]]);
    list.push(['insert into redirects (from_path,to_path) values ($1,$2) on conflict (from_path) do update set to_path = excluded.to_path', [`/projects/${old.slug}`, `/projects/${slug}`]]);
  }
  await db.batch(list);
  return { id, slug };
}

export async function saveTestimonial(db, id, t) {
  if (!s(t.name).trim() || !s(t.quote).trim()) throw new Bad('Add the name and the quote.');
  id ||= uid();
  await db.q(`insert into testimonials (id,quote,name,role,company,image_url,logo_url,status,position,is_sample) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    on conflict (id) do update set quote=$2,name=$3,role=$4,company=$5,image_url=$6,logo_url=$7,status=$8,position=$9,is_sample=$10,updated_at=now()`,
    [id, s(t.quote, 1500), s(t.name, 100), s(t.role, 100), s(t.company, 100), url(t.image), url(t.logo), oneOf(t.status, ['draft', 'published']), int(t.position), !!t.sample]);
  return { id };
}

export async function saveLog(db, id, l) {
  const title = s(l.title, 160).trim(); if (!title) throw new Bad('Give the note a title.');
  const isNew = !id; id ||= uid();
  const slug = slugify(l.slug || title);
  const [clash] = await db.q('select id from build_logs where slug = $1 and id <> $2', [slug, id]);
  if (clash) throw new Bad('Another note already uses that URL name.');
  const [old] = isNew ? [] : await db.q('select slug, status from build_logs where id = $1', [id]);
  const list = [[`insert into build_logs (id,slug,title,excerpt,content,cover_url,author,date,category,tags,seo_title,seo_desc,status,is_sample) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
    on conflict (id) do update set slug=$2,title=$3,excerpt=$4,content=$5,cover_url=$6,author=$7,date=$8,category=$9,tags=$10,seo_title=$11,seo_desc=$12,status=$13,is_sample=$14,updated_at=now()`,
    [id, slug, title, s(l.excerpt, 400), s(l.content, 60000), url(l.cover), s(l.author, 80) || 'SimplyBright', /^\d{4}-\d\d-\d\d$/.test(l.date) ? l.date : new Date().toISOString().slice(0, 10), s(l.category, 60) || 'Project log', arr(l.tags).map(t => s(t, 30)).filter(Boolean).slice(0, 10), s(l.seoTitle, 120), s(l.seoDesc, 320), oneOf(l.status, ['draft', 'published']), !!l.sample]]];
  if (old && old.slug !== slug && old.status === 'published') list.push(['insert into redirects (from_path,to_path) values ($1,$2) on conflict (from_path) do update set to_path = excluded.to_path', [`/logs/${old.slug}`, `/logs/${slug}`]]);
  await db.batch(list);
  return { id, slug };
}

export async function savePage(db, key, v) {
  if (key === 'expertise') {
    const list = [['delete from expertise_items'], ['delete from expertise_groups']];
    arr(v).slice(0, 12).forEach((g, i) => {
      list.push(['insert into expertise_groups (id,title,body,position) values ($1,$2,$3,$4)', [i + 1, s(g.title, 100) || 'Group', s(g.text, 400), i]]);
      arr(g.items).slice(0, 40).forEach((x, k) => list.push(['insert into expertise_items (group_id,label,icon,position) values ($1,$2,$3,$4)', [i + 1, s(x.text, 120), s(x.icon, 300), k]]));
    });
    return db.batch(list);
  }
  if (key === 'process') {
    const list = [['delete from process_steps']];
    arr(v).slice(0, 12).forEach((x, i) => list.push(['insert into process_steps (title,body,position) values ($1,$2,$3)', [s(x.title, 120) || 'Step', s(x.text, 500), i]]));
    return db.batch(list);
  }
  const value = key === 'site' ? v : PAGE_KEYS.includes(key) ? v : null;
  if (value === null || typeof value !== 'object') throw new Bad('Unknown section.');
  if (key === 'site') for (const f of ['linkedin', 'x', 'github', 'bookingUrl', 'ogImage']) value[f] = url(value[f]);
  const json = JSON.stringify(value); if (json.length > 30000) throw new Bad('That section is too long.');
  await db.q('insert into settings (key,value) values ($1,$2::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()', [key === 'site' ? 'site' : 'page.' + key, json]);
}

export async function saveTechList(db, { cats, tech }) {
  const names = arr(cats).map(c => s(c, 60).trim()).filter(Boolean);
  if (!names.length || new Set(names).size !== names.length) throw new Bad('Category names must be unique.');
  const list = [['delete from technologies'], ['delete from technology_categories']];
  names.forEach((n, i) => list.push(['insert into technology_categories (id,name,position) values ($1,$2,$3)', [i + 1, n, i]]));
  const seen = new Set();
  arr(tech).slice(0, 200).forEach((t, i) => {
    const name = s(t.name, 60).trim(), cat = names.indexOf(t.category); if (!name || cat < 0) return;
    let id = slugify(t.id || name); while (seen.has(id)) id += '-2'; seen.add(id);
    list.push(['insert into technologies (id,name,category_id,size,tip,mono,logo_url,position) values ($1,$2,$3,$4,$5,$6,$7,$8)', [id, name, cat + 1, Math.min(3, Math.max(1, int(t.size, 2))), s(t.tip, 120), s(t.mono, 4), url(t.logo), i]]);
  });
  // relink project tags to the rebuilt list
  list.push(['update project_technologies p set technology_id = (select id from technologies t where lower(t.name) = lower(p.name) limit 1)']);
  await db.batch(list);
}

export async function saveCategories(db, rows) {
  const list = arr(rows).map(r => ({ from: r.from ? s(r.from, 80) : null, name: s(r.name, 80).trim() })).filter(r => r.name);
  if (new Set(list.map(r => r.name)).size !== list.length) throw new Bad('Category names must be unique.');
  const q = [['delete from project_categories where not (name = any($1::text[]))', [list.map(r => r.from).filter(Boolean)]]];
  list.forEach((r, i) => q.push(r.from ? ['update project_categories set name = $2, position = $3 where name = $1', [r.from, r.name, i]] : ['insert into project_categories (name,position) values ($1,$2)', [r.name, i]]));
  await db.batch(q);
}

/* every stored image path that is still in use */
export async function usedMedia(db) {
  const rows = await db.q(`select url u from project_media union all select url_small from project_media union all select social_image from projects
    union all select image_url from testimonials union all select logo_url from testimonials union all select cover_url from build_logs union all select logo_url from technologies
    union all select icon from expertise_items union all select value::text from settings where key not like 'secret.%' union all select content from build_logs`);
  return new Set(rows.flatMap(r => String(r.u || '').match(/\/media\/[\w\-./]+?\.(?:webp|png|jpg|avif)/g) || []));
}
