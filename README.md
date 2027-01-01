# Life Dashboard

A calm, premium personal command center: Today dashboard, tasks, calendar, habits, goals, notes, important-date reminders and life statistics. Android-first, fully offline, built with **Expo SDK 58, React Native 0.88, TypeScript and SQLite**.

## Run it

```bash
npm install
npm run typecheck      # tsc --noEmit
npm test               # recurrence, habit streaks and data-layer tests (Node's built-in SQLite)

# Development build (needed for in-app purchases; everything else also runs in Expo Go)
npx eas build --profile development --platform android
npx expo start --dev-client
```

Release: `npx eas build --profile production --platform android` produces an `.aab` for Google Play.

## Pro (one-time purchase)

1. In Play Console → *Monetize → Products → In-app products*, create a **one-time, non-consumable** product with id `life_dashboard_pro` (see `src/lib/pro.ts`).
2. Upload a build to an internal testing track and add license testers.
3. The app buys with `expo-iap`, acknowledges the purchase, stores the entitlement locally and offers *Restore purchase*.
   For stronger protection against tampering, add server-side receipt verification before calling `grant()`.
4. Development builds show a *Developer: Pro unlocked* switch in Settings for testing Pro features. It is compiled out of release builds (`__DEV__`).

| Free | Pro |
| --- | --- |
| Tasks, calendar, notes, important-info reminders | Unlimited habits & goals (free: 3 each) |
| Standard dashboard (show/hide sections) | Reorder sections + Week, Focus, Streaks, Pinned-notes widgets |
| Weekly stats, monthly activity, goal progress | 30/90-day trends, per-habit & life-area analytics, weekday pattern |
| Midnight and Calm Sage themes, light/dark | 5 additional themes |
| Restore from backup | Create backups, CSV export |

## Architecture

```
app/                     expo-router screens (tabs: Today, Calendar, Tasks, Habits, More)
src/db/migrations.ts     versioned schema (PRAGMA user_version), indexes for every list query
src/db/*.ts              repositories (tasks, events, habits, goals, notes, documents, metrics, stats, settings)
src/db/bus.ts            change bus → useQuery re-runs affected screens/widgets
src/lib/recurrence.ts    recurrence engine (daily/weekly/monthly/yearly, interval, until/count, exceptions)
src/lib/habitSchedule.ts habit schedules, streaks, consistency, missed days
src/lib/notifications.ts reconcile-based local notification scheduler
src/lib/backupCore.ts    JSON backup / atomic restore;  backup.ts = share sheet, file picker, CSV
src/components/home/     home screen: side menu, stat tiles, timeline, week list, habit grid
src/features/            queries that combine several repositories (home, week list, life areas)
src/components/          UI kit, pickers, SVG charts, month grid
tests/                   unit + data-layer tests
```

**Data model for scale.** Calendar dates are `YYYY-MM-DD` text and instants are epoch ms, so range queries hit indexes directly. Recurring events are stored once and expanded on the fly (with fast-forward), so a daily event costs one row forever. Recurring tasks keep one "series" row that advances on completion; each completion is recorded as its own history row. Completed history is paginated. Notes use an FTS5 index (falls back to `LIKE` if unavailable). Add a migration to `MIGRATIONS` for any schema change; never edit a shipped one.

**Reliable reminders.** Instead of scheduling once at save time, `reconcileNotifications()` computes the desired reminders from the database (tasks, every event occurrence over 45 days, habits over 21 days, document reminders) and diffs them against what the OS has scheduled. It runs on launch, on return to foreground and after any data change, and stays under Android's alarm budget (max 300).

**Privacy.** Everything stays on the device. Important-info records hold only a name, type, date and reminder offsets; the editor warns if text looks like a document number.

## Not yet verified on a device

The code type-checks, bundles for Android (`expo export`), passes prebuild, and the data layer is covered by tests. It has not yet been run on a physical device or emulator, so a first pass on real hardware is the next step.
