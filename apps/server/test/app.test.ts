import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';

describe('server api', () => {
  it('serves health', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
    await app.close();
  });

  it('rejects anonymous profile access', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/auth/me' });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('blocks registration without the invite code', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { username: 'probe_user', password: 'secret123' },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('handles unknown api routes as json', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    await app.close();
  });
});
