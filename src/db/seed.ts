import type { DB } from './client';

export const DEFAULT_CATEGORIES: { name: string; color: string; icon: string; slug?: string }[] = [
  { name: 'Personal', color: '#7C9A8E', icon: 'person' },
  { name: 'Work', color: '#6B83A6', icon: 'briefcase', slug: 'work' },
  { name: 'Self-care', color: '#5FA38A', icon: 'heart', slug: 'selfcare' },
  { name: 'Money', color: '#C9A15A', icon: 'wallet', slug: 'money' },
  { name: 'Home', color: '#C27E6A', icon: 'home', slug: 'home' },
  { name: 'Learning', color: '#9583B8', icon: 'school' },
  { name: 'Family', color: '#C98A9E', icon: 'people', slug: 'family' },
  { name: 'Trips', color: '#5FA8B8', icon: 'airplane', slug: 'trips' },
];

export async function seedDefaults(db: DB) {
  const seeded = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'seeded'");
  if (seeded) return;
  await db.withTransactionAsync(async () => {
    const count = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
    if ((count?.n ?? 0) === 0) {
      let sort = 0;
      for (const c of DEFAULT_CATEGORIES) {
        await db.runAsync('INSERT INTO categories (name, color, icon, sort, created_at, slug) VALUES (?, ?, ?, ?, ?, ?)', [
          c.name,
          c.color,
          c.icon,
          sort++,
          Date.now(),
          c.slug ?? null,
        ]);
      }
    }
    await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('seeded', '1')");
  });
}
