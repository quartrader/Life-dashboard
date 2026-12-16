import type { SQLiteDatabase } from 'expo-sqlite';
import { MIGRATIONS, LATEST_VERSION } from './migrations';
import { seedDefaults } from './seed';

export type DB = SQLiteDatabase;

const DB_NAME = 'life-dashboard.db';
let dbPromise: Promise<DB> | null = null;
let ftsAvailable = false;

export function isFtsAvailable() {
  return ftsAvailable;
}

async function migrate(db: DB) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let current = row?.user_version ?? 0;
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    try {
      await db.withTransactionAsync(async () => {
        await db.execAsync(m.sql);
        await db.execAsync(`PRAGMA user_version = ${m.version}`);
      });
    } catch (e) {
      if (!m.optional) throw e;
      console.warn(`Optional migration ${m.version} (${m.name}) skipped:`, e);
      await db.execAsync(`PRAGMA user_version = ${m.version}`);
    }
    current = m.version;
  }
  return current;
}

async function open(): Promise<DB> {
  // Required lazily so the data layer can be unit-tested in Node with an injected database.
  const SQLite = require('expo-sqlite') as typeof import('expo-sqlite');
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA synchronous = NORMAL;');
  return prepare(db);
}

async function prepare(db: DB): Promise<DB> {
  await migrate(db);
  const fts = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name='notes_fts'",
  );
  ftsAvailable = (fts?.n ?? 0) > 0;
  await seedDefaults(db);
  return db;
}

export function getDb(): Promise<DB> {
  if (!dbPromise) {
    dbPromise = open().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

/** Test hook: use an already-open database (e.g. an in-memory adapter in unit tests). */
export function __setDatabaseForTests(db: DB) {
  dbPromise = prepare(db);
  return dbPromise;
}

export const SCHEMA_VERSION = LATEST_VERSION;

export const now = () => Date.now();
