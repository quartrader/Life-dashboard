import { getDb, now } from './client';
import { emitChange } from './bus';
import type { DocumentKind, DocumentRecord } from './types';
import { ISODate, addMonths, diffDays, parseISODate, todayISO } from '@/lib/dates';

export interface DocumentInput {
  title: string;
  kind: DocumentKind;
  date: ISODate;
  repeats_yearly: boolean;
  remind_days: number[];
  notes?: string | null;
}

export const DOCUMENT_KINDS: { kind: DocumentKind; label: string; icon: string; dateLabel: string; yearly: boolean; remind: number[] }[] = [
  { kind: 'passport', label: 'Passport', icon: 'airplane', dateLabel: 'Expires on', yearly: false, remind: [180, 90, 30] },
  { kind: 'id', label: 'ID card', icon: 'card', dateLabel: 'Expires on', yearly: false, remind: [90, 30] },
  { kind: 'license', label: "Driver's licence", icon: 'car', dateLabel: 'Expires on', yearly: false, remind: [90, 30] },
  { kind: 'warranty', label: 'Warranty', icon: 'shield-checkmark', dateLabel: 'Warranty ends', yearly: false, remind: [30, 7] },
  { kind: 'insurance', label: 'Insurance', icon: 'umbrella', dateLabel: 'Renews on', yearly: true, remind: [30, 7] },
  { kind: 'subscription', label: 'Subscription', icon: 'repeat', dateLabel: 'Renews on', yearly: false, remind: [7, 1] },
  { kind: 'important_date', label: 'Important date', icon: 'gift', dateLabel: 'Date', yearly: true, remind: [7, 1] },
  { kind: 'custom', label: 'Custom reminder', icon: 'bookmark', dateLabel: 'Date', yearly: false, remind: [7] },
];

export function kindMeta(kind: DocumentKind) {
  return DOCUMENT_KINDS.find((k) => k.kind === kind) ?? DOCUMENT_KINDS[DOCUMENT_KINDS.length - 1];
}

export function parseRemindDays(d: DocumentRecord): number[] {
  try {
    const v = JSON.parse(d.remind_days);
    return Array.isArray(v) ? v.filter((n) => typeof n === 'number' && n >= 0) : [];
  } catch {
    return [];
  }
}

/** The next relevant date: the date itself, or the next anniversary for yearly records. */
export function nextDocumentDate(d: DocumentRecord, today = todayISO()): ISODate {
  if (!d.repeats_yearly) return d.date;
  const start = parseISODate(d.date);
  const years = parseISODate(today).getFullYear() - start.getFullYear();
  let cand = addMonths(d.date, Math.max(0, years) * 12, start.getDate());
  if (cand < today) cand = addMonths(d.date, (Math.max(0, years) + 1) * 12, start.getDate());
  return cand;
}

export interface DocumentWithStatus extends DocumentRecord {
  next: ISODate;
  daysLeft: number;
  status: 'expired' | 'soon' | 'ok';
}

export function withStatus(d: DocumentRecord, today = todayISO()): DocumentWithStatus {
  const next = nextDocumentDate(d, today);
  const daysLeft = diffDays(today, next);
  const maxRemind = Math.max(30, ...parseRemindDays(d));
  return { ...d, next, daysLeft, status: daysLeft < 0 ? 'expired' : daysLeft <= maxRemind ? 'soon' : 'ok' };
}

export async function listDocuments() {
  const db = await getDb();
  const rows = await db.getAllAsync<DocumentRecord>('SELECT * FROM documents');
  const today = todayISO();
  return rows.map((r) => withStatus(r, today)).sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Records needing attention within `days` (including expired). */
export async function listUpcomingDocuments(days = 30) {
  const all = await listDocuments();
  return all.filter((d) => d.daysLeft <= days);
}

export async function getDocument(id: number) {
  const db = await getDb();
  return db.getFirstAsync<DocumentRecord>('SELECT * FROM documents WHERE id = ?', [id]);
}

export async function createDocument(input: DocumentInput) {
  const db = await getDb();
  const r = await db.runAsync(
    'INSERT INTO documents (title, kind, date, repeats_yearly, remind_days, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [input.title.trim(), input.kind, input.date, input.repeats_yearly ? 1 : 0, JSON.stringify(input.remind_days), input.notes ?? null, now(), now()],
  );
  emitChange('documents');
  return r.lastInsertRowId;
}

export async function updateDocument(id: number, input: DocumentInput) {
  const db = await getDb();
  await db.runAsync(
    'UPDATE documents SET title = ?, kind = ?, date = ?, repeats_yearly = ?, remind_days = ?, notes = ?, updated_at = ? WHERE id = ?',
    [input.title.trim(), input.kind, input.date, input.repeats_yearly ? 1 : 0, JSON.stringify(input.remind_days), input.notes ?? null, now(), id],
  );
  emitChange('documents');
}

export async function deleteDocument(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM documents WHERE id = ?', [id]);
  emitChange('documents');
}
