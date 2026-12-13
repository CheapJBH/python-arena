import { MAP_IDS } from '@arena/shared';
import type { BattleSetup } from '@arena/shared';
import { runBattle } from '../src/battle/runner';
import { persistMatch } from '../src/battle/store';
import { loadFighter } from '../src/battle/matchmaker';
import { closeDb, q } from '../src/db';

const PAIRS: Array<[number, number]> = [
  [0, 1], [2, 3], [4, 5], [6, 7], [8, 0],
  [1, 4], [3, 6], [5, 8], [7, 2], [0, 8],
  [4, 7], [2, 5], [1, 6], [3, 8], [0, 4],
  [5, 7], [2, 8], [1, 3], [6, 0], [7, 4],
  [8, 5], [0, 2], [3, 7], [6, 4],
];

async function main(): Promise<void> {
  const bots = await q<{ id: string; name: string }>('SELECT robot_id AS id, name FROM system_bots ORDER BY rating');
  if (bots.length < 3) {
    console.log('not enough bots');
    await closeDb();
    return;
  }

  for (let i = 0; i < PAIRS.length; i++) {
    const pair = PAIRS[i];
    if (!pair) continue;
    const a = bots[pair[0] % bots.length];
    const b = bots[pair[1] % bots.length];
    if (!a || !b || a.id === b.id) continue;

    const fa = await loadFighter(a.id);
    const fb = await loadFighter(b.id);
    if (!fa || !fb) continue;

    const seed = 1000 + i * 977 + Math.floor(Math.random() * 50000);
    const map = MAP_IDS[i % MAP_IDS.length];
    const setup: BattleSetup = {
      seed,
      map,
      durationMs: 300000,
      participants: [
        { id: fa.robotId, name: fa.name, side: 'RED', chassis: fa.chassis, loadout: fa.loadout, team: 'RED' },
        { id: fb.robotId, name: fb.name, side: 'BLUE', chassis: fb.chassis, loadout: fb.loadout, team: 'BLUE' },
      ],
    };

    const result = await runBattle(setup, { [fa.robotId]: fa.code, [fb.robotId]: fb.code }, 300000);
    const id = await persistMatch({
      fighters: [fa, fb],
      battle: result.battle,
      actions: result.actions,
      map,
      seed,
      isRanked: false,
    });
    console.log(`${i + 1}. ${fa.name} vs ${fb.name} -> ${result.battle.outcome} ${Math.round(result.battle.elapsed)}s ${id}`);
  }

  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
