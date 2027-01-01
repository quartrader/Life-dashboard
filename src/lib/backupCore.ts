/**
 * Backup & restore.
 *
 * A backup is a single JSON file containing every user table plus the schema
 * version it was taken at. Restore validates the file, then replaces all data
 * inside one transaction, so a bad file can never leave the database half
 * restored. Backups from older schema versions are accepted: missing columns
 * fall back to their defaults.
 */
import { getDb, SCHEMA_VERSION } from '@/db/client';
import { ASSIGN_AREAS_SQL } from '@/db/migrations';
import { emitChange } from '@/db/bus';
import { reindexAllNotes } from '@/db/notes';

/** Order matters: parents before children (foreign keys). */
const TABLES = ['categories', 'goals', 'milestones', 'tasks', 'subtasks', 'events', 'habits', 'habit_logs', 'notes', 'checklist_items', 'documents', 'metric_logs'] as const;
/** Settings that belong to the device/purchase, never restored from a file. */
const DEVICE_SETTINGS = new Set(['isPro', 'seeded', 'lastBackupAt', 'avatarFile']);

export interface BackupFile {
  app: 'life-dashboard';
  schemaVersion: number;
  createdAt: number;
  tables: Record<string, Record<string, unknown>[]>;
  settings: { key: string; value: string }[];
}

export async function buildBackup(): Promise<BackupFile> {
  const db = await getDb();
  const tables: BackupFile['tables'] = {};
  for (const t of TABLES) tables[t] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t}`);
  const settings = (await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings')).filter(
    (s) => !DEVICE_SETTINGS.has(s.key),
  );
  return { app: 'life-dashboard', schemaVersion: SCHEMA_VERSION, createdAt: Date.now(), tables, settings };
}

export function summarize(b: BackupFile) {
  const n = (t: string) => b.tables[t]?.length ?? 0;
  return {
    tasks: n('tasks'),
    events: n('events'),
    habits: n('habits'),
    goals: n('goals'),
    notes: n('notes'),
    documents: n('documents'),
  };
}

export function validateBackup(data: unknown): BackupFile {
  const b = data as BackupFile;
  if (!b || typeof b !== 'object' || b.app !== 'life-dashboard' || typeof b.tables !== 'object') {
    throw new Error('This file is not a Life Dashboard backup.');
  }
  if (typeof b.schemaVersion !== 'number' || b.schemaVersion > SCHEMA_VERSION) {
    throw new Error('This backup was made by a newer version of the app. Please update the app first.');
  }
  for (const t of TABLES) {
    if (b.tables[t] !== undefined && !Array.isArray(b.tables[t])) throw new Error(`Backup is damaged (${t}).`);
  }
  return b;
}

/** Replace all data with the backup's contents, atomically. */
export async function restoreBackup(b: BackupFile) {
  const db = await getDb();
  // Only copy columns that exist in the current schema.
  const columns: Record<string, Set<string>> = {};
  for (const t of TABLES) {
    const info = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${t})`);
    columns[t] = new Set(info.map((c) => c.name));
  }
  await db.execAsync('PRAGMA foreign_keys = OFF');
  try {
    await db.withTransactionAsync(async () => {
      for (const t of [...TABLES].reverse()) await db.runAsync(`DELETE FROM ${t}`);
      for (const t of TABLES) {
        for (const row of b.tables[t] ?? []) {
          const keys = Object.keys(row).filter((k) => columns[t].has(k));
          if (!keys.length) continue;
          await db.runAsync(
            `INSERT INTO ${t} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
            keys.map((k) => row[k] as any),
          );
        }
      }
      if (b.schemaVersion < 3) await db.execAsync(ASSIGN_AREAS_SQL);
      for (const s of b.settings ?? []) {
        if (DEVICE_SETTINGS.has(s.key) || typeof s.value !== 'string') continue;
        await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [s.key, s.value]);
      }
    });
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON');
  }
  await reindexAllNotes();
  emitChange('all', 'tasks', 'events', 'habits', 'goals', 'notes', 'documents', 'categories', 'metrics', 'settings');
}

