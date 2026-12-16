/** File, share-sheet and picker side of backup (see backupCore for the data logic). */
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { getDb } from '@/db/client';
import { saveSettings } from '@/db/settings';
import { todayISO } from './dates';
import { BackupFile, buildBackup, summarize, validateBackup } from './backupCore';

export { restoreBackup, summarize } from './backupCore';
export type { BackupFile } from './backupCore';

/** Write a backup file and open the system share sheet (save to Drive, Files, email…). */
export async function exportBackup(): Promise<{ uri: string; summary: ReturnType<typeof summarize> }> {
  const backup = await buildBackup();
  const file = new File(Paths.cache, `life-dashboard-backup-${todayISO()}.json`);
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(backup));
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your Life Dashboard backup' });
  }
  await saveSettings({ lastBackupAt: Date.now() });
  return { uri: file.uri, summary: summarize(backup) };
}

/** Let the user pick a backup file and parse it (no changes made yet). */
export async function pickBackup(): Promise<BackupFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  const text = await new File(res.assets[0].uri).text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The selected file could not be read as a backup.');
  }
  return validateBackup(parsed);
}

// ---------- CSV export (Pro) ----------

function csvCell(v: unknown) {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function exportTasksCsv() {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT t.title, t.notes, t.priority, c.name AS category, t.due_date, t.due_time,
            CASE WHEN t.completed_at IS NULL THEN '' ELSE datetime(t.completed_at / 1000, 'unixepoch', 'localtime') END AS completed
     FROM tasks t LEFT JOIN categories c ON c.id = t.category_id ORDER BY t.due_date`,
  );
  const header = ['title', 'notes', 'priority', 'category', 'due_date', 'due_time', 'completed'];
  const csv = [header.join(','), ...rows.map((r) => header.map((h) => csvCell(r[h])).join(','))].join('\n');
  const file = new File(Paths.cache, `life-dashboard-tasks-${todayISO()}.csv`);
  if (file.exists) file.delete();
  file.create();
  await file.write(csv);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export tasks' });
}
