import { getDb, now } from './client';
import { emitChange } from './bus';
import type { Category } from './types';

/** Side-menu order on the home screen. */
export const AREA_SLUGS = ['family', 'work', 'selfcare', 'trips', 'home', 'money'];

export async function listCategories() {
  const db = await getDb();
  return db.getAllAsync<Category>('SELECT id, name, color, icon, sort, slug FROM categories ORDER BY sort, id');
}

export async function createCategory(name: string, color: string, icon = 'pricetag') {
  const db = await getDb();
  const max = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(sort) AS m FROM categories');
  const r = await db.runAsync('INSERT INTO categories (name, color, icon, sort, created_at) VALUES (?, ?, ?, ?, ?)', [
    name.trim(),
    color,
    icon,
    (max?.m ?? 0) + 1,
    now(),
  ]);
  emitChange('categories');
  return r.lastInsertRowId;
}

export async function updateCategory(id: number, name: string, color: string, icon: string) {
  const db = await getDb();
  await db.runAsync('UPDATE categories SET name = ?, color = ?, icon = ? WHERE id = ?', [name.trim(), color, icon, id]);
  emitChange('categories', 'all');
}

export async function deleteCategory(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM categories WHERE id = ?', [id]);
  emitChange('categories', 'all');
}

export async function categoryUsage(id: number) {
  const db = await getDb();
  const r = await db.getFirstAsync<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM tasks WHERE category_id = ?) + (SELECT COUNT(*) FROM events WHERE category_id = ?)
          + (SELECT COUNT(*) FROM notes WHERE category_id = ?) + (SELECT COUNT(*) FROM habits WHERE category_id = ?)
          + (SELECT COUNT(*) FROM goals WHERE category_id = ?) AS n`,
    [id, id, id, id, id],
  );
  return r?.n ?? 0;
}
