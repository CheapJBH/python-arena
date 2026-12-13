import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { closeDb, exec, isLocalDb } from '../src/db';
import { env } from '../src/env';

async function main(): Promise<void> {
  const root = env.appRoot || path.resolve(process.cwd(), '../..');
  const dir = env.migrationsDir || path.join(root, 'database/migrations');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    let sql = await readFile(path.join(dir, file), 'utf8');
    if (isLocalDb()) sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS pgcrypto;/gi, '');
    process.stdout.write(`migrate ${file} ... `);
    await exec(sql);
    console.log('ok');
  }
  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
