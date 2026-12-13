import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DEFAULT_LOADOUTS, loadoutCost } from '@arena/shared';
import type { ChassisId, Loadout, WeaponId, SkillId } from '@arena/shared';
import { closeDb, one, q } from '../src/db';
import { env } from '../src/env';
import { hashPassword } from '../src/auth';

const ROOT = env.appRoot || path.resolve(process.cwd(), '../..');

async function readTemplate(name: string): Promise<string> {
  return readFile(path.join(ROOT, 'templates', `${name}.py`), 'utf8');
}

function custom(chassis: ChassisId, primary: WeaponId, secondary: WeaponId, skill: SkillId): Loadout {
  const base = DEFAULT_LOADOUTS[chassis];
  const loadout: Loadout = { ...base, primary, secondary, skill };
  if (loadoutCost(loadout) > 12) return base;
  return loadout;
}

interface BotDef {
  name: string;
  chassis: ChassisId;
  loadout: Loadout;
  template: string;
  rating: number;
}

const BOTS: BotDef[] = [
  { name: 'ROOKIE-01', chassis: 'ASSAULT', loadout: DEFAULT_LOADOUTS.ASSAULT, template: 'basic', rating: 820 },
  { name: 'ROOKIE-02', chassis: 'SCOUT', loadout: DEFAULT_LOADOUTS.SCOUT, template: 'basic', rating: 880 },
  { name: 'SCOUT-03', chassis: 'SCOUT', loadout: custom('SCOUT', 'machinegun', 'shotgun', 'DASH'), template: 'chaser', rating: 960 },
  { name: 'TANK-04', chassis: 'TANK', loadout: custom('TANK', 'shotgun', 'emp', 'SHIELD'), template: 'defender', rating: 1040 },
  { name: 'HUNTER-05', chassis: 'ASSAULT', loadout: custom('ASSAULT', 'laser', 'missile', 'OVERDRIVE'), template: 'chaser', rating: 1120 },
  { name: 'SNIPER-06', chassis: 'ARTILLERY', loadout: custom('ARTILLERY', 'missile', 'laser', 'SMOKE'), template: 'sniper', rating: 1180 },
  { name: 'TACTICIAN-07', chassis: 'ASSAULT', loadout: custom('ASSAULT', 'machinegun', 'missile', 'SMOKE'), template: 'balanced', rating: 1240 },
  { name: 'ELITE-08', chassis: 'TANK', loadout: custom('TANK', 'laser', 'emp', 'SHIELD'), template: 'balanced', rating: 1320 },
  { name: 'CHAMPION-09', chassis: 'ASSAULT', loadout: custom('ASSAULT', 'shotgun', 'missile', 'OVERDRIVE'), template: 'balanced', rating: 1420 },
];

async function ensureUser(username: string, password: string, display: string, role: 'STUDENT' | 'TEACHER' | 'ADMIN'): Promise<string> {
  const existing = await one<{ id: string }>('SELECT id FROM users WHERE username_lower = $1', [username.toLowerCase()]);
  if (existing) return existing.id;
  const row = await one<{ id: string }>(
    'INSERT INTO users (username, username_lower, password_hash, display_name, role, python_level) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
    [username, username.toLowerCase(), hashPassword(password), display, role, role === 'STUDENT' ? 3 : 5],
  );
  return row?.id as string;
}

async function main(): Promise<void> {
  const systemId = await ensureUser('arena-system', randomUUID(), 'SYSTEM BOT', 'ADMIN');
  const teacherId = await ensureUser('teacher', 'Teach@2026', '演示教师', 'TEACHER');
  const studentId = await ensureUser('student', 'Student@2026', '演示学生', 'STUDENT');

  for (const bot of BOTS) {
    const existing = await one<{ id: string }>('SELECT id FROM robots WHERE name_lower = $1', [bot.name.toLowerCase()]);
    if (existing) continue;
    const code = await readTemplate(bot.template);
    const robot = await one<{ id: string }>(
      'INSERT INTO robots (owner_id, name, name_lower, chassis, draft_code, draft_config) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [systemId, bot.name, bot.name.toLowerCase(), bot.chassis, code, JSON.stringify(bot.loadout)],
    );
    const robotId = robot?.id as string;
    await q('INSERT INTO robot_configs (robot_id, loadout) VALUES ($1,$2)', [robotId, JSON.stringify(bot.loadout)]);
    await q('INSERT INTO matchmaking_stats (robot_id, rating, kd, matches) VALUES ($1,$2,1,3)', [robotId, bot.rating]);
    await q(
      `INSERT INTO robot_versions (robot_id, seq, version_text, code, config, code_hash, note)
       VALUES ($1,1,'V1.0',$2,$3,$4,'system')`,
      [robotId, code, JSON.stringify(bot.loadout), `${bot.name}-sys`],
    );
    await q('INSERT INTO system_bots (robot_id, name, rating, kd) VALUES ($1,$2,$3,1)', [robotId, bot.name, bot.rating]);
  }

  const robotCount = await one<{ n: number }>('SELECT COUNT(*)::int AS n FROM robots');
  const studentCount = await one<{ n: number }>('SELECT COUNT(*)::int AS n FROM users WHERE role = $1', ['STUDENT']);
  console.log(`seed done: ${robotCount?.n} robots, ${studentCount?.n} students, teacher=${teacherId}, student=${studentId}`);
  console.log('demo accounts: teacher / Teach@2026 , student / Student@2026');
  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
