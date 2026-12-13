import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { one, pool } from '../src/db';
import { hashPassword } from '../src/auth';

const ROOT = path.resolve(process.cwd(), '../..');

const MAP: Record<string, string> = {
  'ROOKIE-01': 'basic',
  'ROOKIE-02': 'basic',
  'SCOUT-03': 'chaser',
  'TANK-04': 'defender',
  'HUNTER-05': 'chaser',
  'SNIPER-06': 'sniper',
  'TACTICIAN-07': 'balanced',
  'ELITE-08': 'balanced',
  'CHAMPION-09': 'balanced',
};

async function main(): Promise<void> {
  void hashPassword;
  for (const [name, template] of Object.entries(MAP)) {
    const robot = await one<{ id: string; chassis: string }>('SELECT id, chassis FROM robots WHERE name = $1', [name]);
    if (!robot) {
      console.log('skip', name);
      continue;
    }
    const code = await readFile(path.join(ROOT, 'templates', `${template}.py`), 'utf8');
    const config = await one<{ loadout: unknown }>('SELECT loadout FROM robot_configs WHERE robot_id = $1', [robot.id]);
    const seq = await one<{ next: number }>('SELECT COALESCE(MAX(seq),0)+1 AS next FROM robot_versions WHERE robot_id = $1', [robot.id]);
    const next = Number(seq?.next ?? 1);
    const versionText = next === 1 ? 'V1.0' : `V1.${next - 1}`;
    await pool.query(
      `INSERT INTO robot_versions (robot_id, seq, version_text, code, config, code_hash, note)
       VALUES ($1,$2,$3,$4,$5,$6,'system refresh')`,
      [robot.id, next, versionText, code, JSON.stringify(config?.loadout ?? {}), `${name}-v${next}`],
    );
    await pool.query('UPDATE robots SET draft_code = $2, updated_at = now() WHERE id = $1', [robot.id, code]);
    console.log('updated', name, versionText);
  }
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
