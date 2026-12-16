/**
 * Local notification scheduler.
 *
 * Instead of scheduling a notification at the moment an item is saved (and
 * risking drift when items change, recur or are deleted), the app keeps a
 * *desired* set of reminders computed from the database and reconciles the
 * OS schedule against it: missing reminders are added, stale ones removed.
 * Reconcile runs on launch, when the app returns to the foreground, and
 * (debounced) after any data change. Recurring items are expanded over a
 * rolling window, so reminders keep flowing as long as the app is opened
 * occasionally, and the OS alarm budget (≈500 on Android) is never exceeded.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getDb } from '@/db/client';
import { subscribe } from '@/db/bus';
import { listOccurrences } from '@/db/events';
import { listDocuments, parseRemindDays, kindMeta } from '@/db/documents';
import { loadSettings } from '@/db/settings';
import type { Habit, HabitLog, Task } from '@/db/types';
import { addDays, combineDateTime, formatShortDate, formatTime, timeOf, todayISO } from './dates';
import { isScheduledOn, parseSchedule } from './habitSchedule';

const CHANNEL_ID = 'reminders';
const WINDOW_DAYS = 45;
const HABIT_WINDOW_DAYS = 21;
const MAX_SCHEDULED = 300;
const PREFIX = 'ld:';

interface Desired {
  id: string;
  at: number;
  title: string;
  body: string;
  url: string;
}

export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Reminders',
    description: 'Task, event, habit and document reminders',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
    lightColor: '#5B7B6F',
  });
}

export async function getPermissionStatus() {
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const r = await Notifications.requestPermissionsAsync();
  return r.granted;
}

async function computeDesired(): Promise<Desired[]> {
  const settings = await loadSettings();
  if (!settings.notificationsEnabled) return [];
  const db = await getDb();
  const nowMs = Date.now();
  const today = todayISO();
  const horizon = addDays(today, WINDOW_DAYS);
  const horizonMs = combineDateTime(horizon, '23:59');
  const fmt = (t: string | null) => formatTime(t, settings.use24h);
  const out: Desired[] = [];

  // Tasks: the current (next) instance of each open task with a reminder.
  const tasks = await db.getAllAsync<Task>(
    `SELECT * FROM tasks WHERE completed_at IS NULL AND reminder_offset IS NOT NULL AND due_date IS NOT NULL AND due_date <= ?`,
    [horizon],
  );
  for (const t of tasks) {
    const base = combineDateTime(t.due_date!, t.due_time ?? settings.defaultReminderTime);
    const at = base - (t.reminder_offset ?? 0) * 60000;
    if (at <= nowMs) continue;
    out.push({
      id: `${PREFIX}task:${t.id}:${t.due_date}`,
      at,
      title: t.title,
      body: t.due_time ? `Due ${t.due_date === today ? 'today' : formatShortDate(t.due_date!)} at ${fmt(t.due_time)}` : `Due ${formatShortDate(t.due_date!)}`,
      url: `/task/${t.id}`,
    });
  }

  // Events: every occurrence in the window.
  const occ = await listOccurrences(today, horizon);
  for (const o of occ) {
    if (o.event.reminder_offset == null) continue;
    const base = o.event.all_day ? combineDateTime(o.date, settings.defaultReminderTime) : o.start;
    const at = base - o.event.reminder_offset * 60000;
    if (at <= nowMs || at > horizonMs) continue;
    const when = o.event.all_day ? 'All day' : fmt(timeOf(o.start));
    out.push({
      id: `${PREFIX}event:${o.event.id}:${o.date}`,
      at,
      title: o.event.title,
      body: `${o.date === today ? 'Today' : formatShortDate(o.date)} · ${when}${o.event.location ? ` · ${o.event.location}` : ''}`,
      url: `/event/${o.event.id}?date=${o.date}`,
    });
  }

  // Habits: each scheduled day in a shorter window, skipping days already logged.
  const habits = await db.getAllAsync<Habit>('SELECT * FROM habits WHERE archived = 0 AND reminder_time IS NOT NULL');
  if (habits.length) {
    const logs = await db.getAllAsync<HabitLog>('SELECT habit_id, date FROM habit_logs WHERE date >= ?', [today]);
    const logged = new Set(logs.map((l) => `${l.habit_id}:${l.date}`));
    for (const h of habits) {
      const sched = parseSchedule(h.schedule);
      for (let i = 0; i <= HABIT_WINDOW_DAYS; i++) {
        const d = addDays(today, i);
        if (!isScheduledOn(sched, h.start_date, d) || logged.has(`${h.id}:${d}`)) continue;
        const at = combineDateTime(d, h.reminder_time);
        if (at <= nowMs) continue;
        out.push({ id: `${PREFIX}habit:${h.id}:${d}`, at, title: h.name, body: h.description || 'Time for your habit', url: `/habit/${h.id}` });
      }
    }
  }

  // Important information: N days before, and on the day.
  const docs = await listDocuments();
  for (const d of docs) {
    const offsets = new Set([...parseRemindDays(d), 0]);
    for (const off of offsets) {
      const day = addDays(d.next, -off);
      if (day > horizon) continue;
      const at = combineDateTime(day, settings.defaultReminderTime);
      if (at <= nowMs) continue;
      const meta = kindMeta(d.kind);
      out.push({
        id: `${PREFIX}doc:${d.id}:${day}`,
        at,
        title: off === 0 ? `${d.title}: today` : `${d.title} in ${off} day${off === 1 ? '' : 's'}`,
        body: `${meta.dateLabel} ${formatShortDate(d.next, true)}`,
        url: `/documents/${d.id}`,
      });
    }
  }

  out.sort((a, b) => a.at - b.at);
  return out.slice(0, MAX_SCHEDULED);
}

let running: Promise<void> | null = null;
let again = false;

/** Bring the OS schedule in line with the database. Safe to call often. */
export async function reconcileNotifications(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      const perm = await Notifications.getPermissionsAsync();
      if (!perm.granted) return;
      await ensureChannel();
      const desired = await computeDesired();
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      const want = new Map(desired.map((d) => [d.id, d]));
      const have = new Map<string, number | null>();
      for (const s of scheduled) {
        if (!s.identifier.startsWith(PREFIX)) continue;
        have.set(s.identifier, (s.content.data as any)?.at ?? null);
      }
      for (const [id, at] of have) {
        const w = want.get(id);
        if (!w || w.at !== at) {
          await Notifications.cancelScheduledNotificationAsync(id);
          have.delete(id);
        }
      }
      for (const d of desired) {
        if (have.has(d.id)) continue;
        await Notifications.scheduleNotificationAsync({
          identifier: d.id,
          content: { title: d.title, body: d.body, data: { url: d.url, at: d.at } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: d.at, channelId: CHANNEL_ID },
        });
      }
    } catch (e) {
      console.warn('Notification reconcile failed', e);
    } finally {
      running = null;
      if (again) {
        again = false;
        reconcileNotifications();
      }
    }
  })();
  return running;
}

export async function cancelAllReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const s of scheduled) if (s.identifier.startsWith(PREFIX)) await Notifications.cancelScheduledNotificationAsync(s.identifier);
}

export async function sendTestNotification() {
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Life Dashboard', body: 'Notifications are working.', data: { url: '/' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, channelId: CHANNEL_ID },
  });
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Start listening to data changes and reconcile (debounced). Returns an unsubscribe. */
export function startAutoReconcile() {
  return subscribe((topics) => {
    const relevant = ['tasks', 'events', 'habits', 'documents', 'settings', 'all'];
    if (![...topics].some((t) => relevant.includes(t))) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => reconcileNotifications(), 1200);
  });
}
