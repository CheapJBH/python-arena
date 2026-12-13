import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { BUDGET, CHASSIS, DEFAULT_LOADOUTS, loadoutCost, normalizeLoadout } from '@arena/shared';
import { one, q, tx } from '../db';
import { requireUser } from '../auth';

const nameRule = /^[\p{L}\p{N}_-]{2,20}$/u;

const loadoutSchema = z.object({
  primary: z.enum(['laser', 'missile', 'shotgun', 'machinegun', 'emp']),
  secondary: z.enum(['laser', 'missile', 'shotgun', 'machinegun', 'emp']),
  skill: z.enum(['DASH', 'SHIELD', 'EMP', 'SMOKE', 'OVERDRIVE']),
  passives: z.array(z.enum(['armor', 'speed', 'recharge', 'sensor'])).length(2),
  radar: z.enum(['basic', 'long', 'wide']),
});

export async function readTemplate(name: string): Promise<string> {
  const dir = path.resolve(process.cwd(), '../../templates');
  const file = path.join(dir, `${name}.py`);
  return readFile(file, 'utf8');
}

export default async function robotRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const rows = await q(
      `SELECT r.id, r.name, r.chassis, r.created_at, r.updated_at,
              c.loadout, ms.rating, ms.kd, ms.kills, ms.deaths, ms.wins, ms.losses, ms.draws,
              ms.matches, ms.provisional,
              lv.version_text AS latest_version, lv.published_at AS latest_published
         FROM robots r
         LEFT JOIN robot_configs c ON c.robot_id = r.id
         LEFT JOIN matchmaking_stats ms ON ms.robot_id = r.id
         LEFT JOIN LATERAL (
           SELECT version_text, published_at FROM robot_versions
            WHERE robot_id = r.id ORDER BY seq DESC LIMIT 1
         ) lv ON true
        WHERE r.owner_id = $1
        ORDER BY r.updated_at DESC`,
      [user.id],
    );
    return { robots: rows };
  });

  app.post('/', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const schema = z.object({
      name: z.string().trim().regex(nameRule, '名称 2-20 位，支持中英文、数字、- _'),
      chassis: z.enum(['SCOUT', 'TANK', 'ASSAULT', 'ARTILLERY']),
      loadout: loadoutSchema.optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? '参数错误' });
    const { name, chassis } = parsed.data;
    const loadout = parsed.data.loadout ? normalizeLoadout(parsed.data.loadout, chassis) : DEFAULT_LOADOUTS[chassis];
    if (loadoutCost(loadout) > BUDGET) return reply.code(400).send({ error: '装备点数超出预算 16' });

    const lower = name.toLowerCase();
    const dup = await one('SELECT 1 AS x FROM robots WHERE name_lower = $1', [lower]);
    if (dup) {
      const suggestions: string[] = [];
      for (let i = 2; i < 6 && suggestions.length < 3; i++) {
        const candidate = `${name.slice(0, 16)}-${i}`;
        const taken = await one('SELECT 1 AS x FROM robots WHERE name_lower = $1', [candidate.toLowerCase()]);
        if (!taken) suggestions.push(candidate);
      }
      return reply.code(409).send({ error: '该名称已被使用', suggestions });
    }

    const template = await readTemplate('basic').catch(() => 'def think(state):\n    explore(state)\n');
    const robot = await tx(async (client) => {
      const res = await client.query<{ id: string }>(
        'INSERT INTO robots (owner_id, name, name_lower, chassis, draft_code, draft_config) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [user.id, name, lower, chassis, template, JSON.stringify(loadout)],
      );
      const id = res.rows[0]?.id as string;
      await client.query('INSERT INTO robot_configs (robot_id, loadout) VALUES ($1,$2)', [id, JSON.stringify(loadout)]);
      await client.query('INSERT INTO matchmaking_stats (robot_id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
      return id;
    });
    return { id: robot, name, chassis, loadout, code: template };
  });

  app.get('/:id', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const robot = await one(
      `SELECT r.id, r.name, r.chassis, r.owner_id, r.draft_code, r.created_at, r.updated_at,
              c.loadout, ms.rating, ms.kd, ms.kills, ms.deaths, ms.wins, ms.losses, ms.draws, ms.matches, ms.provisional
         FROM robots r
         LEFT JOIN robot_configs c ON c.robot_id = r.id
         LEFT JOIN matchmaking_stats ms ON ms.robot_id = r.id
        WHERE r.id = $1`,
      [id],
    );
    if (!robot) return reply.code(404).send({ error: '机器人不存在' });
    if ((robot as { owner_id: string }).owner_id !== user.id && user.role === 'STUDENT') {
      return reply.code(403).send({ error: '无权访问' });
    }
    const versions = await q(
      'SELECT id, seq, version_text, note, code_hash, published_at, LENGTH(code) AS code_size FROM robot_versions WHERE robot_id = $1 ORDER BY seq DESC',
      [id],
    );
    return { robot, versions };
  });

  app.patch('/:id', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const owner = await one<{ owner_id: string }>('SELECT owner_id FROM robots WHERE id = $1', [id]);
    if (!owner) return reply.code(404).send({ error: '机器人不存在' });
    if (owner.owner_id !== user.id) return reply.code(403).send({ error: '无权修改' });
    const schema = z.object({
      name: z.string().trim().regex(nameRule, '名称 2-20 位').optional(),
      chassis: z.enum(['SCOUT', 'TANK', 'ASSAULT', 'ARTILLERY']).optional(),
      loadout: loadoutSchema.optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? '参数错误' });
    if (parsed.data.name) {
      const lower = parsed.data.name.toLowerCase();
      const dup = await one('SELECT 1 AS x FROM robots WHERE name_lower = $1 AND id <> $2', [lower, id]);
      if (dup) return reply.code(409).send({ error: '该名称已被使用' });
      await q('UPDATE robots SET name = $2, name_lower = $3, updated_at = now() WHERE id = $1', [id, parsed.data.name, lower]);
    }
    if (parsed.data.chassis) {
      await q('UPDATE robots SET chassis = $2, updated_at = now() WHERE id = $1', [id, parsed.data.chassis]);
    }
    if (parsed.data.loadout) {
      if (loadoutCost(parsed.data.loadout) > BUDGET) return reply.code(400).send({ error: '装备点数超出预算 16' });
      await q('UPDATE robot_configs SET loadout = $2, updated_at = now() WHERE robot_id = $1', [id, JSON.stringify(parsed.data.loadout)]);
    }
    return { ok: true };
  });

  app.delete('/:id', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const owner = await one<{ owner_id: string }>('SELECT owner_id FROM robots WHERE id = $1', [id]);
    if (!owner) return reply.code(404).send({ error: '机器人不存在' });
    if (owner.owner_id !== user.id) return reply.code(403).send({ error: '无权删除' });
    await q('DELETE FROM robots WHERE id = $1', [id]);
    return { ok: true };
  });

  app.put('/:id/draft', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const schema = z.object({ code: z.string().max(200000) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '代码格式错误' });
    const owner = await one<{ owner_id: string }>('SELECT owner_id FROM robots WHERE id = $1', [id]);
    if (!owner || owner.owner_id !== user.id) return reply.code(403).send({ error: '无权保存' });
    await q('UPDATE robots SET draft_code = $2, updated_at = now() WHERE id = $1', [id, parsed.data.code]);
    await q(
      'INSERT INTO code_submissions (user_id, robot_id, code) VALUES ($1,$2,$3)',
      [user.id, id, parsed.data.code],
    );
    return { ok: true, savedAt: new Date().toISOString() };
  });

  app.post('/:id/publish', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const schema = z.object({
      code: z.string().min(10).max(200000),
      note: z.string().max(200).default(''),
      loadout: loadoutSchema.optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '发布参数错误' });
    const robot = await one<{ owner_id: string; chassis: string }>('SELECT owner_id, chassis FROM robots WHERE id = $1', [id]);
    if (!robot || robot.owner_id !== user.id) return reply.code(403).send({ error: '无权发布' });
    if (parsed.data.loadout && loadoutCost(parsed.data.loadout) > BUDGET) {
      return reply.code(400).send({ error: '装备点数超出预算 16' });
    }

    const version = await tx(async (client) => {
      const seqRes = await client.query<{ next: number }>(
        'SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM robot_versions WHERE robot_id = $1',
        [id],
      );
      const seq = Number(seqRes.rows[0]?.next ?? 1);
      const versionText = seq === 1 ? 'V1.0' : `V1.${seq - 1}`;
      const config = parsed.data.loadout ?? (await client.query<{ loadout: unknown }>('SELECT loadout FROM robot_configs WHERE robot_id = $1', [id])).rows[0]?.loadout ?? {};
      const hash = createHash('sha256').update(parsed.data.code).digest('hex').slice(0, 16);
      const res = await client.query<{ id: string }>(
        `INSERT INTO robot_versions (robot_id, seq, version_text, code, config, code_hash, note)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [id, seq, versionText, parsed.data.code, JSON.stringify(config), hash, parsed.data.note],
      );
      await client.query('UPDATE robots SET draft_code = $2, updated_at = now() WHERE id = $1', [id, parsed.data.code]);
      if (parsed.data.loadout) {
        await client.query('UPDATE robot_configs SET loadout = $2, updated_at = now() WHERE robot_id = $1', [id, JSON.stringify(parsed.data.loadout)]);
      }
      await client.query('INSERT INTO code_submissions (user_id, robot_id, version_id, code) VALUES ($1,$2,$3,$4)', [user.id, id, res.rows[0]?.id, parsed.data.code]);
      return { id: res.rows[0]?.id, seq, versionText };
    });
    return version;
  });

  app.get('/:id/versions', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const rows = await q(
      'SELECT id, seq, version_text, note, code_hash, published_at, LENGTH(code) AS code_size FROM robot_versions WHERE robot_id = $1 ORDER BY seq DESC',
      [id],
    );
    return { versions: rows };
  });

  app.get('/:id/versions/:versionId', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { id, versionId } = request.params as { id: string; versionId: string };
    const owner = await one<{ owner_id: string }>('SELECT owner_id FROM robots WHERE id = $1', [id]);
    if (!owner || (owner.owner_id !== user.id && user.role === 'STUDENT')) {
      return reply.code(403).send({ error: '无权查看' });
    }
    const row = await one('SELECT * FROM robot_versions WHERE id = $1 AND robot_id = $2', [versionId, id]);
    if (!row) return reply.code(404).send({ error: '版本不存在' });
    return { version: row };
  });
}

export function chassisList(): string[] {
  return Object.keys(CHASSIS);
}
