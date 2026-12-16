import type { DB } from './client';

export const DEFAULT_CATEGORIES: { name: string; color: string; icon: string }[] = [
  { name: 'Personal', color: '#7C9A8E', icon: 'person' },
  { name: 'Work', color: '#6B83A6', icon: 'briefcase' },
  { name: 'Health', color: '#5FA38A', icon: 'heart' },
  { name: 'Finance', color: '#C9A15A', icon: 'wallet' },
  { name: 'Home', color: '#C27E6A', icon: 'home' },
  { name: 'Learning', color: '#9583B8', icon: 'school' },
  { name: 'Family', color: '#C98A9E', icon: 'people' },
];

export async function seedDefaults(db: DB) {
  const seeded = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'seeded'");
  if (seeded) return;
  await db.withTransactionAsync(async () => {
    const count = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
    if ((count?.n ?? 0) === 0) {
      let sort = 0;
      for (const c of DEFAULT_CATEGORIES) {
        await db.runAsync('INSERT INTO categories (name, color, icon, sort, created_at) VALUES (?, ?, ?, ?, ?)', [
          c.name,
          c.color,
          c.icon,
          sort++,
          Date.now(),
        ]);
      }
    }
    await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('seeded', '1')");
  });
}
