import { one, q } from '../db';
import { env } from '../env';
import { findSystemBot, loadFighter, pickMap } from './matchmaker';
import { runBattle } from './runner';
import { persistMatch } from './store';
import type { BattleSetup } from '@arena/shared';

const ONLINE_WINDOW = "10 minutes";
let showcaseBusy = false;
let ambushBusy = false;
let lastShowcase = 0;
let lastAmbush = 0;

export async function onlineCount(): Promise<number> {
  const row = await one<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM users
      WHERE role IN ('STUDENT', 'TEACHER') AND last_seen_at > now() - interval '${ONLINE_WINDOW}'`,
  );
  return row?.n ?? 0;
}

export async function runAmbush(): Promise<string | null> {
  if (ambushBusy) return null;
  ambushBusy = true;
  try {
    const row = await one<{ id: string; rating: number }>(
      `SELECT r.id, COALESCE(ms.rating, 1000) AS rating
         FROM robots r
         LEFT JOIN matchmaking_stats ms ON ms.robot_id = r.id
        WHERE NOT EXISTS (SELECT 1 FROM system_bots sb WHERE sb.robot_id = r.id)
          AND EXISTS (SELECT 1 FROM robot_versions v WHERE v.robot_id = r.id)
          AND (SELECT COUNT(*) FROM match_participants mp
                 JOIN matches m ON m.id = mp.match_id
                WHERE mp.robot_id = r.id AND m.created_at > now() - interval '1 hour') < 4
        ORDER BY random()
        LIMIT 1`,
    );
    if (!row) {
      console.log('ambush skipped: no eligible player robot');
      return null;
    }

    const fighter = await loadFighter(row.id);
    const bot = await findSystemBot(Number(row.rating));
    if (!fighter || !bot) {
      console.log('ambush skipped: missing fighter or bot');
      return null;
    }

    const seed = Math.floor(Math.random() * 2 ** 30);
    const map = await pickMap(seed);
    const setup: BattleSetup = {
      seed,
      map,
      durationMs: env.battleDurationMs,
      participants: [
        { id: bot.robotId, name: bot.name, side: 'RED', chassis: bot.chassis, loadout: bot.loadout, team: 'RED' },
        { id: fighter.robotId, name: fighter.name, side: 'BLUE', chassis: fighter.chassis, loadout: fighter.loadout, team: 'BLUE' },
      ],
    };

    const result = await runBattle(setup, { [bot.robotId]: bot.code, [fighter.robotId]: fighter.code }, env.battleDurationMs);
    const matchId = await persistMatch({
      fighters: [bot, fighter],
      battle: result.battle,
      actions: result.actions,
      map,
      seed,
      isRanked: true,
    });
    console.log(`ambush ${bot.name} vs ${fighter.name} -> ${result.battle.outcome} (${matchId})`);
    return matchId;
  } catch (err) {
    console.error('ambush failed', err);
    return null;
  } finally {
    ambushBusy = false;
  }
}

export async function runShowcase(): Promise<string | null> {
  if (showcaseBusy) return null;
  showcaseBusy = true;
  try {
    const rows = await q<{ robot_id: string }>('SELECT robot_id FROM system_bots ORDER BY random() LIMIT 2');
    const first = rows[0];
    const second = rows[1];
    if (!first || !second) return null;
    const a = await loadFighter(first.robot_id);
    const b = await loadFighter(second.robot_id);
    if (!a || !b) return null;

    const seed = Math.floor(Math.random() * 2 ** 30);
    const map = await pickMap(seed);
    const setup: BattleSetup = {
      seed,
      map,
      durationMs: env.battleDurationMs,
      participants: [
        { id: a.robotId, name: a.name, side: 'RED', chassis: a.chassis, loadout: a.loadout, team: 'RED' },
        { id: b.robotId, name: b.name, side: 'BLUE', chassis: b.chassis, loadout: b.loadout, team: 'BLUE' },
      ],
    };
    const result = await runBattle(setup, { [a.robotId]: a.code, [b.robotId]: b.code }, env.battleDurationMs);
    const matchId = await persistMatch({
      fighters: [a, b],
      battle: result.battle,
      actions: result.actions,
      map,
      seed,
      isRanked: false,
    });
    console.log(`showcase ${a.name} vs ${b.name} -> ${result.battle.outcome} (${matchId})`);
    return matchId;
  } catch (err) {
    console.error('showcase failed', err);
    return null;
  } finally {
    showcaseBusy = false;
  }
}

export function startScheduler(): void {
  const MINUTE = 60 * 1000;

  const tick = async () => {
    try {
      const online = await onlineCount();
      const now = Date.now();

      const showcaseGap = online > 0 ? 3 * MINUTE : 12 * MINUTE;
      const ambushGap = online > 0 ? 5 * MINUTE : 30 * MINUTE;

      if (now - lastShowcase >= showcaseGap) {
        lastShowcase = now;
        void runShowcase();
      }
      if (now - lastAmbush >= ambushGap) {
        lastAmbush = now;
        void runAmbush();
      }
    } catch (err) {
      console.error('scheduler failed', err);
    }
  };

  setTimeout(() => {
    void runShowcase();
    lastShowcase = Date.now();
  }, 10000);

  setInterval(tick, MINUTE);
}

export const startAmbushLoop = startScheduler;
