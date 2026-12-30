import { SCHEMA, SEED } from './setup-sql.mjs';

// A tiny wrapper so the same code runs on Neon (HTTP driver) and on a local Postgres for tests.
export async function createDb(env) {
  if (env.LOCAL_PG) {
    const { default: pg } = await import(/* @vite-ignore */ env.PG_MODULE || 'pg');
    const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
    return {
      q: async (t, p = []) => (await pool.query(t, p)).rows,
      batch: async list => {
        const c = await pool.connect();
        try { await c.query('begin'); const out = []; for (const [t, p] of list) out.push((await c.query(t, p || [])).rows); await c.query('commit'); return out; }
        catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
      }
    };
  }
  const { neon, types } = await import('@neondatabase/serverless');
  types.setTypeParser(1082, v => v); // keep dates as YYYY-MM-DD
  const sql = neon(env.DATABASE_URL);
  return {
    q: (t, p = []) => sql.query(t, p),
    batch: list => list.length ? sql.transaction(list.map(([t, p]) => sql.query(t, p || []))) : Promise.resolve([])
  };
}

let ready;
export function ensureSetup(db, env) {
  return ready ||= (async () => {
    const [{ t }] = await db.q(`select to_regclass('public.settings') as t`);
    if (!t) await db.batch([['select pg_advisory_xact_lock(727274)'], ...SCHEMA.map(s => [s]), ...SEED.map(s => [s])]);
    if (env.ADMIN_EMAIL) await db.q('insert into admin_users (email) values ($1) on conflict do nothing', [env.ADMIN_EMAIL.trim().toLowerCase()]);
  })().catch(e => { ready = null; throw e; });
}
