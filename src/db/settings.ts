import { getDb } from './client';
import { emitChange } from './bus';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface DashboardWidgetPref {
  id: WidgetId;
  visible: boolean;
}

export type WidgetId =
  | 'stats'
  | 'agenda'
  | 'thisweek'
  | 'habits'
  | 'goals'
  | 'banner'
  | 'progress'
  | 'tasks'
  | 'reminders'
  | 'summary'
  // Pro widgets
  | 'week'
  | 'notes'
  | 'focus'
  | 'streaks';

export interface Settings {
  onboarded: boolean;
  userName: string;
  themeMode: ThemeMode;
  palette: string;
  weekStartsOn: 0 | 1;
  use24h: boolean;
  notificationsEnabled: boolean;
  /** Reminder time for tasks/documents without a time, "HH:mm" */
  defaultReminderTime: string;
  /** Home sections in order. (Replaces the pre-redesign 'dashboard' key, which is ignored.) */
  homeLayout: DashboardWidgetPref[];
  /** Daily calorie target shown on the home screen; null until the user sets one. */
  calorieTarget: number | null;
  weightUnit: 'kg' | 'lb';
  /** File name of the profile photo inside the app's document folder. */
  avatarFile: string | null;
  isPro: boolean;
  tipsDismissed: string[];
  lastBackupAt: number | null;
}

/** Widgets only available with Pro. */
export const PRO_WIDGETS: WidgetId[] = ['week', 'notes', 'focus', 'streaks'];

export const DEFAULT_DASHBOARD: DashboardWidgetPref[] = [
  { id: 'stats', visible: true },
  { id: 'agenda', visible: true },
  { id: 'thisweek', visible: true },
  { id: 'habits', visible: true },
  { id: 'goals', visible: true },
  { id: 'banner', visible: true },
  { id: 'progress', visible: false },
  { id: 'tasks', visible: false },
  { id: 'reminders', visible: false },
  { id: 'summary', visible: false },
  { id: 'week', visible: false },
  { id: 'notes', visible: false },
  { id: 'focus', visible: false },
  { id: 'streaks', visible: false },
];

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  userName: '',
  themeMode: 'dark',
  palette: 'midnight',
  weekStartsOn: 1,
  use24h: false,
  notificationsEnabled: true,
  defaultReminderTime: '09:00',
  homeLayout: DEFAULT_DASHBOARD,
  calorieTarget: null,
  weightUnit: 'kg',
  avatarFile: null,
  isPro: false,
  tipsDismissed: [],
  lastBackupAt: null,
};

/** Merge stored layout with the current widget catalogue so new widgets show up after updates. */
function normaliseDashboard(stored: DashboardWidgetPref[] | undefined): DashboardWidgetPref[] {
  if (!Array.isArray(stored)) return DEFAULT_DASHBOARD;
  const known = new Set(DEFAULT_DASHBOARD.map((w) => w.id));
  const out = stored.filter((w) => known.has(w.id));
  for (const w of DEFAULT_DASHBOARD) if (!out.find((o) => o.id === w.id)) out.push(w);
  return out;
}

export async function loadSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  const s: any = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if (!(r.key in DEFAULT_SETTINGS)) continue;
    try {
      s[r.key] = JSON.parse(r.value);
    } catch {}
  }
  s.homeLayout = normaliseDashboard(s.homeLayout);
  return s as Settings;
}

export async function saveSettings(patch: Partial<Settings>) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const [k, v] of Object.entries(patch)) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [k, JSON.stringify(v)]);
    }
  });
  emitChange('settings');
}
