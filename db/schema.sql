-- SimplyBright schema. Auth tables live in neon_auth (managed by Neon Auth).
create table if not exists admin_users (email text primary key check (email = lower(email)), created_at timestamptz not null default now());
create table if not exists settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
create table if not exists project_categories (id serial primary key, name text not null unique check (length(name) between 1 and 80), position int not null default 0);
create table if not exists projects (
  id text primary key, slug text not null unique check (slug ~ '^[a-z0-9-]{1,80}$'), name text not null check (length(name) between 1 and 160),
  category_id int references project_categories(id) on delete set null,
  summary text not null default '', overview text not null default '', problem text not null default '', objectives text not null default '',
  solution text not null default '', built text not null default '', how text not null default '', arch_notes text not null default '',
  implementation text not null default '', testing text not null default '', challenges text not null default '', decisions text not null default '',
  outcomes text not null default '', lessons text not null default '', future text not null default '',
  demo_url text not null default '', source_url text not null default '', metrics jsonb not null default '[]',
  preview text not null default 'auto', layout text not null default 'system', flow text not null default 'auto', accent text not null default '',
  seo_title text not null default '', seo_desc text not null default '', social_image text not null default '',
  status text not null default 'draft' check (status in ('draft','published','archived')), featured boolean not null default false,
  position int not null default 0, is_sample boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), published_at timestamptz);
create index if not exists projects_status_pos on projects (status, position);
create index if not exists projects_category on projects (category_id);
create index if not exists projects_featured on projects (featured) where status = 'published';
create index if not exists projects_published_at on projects (published_at desc);
create table if not exists project_media (
  id serial primary key, project_id text not null references projects(id) on delete cascade, url text not null, url_small text not null default '',
  kind text not null default 'screenshot', title text not null default '', alt text not null default '', caption text not null default '', description text not null default '',
  width int, height int, is_cover boolean not null default false, position int not null default 0, created_at timestamptz not null default now());
create index if not exists project_media_project on project_media (project_id, position);
create table if not exists technology_categories (id serial primary key, name text not null unique, position int not null default 0);
create table if not exists technologies (id text primary key, name text not null, category_id int not null references technology_categories(id) on delete cascade,
  size int not null default 2 check (size between 1 and 3), tip text not null default '', mono text not null default '', logo_url text not null default '', position int not null default 0);
create index if not exists technologies_category on technologies (category_id, position);
create table if not exists project_technologies (project_id text not null references projects(id) on delete cascade, name text not null,
  technology_id text references technologies(id) on delete set null, position int not null default 0, primary key (project_id, name));
create table if not exists architecture_nodes (project_id text not null references projects(id) on delete cascade, id text not null, label text not null,
  type text not null default 'process', description text not null default '', x int, y int, position int not null default 0, primary key (project_id, id));
create table if not exists architecture_edges (id serial primary key, project_id text not null, from_node text not null, to_node text not null,
  label text not null default '', direction text not null default 'forward' check (direction in ('forward','both','none')), dashed boolean not null default false, position int not null default 0,
  foreign key (project_id, from_node) references architecture_nodes(project_id, id) on delete cascade,
  foreign key (project_id, to_node) references architecture_nodes(project_id, id) on delete cascade);
create index if not exists architecture_edges_project on architecture_edges (project_id, position);
create table if not exists expertise_groups (id serial primary key, title text not null, body text not null default '', position int not null default 0);
create table if not exists expertise_items (id serial primary key, group_id int not null references expertise_groups(id) on delete cascade, label text not null, icon text not null default '', position int not null default 0);
create table if not exists process_steps (id serial primary key, title text not null, body text not null default '', position int not null default 0);
create table if not exists testimonials (id text primary key, quote text not null, name text not null, role text not null default '', company text not null default '',
  image_url text not null default '', logo_url text not null default '', status text not null default 'draft' check (status in ('draft','published')),
  position int not null default 0, is_sample boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists build_logs (id text primary key, slug text not null unique check (slug ~ '^[a-z0-9-]{1,80}$'), title text not null, excerpt text not null default '',
  content text not null default '', cover_url text not null default '', author text not null default 'SimplyBright', date date not null default current_date,
  category text not null default 'Project log', tags text[] not null default '{}', seo_title text not null default '', seo_desc text not null default '',
  status text not null default 'draft' check (status in ('draft','published')), is_sample boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists build_logs_status_date on build_logs (status, date desc);
create table if not exists enquiries (id serial primary key, name text not null check (length(name) <= 100), email text not null check (length(email) <= 200),
  message text not null check (length(message) <= 4000), status text not null default 'new' check (status in ('new','contacted','resolved','archived')),
  is_read boolean not null default false, ip_hash text not null default '', created_at timestamptz not null default now());
create index if not exists enquiries_status on enquiries (status, created_at desc);
create table if not exists activity_logs (id serial primary key, actor text not null default '', action text not null, created_at timestamptz not null default now());
create table if not exists redirects (from_path text primary key, to_path text not null, created_at timestamptz not null default now());
create table if not exists analytics_events (id bigserial primary key, created_at timestamptz not null default now(), visitor text not null,
  kind text not null default 'view' check (kind in ('view','out')), path text not null, referrer text not null default '', device text not null default '', country text not null default '');
create index if not exists analytics_created on analytics_events (created_at);
create table if not exists rate_limits (key text primary key, hits int not null default 1, reset_at timestamptz not null);
