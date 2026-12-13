import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { MAP_IDS, loadoutCost } from '@arena/shared';
import type { BattleSetup, ChassisId, Loadout } from '@arena/shared';
import { closeDb, one, q } from '../src/db';
import { runBattle } from '../src/battle/runner';
import { persistMatch } from '../src/battle/store';
import { loadFighter } from '../src/battle/matchmaker';

const ROOT = path.resolve(process.cwd(), '../..');

interface Elite {
  name: string;
  chassis: ChassisId;
  loadout: Loadout;
  file: string;
  rating: number;
}

const ELITE: Elite[] = [
  {
    name: 'ACE-01',
    chassis: 'ASSAULT',
    loadout: { primary: 'laser', secondary: 'missile', skill: 'OVERDRIVE', passives: ['armor', 'sensor'], radar: 'wide' },
    file: 'ace',
    rating: 1580,
  },
  {
    name: 'VIPER-02',
    chassis: 'SCOUT',
    loadout: { primary: 'machinegun', secondary: 'shotgun', skill: 'DASH', passives: ['speed', 'sensor'], radar: 'basic' },
    file: 'viper',
    rating: 1540,
  },
  {
    name: 'NOVA-03',
    chassis: 'ARTILLERY',
    loadout: { primary: 'missile', secondary: 'laser', skill: 'SMOKE', passives: ['recharge', 'sensor'], radar: 'long' },
    file: 'nova',
    rating: 1620,
  },
];

async function systemUserId(): Promise<string> {
  const row = await one<{ id: string }>('SELECT id FROM users WHERE username_lower = $1', ['arena-system']);
  if (!row) throw new Error('run seed first');
  return row.id;
}

async function upsertElite(ownerId: string, elite: Elite): Promise<void> {
  const code = await readFile(path.join(ROOT, 'apps/server/scripts/elite', `${elite.file}.py`), 'utf8');
  if (loadoutCost(elite.loadout) > 16) throw new Error(`${elite.name} loadout over budget`);

  const existing = await one<{ id: string }>('SELECT id FROM robots WHERE name_lower = $1', [elite.name.toLowerCase()]);
  let robotId: string;
  if (existing) {
    robotId = existing.id;
    await q('UPDATE robots SET chassis = $2, draft_code = $3, updated_at = now() WHERE id = $1', [robotId, elite.chassis, code]);
    await q('UPDATE robot_configs SET loadout = $2, updated_at = now() WHERE robot_id = $1', [robotId, JSON.stringify(elite.loadout)]);
  } else {
    const row = await one<{ id: string }>(
      'INSERT INTO robots (owner_id, name, name_lower, chassis, draft_code, draft_config) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [ownerId, elite.name, elite.name.toLowerCase(), elite.chassis, code, JSON.stringify(elite.loadout)],
    );
    robotId = row?.id as string;
    await q('INSERT INTO robot_configs (robot_id, loadout) VALUES ($1,$2)', [robotId, JSON.stringify(elite.loadout)]);
    await q('INSERT INTO matchmaking_stats (robot_id, rating, kd, matches) VALUES ($1,$2,1.4,6)', [robotId, elite.rating]);
  }

  const seq = await one<{ next: number }>('SELECT COALESCE(MAX(seq),0)+1 AS next FROM robot_versions WHERE robot_id = $1', [robotId]);
  const next = Number(seq?.next ?? 1);
  const versionText = next === 1 ? 'V1.0' : `V1.${next - 1}`;
  await q(
    `INSERT INTO robot_versions (robot_id, seq, version_text, code, config, code_hash, note)
     VALUES ($1,$2,$3,$4,$5,$6,'elite')`,
    [robotId, next, versionText, code, JSON.stringify(elite.loadout), `${elite.name}-e${next}`],
  );
  await q(
    `INSERT INTO system_bots (robot_id, name, rating, kd) VALUES ($1,$2,$3,1.4)
     ON CONFLICT (name) DO UPDATE SET rating = $3`,
    [robotId, elite.name, elite.rating],
  );
  console.log('elite ready', elite.name, versionText);
}

async function main(): Promise<void> {
  const owner = await systemUserId();
  for (const elite of ELITE) await upsertElite(owner, elite);

  const fighters = [];
  for (const elite of ELITE) {
    const f = await loadFighter((await one<{ id: string }>('SELECT id FROM robots WHERE name_lower = $1', [elite.name.toLowerCase()]))?.id as string);
    if (f) fighters.push(f);
  }

  const pairs: Array<[number, number]> = [[0, 1], [0, 2], [1, 2], [2, 0], [1, 0], [2, 1], [0, 1], [1, 2], [2, 0], [0, 2], [1, 0], [2, 1]];
  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];
    if (!pair) continue;
    const a = fighters[pair[0] % fighters.length];
    const b = fighters[pair[1] % fighters.length];
    if (!a || !b || a.robotId === b.robotId) continue;
    const seed = 7000 + i * 613 + Math.floor(Math.random() * 40000);
    const map = MAP_IDS[i % MAP_IDS.length];
    const setup: BattleSetup = {
      seed,
      map,
      durationMs: 300000,
      participants: [
        { id: a.robotId, name: a.name, side: 'RED', chassis: a.chassis, loadout: a.loadout, team: 'RED' },
        { id: b.robotId, name: b.name, side: 'BLUE', chassis: b.chassis, loadout: b.loadout, team: 'BLUE' },
      ],
    };
    const result = await runBattle(setup, { [a.robotId]: a.code, [b.robotId]: b.code }, 300000);
    const id = await persistMatch({ fighters: [a, b], battle: result.battle, actions: result.actions, map, seed, isRanked: false });
    console.log(`elite battle ${a.name} vs ${b.name} -> ${result.battle.outcome} ${Math.round(result.battle.elapsed)}s ${id}`);
  }

  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
