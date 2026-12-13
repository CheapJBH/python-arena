import type { Battle } from '@arena/engine';
import { ENGINE_VERSION } from '@arena/engine';
import type { MapId, Outcome } from '@arena/shared';
import { q, tx } from '../db';
import type { ActionRecord } from './runner';
import type { Fighter } from './matchmaker';

export interface PersistInput {
  fighters: Fighter[];
  battle: Battle;
  actions: ActionRecord[];
  map: MapId;
  seed: number;
  isRanked: boolean;
}

function shrinkKd(kills: number, deaths: number): number {
  return Math.round(((kills + 2) / (deaths + 3)) * 1000) / 1000;
}

function elo(rating: number, opponent: number, score: number): number {
  const expected = 1 / (1 + Math.pow(10, (opponent - rating) / 400));
  return Math.round((rating + 24 * (score - expected)) * 100) / 100;
}

export async function persistMatch(input: PersistInput): Promise<string> {
  const { fighters, battle, actions, map, seed, isRanked } = input;
  const outcome = (battle.outcome ?? 'TIMEOUT_DRAW') as Outcome;
  const isDraw = outcome === 'DRAW' || outcome === 'TIMEOUT_DRAW';
  const winnerSide = outcome === 'RED' || outcome === 'TIMEOUT_RED' ? 'RED' : outcome === 'BLUE' || outcome === 'TIMEOUT_BLUE' ? 'BLUE' : null;

  const runtime = new Map(battle.robots.map((r) => [r.id, r]));
  const winner = winnerSide
    ? fighters.find((f) => runtime.get(f.robotId)?.side === winnerSide)
    : null;

  const before = fighters.map((f) => ({ id: f.robotId, kd: f.kd, rating: f.rating }));
  const results = fighters.map((f) => {
    const r = runtime.get(f.robotId);
    const other = fighters.find((x) => x.robotId !== f.robotId);
    const score = isDraw ? 0.5 : winner?.robotId === f.robotId ? 1 : 0;
    const kills = r?.kills ?? 0;
    const deaths = r?.deaths ?? 0;
    return {
      fighter: f,
      runtime: r,
      kills,
      deaths,
      kdBefore: f.kd,
      kdAfter: shrinkKd(kills, deaths),
      ratingAfter: isRanked ? elo(f.rating, other?.rating ?? f.rating, score) : f.rating,
      score,
      survived: !!r?.alive,
      hpLeft: r?.hp ?? 0,
      hpMax: r?.maxHp ?? 1,
      damage: r?.damageDealt ?? 0,
    };
  });

  return tx(async (client) => {
    const matchRes = await client.query<{ id: string }>(
      `INSERT INTO matches (map_name, is_ranked, seed, engine_version, started_at, ended_at, duration_ms, winner_robot_id, outcome)
       VALUES ($1, $2, $3, $4, now() - ($5::int || ' milliseconds')::interval, now(), $5, $6, $7)
       RETURNING id`,
      [map, isRanked, seed, ENGINE_VERSION, Math.round(battle.elapsed * 1000), winner?.robotId ?? null, outcome],
    );
    const matchId = matchRes.rows[0]?.id as string;

    for (const row of results) {
      const f = row.fighter;
      await client.query(
        `INSERT INTO match_participants
          (match_id, robot_id, version_id, author_id, side, robot_name, version_text, hp_left, hp_max,
           damage_dealt, kills, deaths, survived, kd_before, kd_after, snapshot)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          matchId, f.robotId, f.versionId, f.authorId, row.runtime?.side ?? 'RED', f.name, f.versionText,
          Math.round(row.hpLeft * 10) / 10, row.hpMax, Math.round(row.damage * 10) / 10,
          row.kills, row.deaths, row.survived, row.kdBefore, row.kdAfter,
          JSON.stringify({ chassis: f.chassis, loadout: f.loadout, authorName: f.authorName, isSystem: f.isSystem, ratingBefore: f.rating, ratingAfter: row.ratingAfter }),
        ],
      );
      if (!f.isSystem && isRanked) {
        const r = row.runtime;
        const kills = r?.kills ?? 0;
        const deaths = r?.deaths ?? 0;
        const won = winner?.robotId === f.robotId;
        await client.query(
          `INSERT INTO matchmaking_stats (robot_id, rating, kd, kills, deaths, wins, losses, draws, matches, provisional, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,1,$9,now())
           ON CONFLICT (robot_id) DO UPDATE SET
             rating = $2,
             kd = $3,
             kills = matchmaking_stats.kills + $4,
             deaths = matchmaking_stats.deaths + $5,
             wins = matchmaking_stats.wins + $6,
             losses = matchmaking_stats.losses + $7,
             draws = matchmaking_stats.draws + $8,
             matches = matchmaking_stats.matches + 1,
             provisional = (matchmaking_stats.matches + 1) < 5,
             updated_at = now()`,
          [f.robotId, row.ratingAfter, row.kdAfter, kills, deaths, won ? 1 : 0, !won && !isDraw ? 1 : 0, isDraw ? 1 : 0, false],
        );
      } else {
        await client.query('UPDATE system_bots SET rating = $2, kd = $3 WHERE robot_id = $1', [f.robotId, row.ratingAfter, row.kdAfter]);
      }
    }

    const replay = {
      engineVersion: ENGINE_VERSION,
      seed,
      map,
      durationMs: Math.round(battle.elapsed * 1000),
      fighters: fighters.map((f) => ({
        robotId: f.robotId, name: f.name, side: runtime.get(f.robotId)?.side, chassis: f.chassis,
        loadout: f.loadout, authorName: f.authorName, isSystem: f.isSystem, versionText: f.versionText,
      })),
      actions,
    };
    await client.query(
      `INSERT INTO replays (match_id, seed, engine_version, map_name, duration_ms, events)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [matchId, seed, ENGINE_VERSION, map, replay.durationMs, JSON.stringify(replay)],
    );

    const keyEvents = battle.events.filter((e) => e.kind === 'death' || e.kind === 'skill' || e.kind === 'explosion').slice(0, 800);
    for (const e of keyEvents) {
      await client.query(
        'INSERT INTO match_events (match_id, tick, kind, payload) VALUES ($1,$2,$3,$4)',
        [matchId, e.tick, e.kind, JSON.stringify(e)],
      );
    }

    return matchId;
  }).then(async (matchId) => {
    await q(
      `DELETE FROM matches WHERE id IN (
         SELECT id FROM matches ORDER BY created_at DESC OFFSET 2000
       )`,
    ).catch(() => undefined);
    return matchId;
  });
}

export function ratingBefore(fighters: Fighter[]): Record<string, number> {
  return Object.fromEntries(fighters.map((f) => [f.robotId, f.rating]));
}
