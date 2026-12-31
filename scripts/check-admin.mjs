import fs from 'node:fs'; import pg from 'pg';
const env = Object.fromEntries(fs.readFileSync('.env','utf8').split(/\r?\n/).filter(l=>l.includes('=')).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
const c = new pg.Client({ connectionString: env.DATABASE_URL });
await c.connect();
const admins = await c.query('select email from admin_users');
const hasPw = await c.query(`select u.email, (a.password is not null) as has_password from neon_auth."user" u left join neon_auth."account" a on a."userId" = u.id and a."providerId" = 'credential'`);
console.log('admin_users:', admins.rows);
console.log('auth users:', hasPw.rows);
await c.end();
