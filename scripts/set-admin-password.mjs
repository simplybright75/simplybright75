// Sets a credential password for the admin user in Neon Auth (Better Auth format).
import { scryptSync, randomBytes } from 'node:crypto';
import pg from 'pg';

const env = Object.fromEntries(
  (await import('node:fs')).default.readFileSync('.env', 'utf8')
    .split(/\r?\n/).filter(l => l.includes('='))
    .map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])
);
const email = process.argv[2];
const password = process.argv[3];
if (!email || !password) { console.log('Usage: node scripts/set-admin-password.mjs <email> <password>'); process.exit(1); }
if (password.length < 10) { console.log('Password must be at least 10 characters.'); process.exit(1); }

const client = new pg.Client({ connectionString: env.DATABASE_URL });
await client.connect();

const [user] = (await client.query('select id from neon_auth."user" where lower(email) = $1', [email])).rows;
if (!user) { console.log('No user found with that email.'); await client.end(); process.exit(1); }

// Better Auth credential format: "salt:hash", hex, scrypt N=16384, r=16, p=1, dkLen=64
const salt = randomBytes(16).toString('hex');
const hash = scryptSync(password.normalize('NFKC'), salt, 64, { N: 16384, r: 16, p: 1, maxmem: 128 * 16384 * 16 * 2 }).toString('hex');
const stored = `${salt}:${hash}`;

const acc = (await client.query(
  'select id from neon_auth."account" where "userId" = $1 and "providerId" = $2', [user.id, 'credential']
)).rows[0];

if (acc) {
  await client.query('update neon_auth."account" set password = $1, "updatedAt" = now() where id = $2', [stored, acc.id]);
  console.log('Password updated on existing credential account.');
} else {
  await client.query(
    'insert into neon_auth."account" (id, "userId", "accountId", "providerId", password, "createdAt", "updatedAt") values ($1,$2,$3,$4,$5,now(),now())',
    [crypto.randomUUID(), user.id, user.id, 'credential', stored]
  );
  console.log('Credential account created with password.');
}
console.log('Done. You can now sign in at /admin with', email);
await client.end();
