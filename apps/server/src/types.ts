import 'fastify';
import type { CurrentUser } from './auth';

declare module 'fastify' {
  interface FastifyRequest {
    user?: CurrentUser | null;
  }
}
