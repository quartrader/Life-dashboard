/**
 * Versioned schema migrations, tracked with PRAGMA user_version.
 * Never edit a shipped migration: append a new one instead.
 *
 * Conventions
 *  - Calendar dates are TEXT 'YYYY-MM-DD'; instants are INTEGER epoch ms.
 *  - Booleans are INTEGER 0/1.
 *  - Recurrence / schedules are JSON TEXT (see src/lib/recurrence.ts, habitSchedule.ts).
 *  - Every list screen query is backed by an index.
 */
export interface Migration {
  version: number;
  name: string;
  sql: string;
  /** Optional migrations may fail (e.g. FTS5 missing in a runtime); the app falls back gracefully. */
  optional?: boolean;
}

/**
 * Gives pre-v3 categories their side-menu slot. Only default names are matched,
 * so areas the user renamed stay theirs. No-op on an empty table (fresh
 * installs are seeded with slugs). Also run after restoring a pre-v3 backup.
 */
export const ASSIGN_AREAS_SQL = `
UPDATE categories SET slug = 'family' WHERE slug IS NULL AND id = (SELECT MIN(id) FROM categories WHERE name = 'Family');
UPDATE categories SET slug = 'work' WHERE slug IS NULL AND id = (SELECT MIN(id) FROM categories WHERE name = 'Work');
UPDATE categories SET slug = 'home' WHERE slug IS NULL AND id = (SELECT MIN(id) FROM categories WHERE name = 'Home');
UPDATE categories SET slug = 'selfcare', name = 'Self-care' WHERE slug IS NULL AND id = (SELECT MIN(id) FROM categories WHERE name IN ('Self-care','Health'));
UPDATE categories SET slug = 'money', name = 'Money' WHERE slug IS NULL AND id = (SELECT MIN(id) FROM categories WHERE name IN ('Money','Finance'));
UPDATE categories SET slug = 'trips' WHERE slug IS NULL AND id = (SELECT MIN(id) FROM categories WHERE name = 'Trips');
INSERT INTO categories (name, color, icon, sort, created_at, slug)
  SELECT 'Trips', '#5FA8B8', 'airplane', MAX(sort) + 1, CAST(strftime('%s','now') AS INTEGER) * 1000, 'trips'
  FROM categories HAVING COUNT(*) > 0 AND SUM(CASE WHEN slug = 'trips' THEN 1 ELSE 0 END) = 0;
`;

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial schema',
    sql: `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'pricetag',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  horizon TEXT NOT NULL DEFAULT 'short' CHECK (horizon IN ('short','long')),
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  target_date TEXT,
  progress_mode TEXT NOT NULL DEFAULT 'milestones' CHECK (progress_mode IN ('milestones','tasks','manual')),
  manual_progress REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','archived')),
  completed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_goals_status ON goals(status, target_date);

CREATE TABLE IF NOT EXISTS milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  due_date TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  completed_at INTEGER,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_milestones_goal ON milestones(goal_id, sort);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  notes TEXT,
  priority INTEGER NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 3),
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  goal_id INTEGER REFERENCES goals(id) ON DELETE SET NULL,
  due_date TEXT,
  due_time TEXT,
  reminder_offset INTEGER,
  recurrence TEXT,
  series_id INTEGER,
  completed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_open_due ON tasks(completed_at, due_date, priority);
CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(completed_at) WHERE completed_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_category ON tasks(category_id);
CREATE INDEX IF NOT EXISTS idx_tasks_goal ON tasks(goal_id);
CREATE INDEX IF NOT EXISTS idx_tasks_series ON tasks(series_id);

CREATE TABLE IF NOT EXISTS subtasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(task_id, sort);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  notes TEXT,
  location TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL,
  all_day INTEGER NOT NULL DEFAULT 0,
  recurrence TEXT,
  exdates TEXT NOT NULL DEFAULT '[]',
  reminder_offset INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_start ON events(start_at);
CREATE INDEX IF NOT EXISTS idx_events_end ON events(end_at);
CREATE INDEX IF NOT EXISTS idx_events_recurring ON events(start_at) WHERE recurrence IS NOT NULL;

CREATE TABLE IF NOT EXISTS habits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT NOT NULL DEFAULT 'leaf',
  color TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  goal_id INTEGER REFERENCES goals(id) ON DELETE SET NULL,
  schedule TEXT NOT NULL DEFAULT '{"type":"daily"}',
  start_date TEXT NOT NULL,
  reminder_time TEXT,
  archived INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_habits_active ON habits(archived, sort);
CREATE INDEX IF NOT EXISTS idx_habits_goal ON habits(goal_id);

CREATE TABLE IF NOT EXISTS habit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'done' CHECK (status IN ('done','skipped')),
  note TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (habit_id, date)
);
CREATE INDEX IF NOT EXISTS idx_habit_logs_date ON habit_logs(date);

CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  is_checklist INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0,
  favorite INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notes_list ON notes(pinned DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_notes_category ON notes(category_id);

CREATE TABLE IF NOT EXISTS checklist_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_checklist_note ON checklist_items(note_id, sort);

-- Important information: reminder records only. Deliberately no fields for
-- document numbers or other identifiers.
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'custom' CHECK (kind IN ('passport','id','license','warranty','insurance','subscription','important_date','custom')),
  date TEXT NOT NULL,
  repeats_yearly INTEGER NOT NULL DEFAULT 0,
  remind_days TEXT NOT NULL DEFAULT '[30,7]',
  notes TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_documents_date ON documents(date);
`,
  },
  {
    version: 2,
    name: 'notes full-text search',
    optional: true,
    // rowid mirrors notes.id; maintained by the notes repository on every write.
    sql: `
CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(title, body, items, tokenize='unicode61 remove_diacritics 2');
`,
  },
  {
    version: 3,
    name: 'home screen: body metrics and side-menu areas',
    // value units: steps = count, screen = minutes, weight = kg, calories = kcal.
    sql: `
CREATE TABLE IF NOT EXISTS metric_logs (
  metric TEXT NOT NULL CHECK (metric IN ('steps','screen','weight','calories')),
  date TEXT NOT NULL,
  value REAL NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (metric, date)
);
ALTER TABLE categories ADD COLUMN slug TEXT;
${ASSIGN_AREAS_SQL}
`,
  },
];

export const LATEST_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;
