import type { ChassisId, Loadout, MapId } from '@arena/shared';
import { MAP_IDS, normalizeLoadout } from '@arena/shared';
import { one, q } from '../db';

export interface Fighter {
  robotId: string;
  versionId: string;
  name: string;
  authorId: string;
  authorName: string;
  chassis: ChassisId;
  loadout: Loadout;
  code: string;
  rating: number;
  kd: number;
  versionText: string;
  isSystem: boolean;
}

interface Row {
  robot_id: string;
  name: string;
  chassis: ChassisId;
  owner_id: string;
  display_name: string;
  version_id: string;
  code: string;
  config: Partial<Loadout> | null;
  version_text: string;
  rating: number;
  kd: number;
  is_system: boolean;
}

function toFighter(row: Row): Fighter {
  return {
    robotId: row.robot_id,
    versionId: row.version_id,
    name: row.name,
    authorId: row.owner_id,
    authorName: row.display_name,
    chassis: row.chassis,
    loadout: normalizeLoadout(row.config, row.chassis),
    code: row.code,
    rating: Number(row.rating),
    kd: Number(row.kd),
    versionText: row.version_text,
    isSystem: row.is_system,
  };
}

const SELECT = `
  SELECT r.id AS robot_id, r.name, r.chassis, r.owner_id, u.display_name,
         v.id AS version_id, v.code, v.config, v.version_text,
         COALESCE(ms.rating, 1000) AS rating, COALESCE(ms.kd, 0) AS kd,
         EXISTS (SELECT 1 FROM system_bots sb WHERE sb.robot_id = r.id) AS is_system
    FROM robots r
    JOIN users u ON u.id = r.owner_id
    LEFT JOIN matchmaking_stats ms ON ms.robot_id = r.id
    JOIN LATERAL (
      SELECT id, code, config, version_text FROM robot_versions
       WHERE robot_id = r.id ORDER BY seq DESC LIMIT 1
    ) v ON true
`;

export async function loadFighter(robotId: string): Promise<Fighter | null> {
  const row = await one<Row>(`${SELECT} WHERE r.id = $1`, [robotId]);
  return row ? toFighter(row) : null;
}

export async function recentOpponents(robotId: string, limit = 3): Promise<string[]> {
  const rows = await q<{ robot_id: string }>(
    `SELECT robot_id FROM (
       SELECT mp2.robot_id, MAX(m.created_at) AS last_at
         FROM matches m
         JOIN match_participants mp ON mp.match_id = m.id AND mp.robot_id = $1
         JOIN match_participants mp2 ON mp2.match_id = m.id AND mp2.robot_id <> $1
        GROUP BY mp2.robot_id
     ) recent
     ORDER BY last_at DESC
     LIMIT $2`,
    [robotId, limit],
  );
  return rows.map((r) => r.robot_id);
}

export async function findOpponent(robotId: string, rating: number): Promise<Fighter | null> {
  const rows = await q<Row>(
    `${SELECT}
     LEFT JOIN (
       SELECT mp2.robot_id AS opp_id, COUNT(*)::int AS times
         FROM matches m
         JOIN match_participants mp ON mp.match_id = m.id AND mp.robot_id = $1
         JOIN match_participants mp2 ON mp2.match_id = m.id AND mp2.robot_id <> $1
        GROUP BY mp2.robot_id
     ) hist ON hist.opp_id = r.id
     WHERE r.id <> $1
       AND r.owner_id <> (SELECT owner_id FROM robots WHERE id = $1)
     ORDER BY (EXISTS (SELECT 1 FROM system_bots sb WHERE sb.robot_id = r.id)) ASC,
              COALESCE(hist.times, 0) ASC,
              ABS(COALESCE(ms.rating, 1000) - $2) + random() * 200 ASC
     LIMIT 1`,
    [robotId, rating],
  );
  if (rows[0]) return toFighter(rows[0]);
  return findSystemBot(rating);
}

export async function findSystemBot(rating: number): Promise<Fighter | null> {
  const rows = await q<Row>(
    `${SELECT}
     JOIN system_bots sb ON sb.robot_id = r.id AND sb.active
     ORDER BY ABS(COALESCE(ms.rating, 1000) - $1) ASC
     LIMIT 1`,
    [rating],
  );
  return rows[0] ? toFighter(rows[0]) : null;
}

export async function pickMap(seed: number): Promise<MapId> {
  return MAP_IDS[Math.abs(seed) % MAP_IDS.length] as MapId;
}
