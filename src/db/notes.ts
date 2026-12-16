import { getDb, isFtsAvailable, now } from './client';
import { emitChange } from './bus';
import type { ChecklistItem, Note } from './types';

export interface NoteInput {
  title: string;
  body: string;
  category_id?: number | null;
  is_checklist: boolean;
  pinned?: boolean;
  favorite?: boolean;
  items?: { id?: number; text: string; done: boolean }[];
}

const NOTE_SELECT = `
SELECT n.*,
  (SELECT COUNT(*) FROM checklist_items c WHERE c.note_id = n.id) AS item_total,
  (SELECT COUNT(*) FROM checklist_items c WHERE c.note_id = n.id AND c.done = 1) AS item_done
FROM notes n`;

export type NoteFilter = 'all' | 'pinned' | 'favorites' | 'checklists';

/** Turn free text into a safe FTS5 prefix query: "gro mil" → "gro"* "mil"* */
function ftsQuery(q: string) {
  return q
    .split(/\s+/)
    .map((t) => t.replace(/["*^():]/g, ''))
    .filter(Boolean)
    .map((t) => `"${t}"*`)
    .join(' ');
}

export async function listNotes(filter: NoteFilter = 'all', opts: { categoryId?: number | null; search?: string } = {}) {
  const db = await getDb();
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filter === 'pinned') where.push('n.pinned = 1');
  if (filter === 'favorites') where.push('n.favorite = 1');
  if (filter === 'checklists') where.push('n.is_checklist = 1');
  if (opts.categoryId) {
    where.push('n.category_id = ?');
    params.push(opts.categoryId);
  }
  const q = opts.search?.trim();
  if (q) {
    const fq = ftsQuery(q);
    if (isFtsAvailable() && fq) {
      where.push('n.id IN (SELECT rowid FROM notes_fts WHERE notes_fts MATCH ?)');
      params.push(fq);
    } else {
      where.push(`(n.title LIKE ? OR n.body LIKE ? OR EXISTS (SELECT 1 FROM checklist_items c WHERE c.note_id = n.id AND c.text LIKE ?))`);
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
  }
  return db.getAllAsync<Note>(
    `${NOTE_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY n.pinned DESC, n.updated_at DESC`,
    params,
  );
}

export async function getNote(id: number) {
  const db = await getDb();
  const note = await db.getFirstAsync<Note>(`${NOTE_SELECT} WHERE n.id = ?`, [id]);
  const items = await db.getAllAsync<ChecklistItem>('SELECT * FROM checklist_items WHERE note_id = ? ORDER BY sort, id', [id]);
  return note ? { note, items } : null;
}

async function indexNote(id: number) {
  if (!isFtsAvailable()) return;
  const db = await getDb();
  const n = await db.getFirstAsync<Note>('SELECT * FROM notes WHERE id = ?', [id]);
  await db.runAsync('DELETE FROM notes_fts WHERE rowid = ?', [id]);
  if (!n) return;
  const items = await db.getAllAsync<{ text: string }>('SELECT text FROM checklist_items WHERE note_id = ?', [id]);
  await db.runAsync('INSERT INTO notes_fts (rowid, title, body, items) VALUES (?, ?, ?, ?)', [
    id,
    n.title,
    n.body,
    items.map((i) => i.text).join('\n'),
  ]);
}

/** Rebuild the full-text index (after restore). */
export async function reindexAllNotes() {
  if (!isFtsAvailable()) return;
  const db = await getDb();
  await db.execAsync('DELETE FROM notes_fts');
  await db.execAsync(`
    INSERT INTO notes_fts (rowid, title, body, items)
    SELECT n.id, n.title, n.body, COALESCE((SELECT group_concat(c.text, char(10)) FROM checklist_items c WHERE c.note_id = n.id), '')
    FROM notes n`);
}

async function writeItems(noteId: number, items: NoteInput['items']) {
  if (!items) return;
  const db = await getDb();
  const keep = items.filter((i) => i.id).map((i) => i.id!) as number[];
  await db.runAsync(
    `DELETE FROM checklist_items WHERE note_id = ? ${keep.length ? `AND id NOT IN (${keep.map(() => '?').join(',')})` : ''}`,
    [noteId, ...keep],
  );
  let sort = 0;
  for (const i of items) {
    if (!i.text.trim()) continue;
    if (i.id) await db.runAsync('UPDATE checklist_items SET text = ?, done = ?, sort = ? WHERE id = ?', [i.text.trim(), i.done ? 1 : 0, sort++, i.id]);
    else await db.runAsync('INSERT INTO checklist_items (note_id, text, done, sort) VALUES (?, ?, ?, ?)', [noteId, i.text.trim(), i.done ? 1 : 0, sort++]);
  }
}

export async function createNote(input: NoteInput) {
  const db = await getDb();
  let id = 0;
  await db.withTransactionAsync(async () => {
    const r = await db.runAsync(
      `INSERT INTO notes (title, body, category_id, is_checklist, pinned, favorite, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [input.title.trim(), input.body, input.category_id ?? null, input.is_checklist ? 1 : 0, input.pinned ? 1 : 0, input.favorite ? 1 : 0, now(), now()],
    );
    id = r.lastInsertRowId;
    await writeItems(id, input.items);
    await indexNote(id);
  });
  emitChange('notes');
  return id;
}

export async function updateNote(id: number, input: NoteInput) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE notes SET title = ?, body = ?, category_id = ?, is_checklist = ?, pinned = ?, favorite = ?, updated_at = ? WHERE id = ?`,
      [input.title.trim(), input.body, input.category_id ?? null, input.is_checklist ? 1 : 0, input.pinned ? 1 : 0, input.favorite ? 1 : 0, now(), id],
    );
    await writeItems(id, input.items);
    await indexNote(id);
  });
  emitChange('notes');
}

export async function setNoteFlag(id: number, flag: 'pinned' | 'favorite', value: boolean) {
  const db = await getDb();
  await db.runAsync(`UPDATE notes SET ${flag === 'pinned' ? 'pinned' : 'favorite'} = ? WHERE id = ?`, [value ? 1 : 0, id]);
  emitChange('notes');
}

export async function toggleChecklistItem(id: number, done: boolean) {
  const db = await getDb();
  await db.runAsync('UPDATE checklist_items SET done = ? WHERE id = ?', [done ? 1 : 0, id]);
  await db.runAsync('UPDATE notes SET updated_at = ? WHERE id = (SELECT note_id FROM checklist_items WHERE id = ?)', [now(), id]);
  emitChange('notes');
}

export async function deleteNote(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM notes WHERE id = ?', [id]);
  if (isFtsAvailable()) await db.runAsync('DELETE FROM notes_fts WHERE rowid = ?', [id]);
  emitChange('notes');
}
