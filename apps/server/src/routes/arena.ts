import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { MAP_IDS } from '@arena/shared';
import type { BattleSetup, Loadout, ParticipantSetup } from '@arena/shared';
import { normalizeLoadout } from '@arena/shared';
import { one, q } from '../db';
import { requireUser } from '../auth';
import { env } from '../env';
import { runBattle } from '../battle/runner';
import { persistMatch } from '../battle/store';
import { findOpponent, findSystemBot, loadFighter, pickMap, type Fighter } from '../battle/matchmaker';
import { runAmbush } from '../battle/ambush';

const running = new Set<string>();

function toParticipant(f: Fighter, side: 'RED' | 'BLUE'): ParticipantSetup {
  return {
    id: f.robotId,
    name: f.name,
    side,
    chassis: f.chassis,
    loadout: f.loadout,
    team: side,
  };
}

function buildSetup(a: Fighter, b: Fighter, seed: number, map: BattleSetup['map'], durationMs: number): BattleSetup {
  return {
    seed,
    map,
    durationMs,
    participants: [toParticipant(a, 'RED'), toParticipant(b, 'BLUE')],
  };
}

async function isSystemMatch(matchId: string): Promise<boolean> {
  const row = await one<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM match_participants mp
       JOIN system_bots sb ON sb.robot_id = mp.robot_id
      WHERE mp.match_id = $1`,
    [matchId],
  );
  return (row?.n ?? 0) >= 2;
}

export default async function arenaRoutes(app: FastifyInstance): Promise<void> {
  app.get('/catalog', async () => {
    const dir = path.resolve(process.cwd(), '../../templates');
    let templates: string[] = [];
    try {
      templates = (await readdir(dir)).filter((f) => f.endsWith('.py')).map((f) => f.replace('.py', ''));
    } catch {
      templates = [];
    }
    return { maps: MAP_IDS, templates, engineVersion: '1.0.0' };
  });

  app.get('/templates', async () => {
    const dir = path.resolve(process.cwd(), '../../templates');
    const out: Array<{ name: string; title: string; code: string; desc: string }> = [];
    const meta: Record<string, { title: string; desc: string }> = {
      basic: { title: 'BASIC AI', desc: '基础移动、探测、攻击与探索，适合第一份代码' },
      chaser: { title: 'CHASER AI', desc: '主动锁定最近敌人并持续追击' },
      defender: { title: 'DEFENDER AI', desc: '保持距离、低血量撤退、优先开盾' },
      sniper: { title: 'SNIPER AI', desc: '维持射程边缘，远程消耗' },
      balanced: { title: 'BALANCED AI', desc: '综合判断距离、血量与技能时机' },
    };
    for (const [name, info] of Object.entries(meta)) {
      try {
        const code = await readFile(path.join(dir, `${name}.py`), 'utf8');
        out.push({ name, title: info.title, desc: info.desc, code });
      } catch {
        undefined;
      }
    }
    return { templates: out };
  });

  app.get('/me/return-report', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const row = await one<{ last_report_at: string }>('SELECT last_report_at FROM users WHERE id = $1', [user.id]);
    const since = row?.last_report_at ?? new Date(0).toISOString();
    const stats = await one<{ total: number; wins: number; losses: number; draws: number }>(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE (mp.side = 'RED' AND m.outcome LIKE '%RED%') OR (mp.side = 'BLUE' AND m.outcome LIKE '%BLUE%'))::int AS wins,
              COUNT(*) FILTER (WHERE (mp.side = 'RED' AND m.outcome LIKE '%BLUE%') OR (mp.side = 'BLUE' AND m.outcome LIKE '%RED%'))::int AS losses,
              COUNT(*) FILTER (WHERE m.outcome LIKE '%DRAW%')::int AS draws
         FROM match_participants mp JOIN matches m ON m.id = mp.match_id
        WHERE mp.author_id = $1 AND m.created_at > $2`,
      [user.id, since],
    );
    const recent = await q(
      `SELECT m.id, m.map_name, m.outcome, mp.robot_name, mp.side, m.created_at, m.duration_ms
         FROM match_participants mp JOIN matches m ON m.id = mp.match_id
        WHERE mp.author_id = $1 AND m.created_at > $2
        ORDER BY m.created_at DESC LIMIT 5`,
      [user.id, since],
    );
    await q('UPDATE users SET last_report_at = now() WHERE id = $1', [user.id]);
    const hours = Math.max(0, Math.round((Date.now() - new Date(since).getTime()) / 3600000));
    return { since, hours, stats: stats ?? { total: 0, wins: 0, losses: 0, draws: 0 }, recent };
  });

  app.get('/me/overview', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const stats = await one<{ robots: number; matches: number; wins: number; losses: number; kills: number; deaths: number }>(
      `SELECT COUNT(DISTINCT r.id)::int AS robots,
              COALESCE(SUM(ms.matches),0)::int AS matches,
              COALESCE(SUM(ms.wins),0)::int AS wins,
              COALESCE(SUM(ms.losses),0)::int AS losses,
              COALESCE(SUM(ms.kills),0)::int AS kills,
              COALESCE(SUM(ms.deaths),0)::int AS deaths
         FROM robots r LEFT JOIN matchmaking_stats ms ON ms.robot_id = r.id
        WHERE r.owner_id = $1`,
      [user.id],
    );
    const recent = await q(
      `SELECT m.id, m.map_name, m.outcome, m.duration_ms, m.created_at, m.is_ranked,
              mp.robot_name, mp.kills, mp.deaths, mp.kd_after, mp.side
         FROM match_participants mp JOIN matches m ON m.id = mp.match_id
        WHERE mp.author_id = $1
        ORDER BY m.created_at DESC LIMIT 6`,
      [user.id],
    );
    const versions = await q(
      `SELECT v.version_text, v.published_at, r.name
         FROM robot_versions v JOIN robots r ON r.id = v.robot_id
        WHERE r.owner_id = $1 ORDER BY v.published_at DESC LIMIT 4`,
      [user.id],
    );
    const progress = await q('SELECT topic, mastery FROM learning_progress WHERE user_id = $1', [user.id]);
    const assignments = await q(
      `SELECT a.id, a.title, a.due_at, a.knowledge_points, c.name AS class_name,
              (SELECT 1 FROM assignment_submissions s WHERE s.assignment_id = a.id AND s.student_id = $1) AS submitted
         FROM assignments a
         JOIN classes c ON c.id = a.class_id
         JOIN class_members cm ON cm.class_id = c.id AND cm.student_id = $1
        WHERE a.published
        ORDER BY a.due_at NULLS LAST LIMIT 5`,
      [user.id],
    );
    return { stats: stats ?? { robots: 0, matches: 0, wins: 0, losses: 0, kills: 0, deaths: 0 }, recent, versions, progress, assignments };
  });

  app.post('/arena/battle', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const schema = z.object({ robotId: z.string().uuid(), training: z.boolean().optional() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '参数错误' });
    const { robotId, training } = parsed.data;
    const owner = await one<{ owner_id: string; chassis: string; draft_code: string; name: string }>(
      'SELECT owner_id, chassis, draft_code, name FROM robots WHERE id = $1',
      [robotId],
    );
    if (!owner || owner.owner_id !== user.id) return reply.code(403).send({ error: '无权使用该机器人' });
    if (running.has(robotId)) return reply.code(429).send({ error: '这台机器人正在战斗中' });

    const fighter = await loadFighter(robotId);
    if (!fighter) return reply.code(400).send({ error: '请先发布一个版本再参赛' });

    running.add(robotId);
    try {
      const seed = Math.floor(Math.random() * 2 ** 30);
      const map = await pickMap(seed);
      let opponent: Fighter | null;
      if (training) {
        opponent = await findSystemBot(fighter.rating);
      } else {
        opponent = await findOpponent(robotId, fighter.rating);
        if (!opponent) opponent = await findSystemBot(fighter.rating);
      }
      if (!opponent) return reply.code(503).send({ error: '暂时没有可匹配的对手' });

      const setup = buildSetup(fighter, opponent, seed, map, env.battleDurationMs);
      const codes: Record<string, string> = {
        [fighter.robotId]: fighter.code,
        [opponent.robotId]: opponent.code,
      };
      const result = await runBattle(setup, codes, env.battleDurationMs);
      const matchId = await persistMatch({
        fighters: [fighter, opponent],
        battle: result.battle,
        actions: result.actions,
        map,
        seed,
        isRanked: !training && !opponent.isSystem,
      });
      const replayRow = await one<{ events: unknown }>('SELECT events FROM replays WHERE match_id = $1', [matchId]);
      return {
        matchId,
        outcome: result.battle.outcome,
        durationMs: Math.round(result.battle.elapsed * 1000),
        isRanked: !training && !opponent.isSystem,
        opponent: { name: opponent.name, author: opponent.authorName, isSystem: opponent.isSystem, rating: opponent.rating },
        replay: replayRow?.events ?? null,
      };
    } finally {
      running.delete(robotId);
    }
  });

  app.post('/arena/training', async (request, reply) => {    const user = requireUser(request, reply);
    if (!user) return;
    const schema = z.object({ robotId: z.string().uuid() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '参数错误' });
    const { robotId } = parsed.data;
    const robot = await one<{ owner_id: string; chassis: string; draft_code: string; name: string }>(
      'SELECT owner_id, chassis, draft_code, name FROM robots WHERE id = $1',
      [robotId],
    );
    if (!robot || robot.owner_id !== user.id) return reply.code(403).send({ error: '无权使用该机器人' });
    if (running.has(robotId)) return reply.code(429).send({ error: '这台机器人正在战斗中' });
    const trainer = await findSystemBot(1000);
    if (!trainer) return reply.code(503).send({ error: '训练对手未初始化' });

    running.add(robotId);
    try {
      const trainingDuration = Math.min(env.battleDurationMs, 90000);
      const seed = Math.floor(Math.random() * 2 ** 30);
      const map = await pickMap(seed);
      const config = await one<{ loadout: Loadout }>('SELECT loadout FROM robot_configs WHERE robot_id = $1', [robotId]);
      const loadout = normalizeLoadout(config?.loadout ?? null, robot.chassis as ParticipantSetup['chassis']);
      const setup: BattleSetup = {
        seed,
        map,
        durationMs: trainingDuration,
        participants: [
          { id: robotId, name: robot.name, side: 'RED', chassis: robot.chassis as ParticipantSetup['chassis'], loadout, team: 'RED' },
          { id: trainer.robotId, name: trainer.name, side: 'BLUE', chassis: trainer.chassis, loadout: trainer.loadout, team: 'BLUE' },
        ],
      };
      const result = await runBattle(setup, { [robotId]: robot.draft_code, [trainer.robotId]: trainer.code }, trainingDuration);
      const replay = {
        engineVersion: '1.0.0',
        seed,
        map,
        durationMs: Math.round(result.battle.elapsed * 1000),
        fighters: [
          { robotId, name: robot.name, side: 'RED', chassis: robot.chassis, loadout, authorName: user.displayName, isSystem: false, versionText: 'DRAFT' },
          { robotId: trainer.robotId, name: trainer.name, side: 'BLUE', chassis: trainer.chassis, loadout: trainer.loadout, authorName: 'SYSTEM BOT', isSystem: true, versionText: 'SYS' },
        ],
        actions: result.actions,
      };
      return {
        matchId: null,
        outcome: result.battle.outcome,
        durationMs: replay.durationMs,
        isRanked: false,
        opponent: { name: trainer.name, author: 'SYSTEM BOT', isSystem: true, rating: trainer.rating },
        replay,
        failures: result.failures,
      };
    } finally {
      running.delete(robotId);
    }
  });

  app.post('/arena/random', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const rows = await q<{ id: string; owner_id: string }>(
      `SELECT r.id, r.owner_id FROM robots r
        WHERE EXISTS (SELECT 1 FROM robot_versions v WHERE v.robot_id = r.id)
        ORDER BY random() LIMIT 8`,
    );
    const first = rows[0];
    const second = rows.find((r) => r && first && r.owner_id !== first.owner_id);
    if (!first || !second) return reply.code(503).send({ error: '至少需要两名不同作者的机器人' });
    const a = await loadFighter(first.id);
    const b = await loadFighter(second.id);
    if (!a || !b) return reply.code(503).send({ error: '数据不足' });
    const seed = Math.floor(Math.random() * 2 ** 30);
    const map = await pickMap(seed);
    const setup = buildSetup(a, b, seed, map, env.battleDurationMs);
    const result = await runBattle(setup, { [a.robotId]: a.code, [b.robotId]: b.code }, env.battleDurationMs);
    return {
      matchId: null,
      outcome: result.battle.outcome,
      durationMs: Math.round(result.battle.elapsed * 1000),
      replay: {
        engineVersion: '1.0.0',
        seed,
        map,
        durationMs: Math.round(result.battle.elapsed * 1000),
        fighters: [
          { robotId: a.robotId, name: a.name, side: 'RED', chassis: a.chassis, loadout: a.loadout, authorName: a.authorName, isSystem: a.isSystem, versionText: a.versionText },
          { robotId: b.robotId, name: b.name, side: 'BLUE', chassis: b.chassis, loadout: b.loadout, authorName: b.authorName, isSystem: b.isSystem, versionText: b.versionText },
        ],
        actions: result.actions,
      },
    };
  });

  app.post('/arena/ambush', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    if (user.role === 'STUDENT') return reply.code(403).send({ error: '无权触发' });
    const matchId = await runAmbush();
    return { matchId };
  });

  app.get('/bots/:id/public', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const robot = await one(
      `SELECT r.id, r.name, r.chassis, u.display_name AS author,
              COALESCE(ms.kd, 0) AS kd, COALESCE(ms.wins, 0) AS wins, COALESCE(ms.losses, 0) AS losses,
              COALESCE(ms.matches, 0) AS matches, COALESCE(ms.rating, 1000) AS rating,
              EXISTS (SELECT 1 FROM system_bots sb WHERE sb.robot_id = r.id) AS is_system
         FROM robots r JOIN users u ON u.id = r.owner_id
         LEFT JOIN matchmaking_stats ms ON ms.robot_id = r.id
        WHERE r.id = $1`,
      [id],
    );
    if (!robot) return reply.code(404).send({ error: '机器人不存在' });
    const matches = await q(
      `SELECT m.id, m.map_name, m.outcome, m.duration_ms, m.created_at, m.is_ranked,
              mp.robot_name, mp.kills, mp.deaths, mp.side, mp.hp_left, mp.hp_max,
              (SELECT robot_name FROM match_participants x WHERE x.match_id = m.id AND x.robot_id <> mp.robot_id LIMIT 1) AS opponent
         FROM match_participants mp JOIN matches m ON m.id = mp.match_id
        WHERE mp.robot_id = $1
        ORDER BY m.created_at DESC LIMIT 24`,
      [id],
    );
    return { robot, matches };
  });

  app.get('/battles/public', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const rows = await q(
      `SELECT m.id, m.map_name, m.outcome, m.duration_ms, m.created_at,
              MAX(CASE WHEN mp.side = 'RED' THEN mp.robot_name END) AS red_name,
              MAX(CASE WHEN mp.side = 'BLUE' THEN mp.robot_name END) AS blue_name,
              MAX(CASE WHEN mp.side = 'RED' THEN mp.snapshot->>'chassis' END) AS red_chassis,
              MAX(CASE WHEN mp.side = 'BLUE' THEN mp.snapshot->>'chassis' END) AS blue_chassis,
              MAX(CASE WHEN mp.side = 'RED' THEN mp.snapshot->'loadout'->>'primary' END) AS red_weapon,
              MAX(CASE WHEN mp.side = 'BLUE' THEN mp.snapshot->'loadout'->>'primary' END) AS blue_weapon
         FROM matches m
         JOIN match_participants mp ON mp.match_id = m.id
        WHERE (SELECT COUNT(*) FROM match_participants x
                 JOIN system_bots sb ON sb.robot_id = x.robot_id
                WHERE x.match_id = m.id) = 2
        GROUP BY m.id
        ORDER BY (m.duration_ms < 70000) DESC, m.created_at DESC
        LIMIT 24`,
    );
    return { battles: rows };
  });

  app.get('/matches', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const rows = await q(
      `SELECT m.id, m.map_name, m.outcome, m.duration_ms, m.created_at, m.is_ranked,
              mp.robot_id, mp.robot_name, mp.version_text, mp.kills, mp.deaths, mp.kd_before, mp.kd_after,
              mp.side, mp.hp_left, mp.hp_max, mp.damage_dealt,
              mp2.robot_name AS opponent_name, mp2.robot_id AS opponent_id
         FROM match_participants mp
         JOIN matches m ON m.id = mp.match_id
         LEFT JOIN match_participants mp2 ON mp2.match_id = m.id AND mp2.robot_id <> mp.robot_id
        WHERE mp.author_id = $1
        ORDER BY m.created_at DESC LIMIT 60`,
      [user.id],
    );
    return { matches: rows };
  });

  app.get('/matches/:id', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const match = await one('SELECT * FROM matches WHERE id = $1', [id]);
    if (!match) return reply.code(404).send({ error: '比赛不存在' });
    const participants = await q(
      `SELECT mp.*, u.display_name AS author_name
         FROM match_participants mp JOIN users u ON u.id = mp.author_id
        WHERE mp.match_id = $1`,
      [id],
    );
    return { match, participants };
  });

  app.get('/matches/:id/replay', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const row = await one<{ events: unknown }>('SELECT events FROM replays WHERE match_id = $1', [id]);
    if (!row) return reply.code(404).send({ error: '录像不存在' });
    return { replay: row.events };
  });

  app.get('/rankings', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const byKd = await q(
      `SELECT r.id, r.name, r.chassis, u.display_name AS author, ms.kd, ms.wins, ms.losses, ms.matches, ms.rating,
              EXISTS (SELECT 1 FROM system_bots sb WHERE sb.robot_id = r.id) AS is_system
         FROM matchmaking_stats ms JOIN robots r ON r.id = ms.robot_id JOIN users u ON u.id = r.owner_id
        WHERE ms.matches > 0 ORDER BY ms.kd DESC, ms.matches DESC LIMIT 20`,
    );
    const byWins = await q(
      `SELECT r.id, r.name, u.display_name AS author, ms.wins, ms.losses, ms.matches,
              EXISTS (SELECT 1 FROM system_bots sb WHERE sb.robot_id = r.id) AS is_system
         FROM matchmaking_stats ms JOIN robots r ON r.id = ms.robot_id JOIN users u ON u.id = r.owner_id
        WHERE ms.matches > 0 ORDER BY ms.wins DESC, ms.kd DESC LIMIT 20`,
    );
    return { byKd, byWins };
  });

  app.get('/leaderboard/students', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const rows = await q(
      `SELECT u.id, u.display_name, COUNT(DISTINCT r.id)::int AS robots,
              COALESCE(SUM(ms.wins),0)::int AS wins, COALESCE(SUM(ms.losses),0)::int AS losses
         FROM users u LEFT JOIN robots r ON r.owner_id = u.id
         LEFT JOIN matchmaking_stats ms ON ms.robot_id = r.id
        WHERE u.role = 'STUDENT'
        GROUP BY u.id, u.display_name ORDER BY wins DESC LIMIT 20`,
    );
    return { students: rows };
  });
}
