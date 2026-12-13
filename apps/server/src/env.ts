export const env = {
  port: Number(process.env.PORT ?? 8787),
  host: process.env.HOST ?? '0.0.0.0',
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://arena:arena@127.0.0.1:5433/arena',
  sessionDays: 30,
  workerImage: process.env.WORKER_IMAGE ?? 'arena-worker:1',
  workerMode: process.env.WORKER_MODE ?? 'docker',
  teacherInvite: process.env.TEACHER_INVITE ?? 'TEACH-2026',
  registerInvite: process.env.REGISTER_INVITE ?? 'Ji84618639!',
  adminUser: process.env.ADMIN_USER ?? 'admin',
  adminPassword: process.env.ADMIN_PASSWORD ?? 'arena-admin-2026',
  battleDurationMs: Number(process.env.BATTLE_DURATION_MS ?? 300000),
  webDist: process.env.WEB_DIST ?? '',
};
