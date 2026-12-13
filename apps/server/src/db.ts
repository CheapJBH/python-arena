import pg from 'pg';
import { env } from './env';

export interface Queryable {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

const usePg = Boolean(process.env.DATABASE_URL);

pg.types.setTypeParser(1700, (val) => Number(val));
pg.types.setTypeParser(20, (val) => Number(val));

let pool: pg.Pool | null = null;
if (usePg) {
  pool = new pg.Pool({
    connectionString: env.databaseUrl,
    max: 12,
    idleTimeoutMillis: 30000,
  });
}

interface LocalDb extends Queryable {
  exec(sql: string): Promise<unknown>;
  waitReady?: Promise<void>;
  close?: () => Promise<void>;
}

let pglite: LocalDb | null = null;

async function local(): Promise<LocalDb> {
  if (!pglite) {
    const mod = await import('@electric-sql/pglite');
    const dir = process.env.PGLITE_DIR ?? 'data/arena';
    const inst = new mod.PGlite(dir) as unknown as LocalDb;
    if (inst.waitReady) await inst.waitReady;
    pglite = inst;
  }
  return pglite;
}

export async function q<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  if (pool) {
    const result = await pool.query<T>(text, params as never[]);
    return result.rows;
  }
  const db = await local();
  const result = await db.query<T>(text, params);
  return result.rows;
}

export async function one<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (client: Queryable) => Promise<T>): Promise<T> {
  if (pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const out = await fn(client as unknown as Queryable);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
  const db = await local();
  await db.exec('BEGIN');
  try {
    const out = await fn(db);
    await db.exec('COMMIT');
    return out;
  } catch (err) {
    await db.exec('ROLLBACK');
    throw err;
  }
}

export async function exec(sql: string): Promise<void> {
  if (pool) {
    await pool.query(sql);
    return;
  }
  const db = await local();
  await db.exec(sql);
}

export async function closeDb(): Promise<void> {
  if (pool) {
    await pool.end();
    return;
  }
  if (pglite?.close) await pglite.close();
}

export function isLocalDb(): boolean {
  return !pool;
}
