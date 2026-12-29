/* Empties the WHOLE database (all projects, bills, tenders, users, everything) and creates one admin login.
 * Usage:  npm run reset:admin -- --yes                      (default admin login written below)
 *         npm run reset:admin -- --yes <email> <password>
 * Without --yes it only explains what it would do. Works on MongoDB (MONGODB_URI from .env). */
import fs from 'node:fs';
import bcrypt from 'bcryptjs';

try {
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {}

async function main() {
  const args = process.argv.slice(2);
  const yes = args.includes('--yes');
  // With no email/password given it uses the default admin login below.
  const [email = 'parishishtconstruction@gmail.com', password = 'Pc7vXm4RqT9w'] = args.filter((a) => a !== '--yes');
  if (password.length < 8) { console.error('Password must be at least 8 characters.'); process.exit(1); }
  if (!yes) { console.error('This DELETES ALL DATA in the database. Add --yes to confirm.'); process.exit(1); }

  if (process.env.BUILDPRO_MEMORY_DB) {
    const { writeFileSync } = fs;
    writeFileSync(process.env.BUILDPRO_MEMORY_DB, '{}');
  } else {
    const uri = process.env.MONGODB_URI;
    if (!uri) { console.error('MONGODB_URI is not set in .env'); process.exit(1); }
    const { MongoClient } = await import('mongodb');
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || undefined);
    for (const c of await db.listCollections({}, { nameOnly: true }).toArray()) {
      if (c.name.startsWith('system.')) continue;
      const r = await db.collection(c.name).deleteMany({});
      console.log(`cleared ${c.name} (${r.deletedCount})`);
    }
    await client.close();
  }

  const { insert, getCompanyDoc } = await import('../src/lib/db');
  await getCompanyDoc();
  await insert('users', { name: 'Parishisht Construction', email: email.trim().toLowerCase(), password_hash: bcrypt.hashSync(password, 10), role: 'admin', active: 1 });
  console.log(`\nDone. Database is empty. Admin login: ${email.trim().toLowerCase()}  (change the password in Settings after first login)`);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });