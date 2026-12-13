import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { one, q } from './db';
import { env } from './env';
import type { Role } from '@arena/shared';

export interface CurrentUser {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  pythonLevel: number;
}

export const COOKIE = 'arena_session';

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = parts[1] as string;
  const expected = Buffer.from(parts[2] as string, 'hex');
  const actual = scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId: string): Promise<{ token: string; expires: Date }> {
  const token = randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + env.sessionDays * 86400000);
  await q('INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)', [userId, hashToken(token), expires]);
  return { token, expires };
}

export function setSessionCookie(reply: FastifyReply, token: string, expires: Date): void {
  reply.setCookie(COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    expires,
    secure: false,
  });
}

export async function resolveUser(request: FastifyRequest): Promise<CurrentUser | null> {
  const token = request.cookies?.[COOKIE];
  if (!token) return null;
  const row = await one<{ id: string; username: string; display_name: string; role: Role; python_level: number }>(
    `SELECT u.id, u.username, u.display_name, u.role, u.python_level
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  if (!row) return null;
  return { id: row.id, username: row.username, displayName: row.display_name, role: row.role, pythonLevel: row.python_level };
}

export function requireUser(request: FastifyRequest, reply: FastifyReply): CurrentUser | null {
  const user = (request as FastifyRequest & { user?: CurrentUser }).user;
  if (!user) {
    reply.code(401).send({ error: '未登录' });
    return null;
  }
  return user;
}

export async function logout(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = request.cookies?.[COOKIE];
  if (token) await q('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  reply.clearCookie(COOKIE, { path: '/' });
}
