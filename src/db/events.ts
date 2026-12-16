import { getDb, now } from './client';
import { emitChange } from './bus';
import type { EventOccurrence, EventRow } from './types';
import { ISODate, addDays, combineDateTime, dateOf, diffDays, parseISODate, timeOf } from '@/lib/dates';
import { occurrencesBetween, parseRecurrence } from '@/lib/recurrence';

export interface EventInput {
  title: string;
  notes?: string | null;
  location?: string | null;
  category_id?: number | null;
  start_at: number;
  end_at: number;
  all_day: boolean;
  recurrence?: string | null;
  reminder_offset?: number | null;
}

export function parseExdates(e: EventRow): string[] {
  try {
    const v = JSON.parse(e.exdates || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Expand a single event row into concrete occurrences within [from, to]. */
export function expandEvent(e: EventRow, from: ISODate, to: ISODate): EventOccurrence[] {
  const startDate = dateOf(e.start_at);
  const duration = Math.max(0, e.end_at - e.start_at);
  const spanDays = Math.max(0, diffDays(startDate, dateOf(e.end_at)));
  const rule = parseRecurrence(e.recurrence);
  const dates = occurrencesBetween(startDate, rule, addDays(from, -spanDays), to, parseExdates(e));
  return dates.map((date) => {
    const start = e.all_day ? parseISODate(date).getTime() : combineDateTime(date, timeOf(e.start_at));
    return { event: e, date, start, end: start + duration };
  });
}

/** All occurrences overlapping [from, to], sorted by start. */
export async function listOccurrences(from: ISODate, to: ISODate): Promise<EventOccurrence[]> {
  const db = await getDb();
  const fromMs = parseISODate(from).getTime();
  const toMs = parseISODate(addDays(to, 1)).getTime();
  const single = await db.getAllAsync<EventRow>(
    'SELECT * FROM events WHERE recurrence IS NULL AND start_at < ? AND end_at >= ?',
    [toMs, fromMs],
  );
  const recurring = await db.getAllAsync<EventRow>('SELECT * FROM events WHERE recurrence IS NOT NULL AND start_at < ?', [toMs]);
  const out: EventOccurrence[] = [];
  for (const e of single) out.push({ event: e, date: dateOf(e.start_at), start: e.start_at, end: e.end_at });
  for (const e of recurring) out.push(...expandEvent(e, from, to));
  return out
    .filter((o) => o.start < toMs && Math.max(o.end, o.start + 1) > fromMs)
    .sort((a, b) => b.event.all_day - a.event.all_day || a.start - b.start);
}

/** Occurrences touching a given day. */
export async function listOccurrencesOn(date: ISODate) {
  return listOccurrences(date, date);
}

export async function getEvent(id: number) {
  const db = await getDb();
  return db.getFirstAsync<EventRow>('SELECT * FROM events WHERE id = ?', [id]);
}

export async function createEvent(input: EventInput) {
  const db = await getDb();
  const r = await db.runAsync(
    `INSERT INTO events (title, notes, location, category_id, start_at, end_at, all_day, recurrence, reminder_offset, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.title.trim(),
      input.notes ?? null,
      input.location ?? null,
      input.category_id ?? null,
      input.start_at,
      Math.max(input.end_at, input.start_at),
      input.all_day ? 1 : 0,
      input.recurrence ?? null,
      input.reminder_offset ?? null,
      now(),
      now(),
    ],
  );
  emitChange('events');
  return r.lastInsertRowId;
}

export async function updateEvent(id: number, input: EventInput) {
  const db = await getDb();
  await db.runAsync(
    `UPDATE events SET title = ?, notes = ?, location = ?, category_id = ?, start_at = ?, end_at = ?, all_day = ?,
       recurrence = ?, reminder_offset = ?, updated_at = ? WHERE id = ?`,
    [
      input.title.trim(),
      input.notes ?? null,
      input.location ?? null,
      input.category_id ?? null,
      input.start_at,
      Math.max(input.end_at, input.start_at),
      input.all_day ? 1 : 0,
      input.recurrence ?? null,
      input.reminder_offset ?? null,
      now(),
      id,
    ],
  );
  emitChange('events');
}

export async function deleteEvent(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM events WHERE id = ?', [id]);
  emitChange('events');
}

/** Remove a single occurrence of a recurring event. */
export async function skipOccurrence(id: number, date: ISODate) {
  const db = await getDb();
  const e = await getEvent(id);
  if (!e) return;
  const ex = new Set(parseExdates(e));
  ex.add(date);
  await db.runAsync('UPDATE events SET exdates = ?, updated_at = ? WHERE id = ?', [JSON.stringify([...ex]), now(), id]);
  emitChange('events');
}

/** End a recurring series before the given date ("this and following"). */
export async function endSeriesBefore(id: number, date: ISODate) {
  const db = await getDb();
  const e = await getEvent(id);
  if (!e) return;
  const rule = parseRecurrence(e.recurrence);
  if (!rule) return;
  if (date <= dateOf(e.start_at)) return deleteEvent(id);
  rule.until = addDays(date, -1);
  rule.count = null;
  await db.runAsync('UPDATE events SET recurrence = ?, updated_at = ? WHERE id = ?', [JSON.stringify(rule), now(), id]);
  emitChange('events');
}
