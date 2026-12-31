import fs from 'node:fs'; import pg from 'pg';
const env = Object.fromEntries(fs.readFileSync('.env','utf8').split(/\r?\n/).filter(l=>l.includes('=')).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
const c = new pg.Client({ connectionString: env.DATABASE_URL });
await c.connect();
const r = await c.query(`select table_schema, table_name from information_schema.tables where table_name ilike '%user%' or table_name ilike '%account%'`);
console.log(JSON.stringify(r.rows, null, 1));
await c.end();
