import { fastifyCookie } from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveUser } from './auth';
import { q } from './db';
import { env } from './env';
import './types';
import authRoutes from './routes/auth';
import robotRoutes from './routes/robots';
import arenaRoutes from './routes/arena';
import teacherRoutes from './routes/teacher';
import codeRoutes from './routes/code';
import updateRoutes from './routes/update';

const MIME: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
};

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false, bodyLimit: 1024 * 1024, trustProxy: true });

  await app.register(fastifyCookie);
  const touched = new Map<string, number>();
  app.addHook('onRequest', async (request) => {
    request.user = await resolveUser(request);
    if (request.user) {
      const now = Date.now();
      const last = touched.get(request.user.id) ?? 0;
      if (now - last > 60000) {
        touched.set(request.user.id, now);
        void q('UPDATE users SET last_seen_at = now() WHERE id = $1', [request.user.id]).catch(() => undefined);
      }
    }
  });

  app.setErrorHandler((error, _request, reply) => {
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) console.error(error);
    reply.code(status).send({ error: (error as Error).message || '服务器错误' });
  });

  app.get('/api/health', async () => ({ ok: true, engine: '1.0.0', workerMode: env.workerMode, localDb: !process.env.DATABASE_URL }));

  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(robotRoutes, { prefix: '/api/robots' });
  await app.register(arenaRoutes, { prefix: '/api' });
  await app.register(teacherRoutes, { prefix: '/api' });
  await app.register(codeRoutes, { prefix: '/api/code' });
  await app.register(updateRoutes, { prefix: '/api' });

  const dist = env.webDist || path.resolve(process.cwd(), '../web/dist');
  const cache = new Map<string, { body: Buffer; type: string }>();

  if (existsSync(dist)) {
    app.get('/assets/*', async (request, reply) => {
      const rel = (request.params as Record<string, string>)['*'] ?? '';
      const safe = path.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, '');
      const file = path.join(dist, 'assets', safe);
      if (!file.startsWith(path.join(dist, 'assets'))) {
        return reply.code(403).send({ error: '拒绝访问' });
      }
      const cached = cache.get(file);
      if (cached) {
        return reply.header('content-type', cached.type).header('cache-control', 'public, max-age=31536000, immutable').send(cached.body);
      }
      try {
        const body = await readFile(file);
        const type = MIME[path.extname(file)] ?? 'application/octet-stream';
        cache.set(file, { body, type });
        return reply.header('content-type', type).header('cache-control', 'public, max-age=31536000, immutable').send(body);
      } catch {
        return reply.code(404).send({ error: '资源不存在' });
      }
    });

    app.setNotFoundHandler(async (request, reply) => {
      if (request.raw.url?.startsWith('/api/')) {
        return reply.code(404).send({ error: '接口不存在' });
      }
      const html = await readFile(path.join(dist, 'index.html'));
      return reply.header('content-type', 'text/html; charset=utf-8').header('cache-control', 'no-store').send(html);
    });
  }

  return app;
}

export async function startServer(): Promise<FastifyInstance> {
  const app = await buildApp();
  await app.listen({ port: env.port, host: env.host });
  console.log(`PYTHON ARENA server on http://${env.host}:${env.port}`);
  return app;
}
