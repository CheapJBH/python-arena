import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pool } from '../src/db';

async function main(): Promise<void> {
  const dir = path.resolve(process.cwd(), '../../database/migrations');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = await readFile(path.join(dir, file), 'utf8');
    process.stdout.write(`migrate ${file} ... `);
    await pool.query(sql);
    console.log('ok');
  }
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
