import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, q } from '../db';
import {
  COOKIE, createSession, hashPassword, logout, requireUser, setSessionCookie, verifyPassword,
} from '../auth';
import { env } from '../env';
import type { Role } from '@arena/shared';

const usernameRule = /^[\p{L}\p{N}_-]{2,20}$/u;

const registerSchema = z.object({
  username: z.string().trim().regex(usernameRule, '用户名 2-20 位，支持中英文、数字、- _'),
  password: z.string().min(6, '密码至少 6 位').max(72),
  displayName: z.string().trim().min(1).max(24).optional(),
  inviteCode: z.string().optional(),
  teacherCode: z.string().optional(),
});

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

export default async function authRoutes(app: FastifyInstance): Promise<void> {
  app.get('/config', async () => ({ requireInvite: Boolean(env.registerInvite) }));

  app.post('/register', async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? '参数错误' });
    }
    const { username, password, displayName, teacherCode, inviteCode } = parsed.data;
    if (env.registerInvite && inviteCode !== env.registerInvite) {
      return reply.code(403).send({ error: '邀请码无效，无法注册' });
    }
    const lower = username.toLowerCase();
    const exists = await one('SELECT 1 AS x FROM users WHERE username_lower = $1', [lower]);
    if (exists) return reply.code(409).send({ error: '用户名已被占用' });

    const role: Role = teacherCode && teacherCode === env.teacherInvite ? 'TEACHER' : 'STUDENT';
    const hash = hashPassword(password);
    const row = await one<{ id: string }>(
      'INSERT INTO users (username, username_lower, password_hash, display_name, role) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [username, lower, hash, displayName || username, role],
    );
    const user = await one<{ id: string; display_name: string; role: Role; python_level: number }>(
      'SELECT id, display_name, role, python_level FROM users WHERE id = $1',
      [row?.id],
    );
    const session = await createSession(row?.id as string);
    setSessionCookie(reply, session.token, session.expires);
    const level = role === 'TEACHER' ? 5 : 3;
    if (role !== 'TEACHER') await q('UPDATE users SET python_level = $2 WHERE id = $1', [row?.id, level]);
    return {
      user: { id: row?.id, username, displayName: user?.display_name, role, pythonLevel: level },
    };
  });

  app.post('/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '请输入用户名和密码' });
    const lower = parsed.data.username.toLowerCase();
    const row = await one<{ id: string; username: string; display_name: string; role: Role; python_level: number; password_hash: string }>(
      'SELECT id, username, display_name, role, python_level, password_hash FROM users WHERE username_lower = $1',
      [lower],
    );
    if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
      return reply.code(401).send({ error: '用户名或密码错误' });
    }
    const session = await createSession(row.id);
    setSessionCookie(reply, session.token, session.expires);
    return { user: { id: row.id, username: row.username, displayName: row.display_name, role: row.role, pythonLevel: row.python_level } };
  });

  app.post('/logout', async (request, reply) => {
    await logout(request, reply);
    return { ok: true };
  });

  app.get('/me', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    return { user };
  });

  app.patch('/me', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const schema = z.object({
      displayName: z.string().trim().min(1).max(24).optional(),
      pythonLevel: z.number().int().min(1).max(5).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '参数错误' });
    if (parsed.data.displayName) await q('UPDATE users SET display_name = $2 WHERE id = $1', [user.id, parsed.data.displayName]);
    if (parsed.data.pythonLevel) await q('UPDATE users SET python_level = $2 WHERE id = $1', [user.id, parsed.data.pythonLevel]);
    const row = await one<{ display_name: string; python_level: number }>('SELECT display_name, python_level FROM users WHERE id = $1', [user.id]);
    return { user: { ...user, displayName: row?.display_name, pythonLevel: row?.python_level } };
  });

  app.delete('/session', async (request, reply) => {
    const token = request.cookies?.[COOKIE];
    if (token) await q('DELETE FROM sessions WHERE token_hash = $1', [token]);
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });
}
