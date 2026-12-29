import { createDb } from '../src/lib/db.ts';
import { setupFirstAdmin } from '../src/lib/auth.ts';
import { createUser } from '../src/lib/users.ts';
import { createInterface } from 'node:readline/promises';

const url = process.env.DATABASE_URL;
const email = process.argv[2];
if (!url || !email) { console.error('Usage: DATABASE_URL=... npm run admin:create -- admin@example.com'); process.exit(1); }
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: false });
const password = (await rl.question('Password (12–256 characters): ')).trim();
rl.close();
const sql = createDb(url, { max: 1 });
try {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from users`;
  if (n === 0) await setupFirstAdmin(sql, { email, password });
  else await createUser(sql, { email, password, role: 'admin' });
  console.log('Admin created:', email);
} catch (e) { console.error((e as Error).message); process.exitCode = 1; } finally { await sql.end(); }
