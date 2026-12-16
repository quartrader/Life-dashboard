/** Minimal expo-sqlite-compatible adapter over node:sqlite for unit tests. */
import { DatabaseSync } from 'node:sqlite';
import { __setDatabaseForTests } from '../../src/db/client';

function norm(params: any[]): any[] {
  const p = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
  return p.map((v: any) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
}

export async function setupTestDb() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  const plain = (r: any) => (r ? { ...r } : r);
  const db: any = {
    execAsync: async (sql: string) => raw.exec(sql),
    runAsync: async (sql: string, ...params: any[]) => {
      const r = raw.prepare(sql).run(...norm(params));
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    getAllAsync: async (sql: string, ...params: any[]) => raw.prepare(sql).all(...norm(params)).map(plain),
    getFirstAsync: async (sql: string, ...params: any[]) => plain(raw.prepare(sql).get(...norm(params))) ?? null,
    withTransactionAsync: async (fn: () => Promise<void>) => {
      raw.exec('BEGIN');
      try {
        await fn();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
  await __setDatabaseForTests(db);
  return raw;
}
