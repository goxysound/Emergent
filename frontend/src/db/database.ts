/**
 * Local SQLite database — singleton.
 * Mirrors backend collections so the app works offline-first for all roles.
 *
 * Native target (iOS/Android). For web, see database.web.ts (no-op).
 */
import * as SQLite from 'expo-sqlite';

const DB_NAME = 'gox_local.db';
export const IS_NATIVE = true;

let _db: SQLite.SQLiteDatabase | null = null;

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  sku TEXT,
  name TEXT,
  category TEXT,
  price REAL,
  stock INTEGER,
  image_url TEXT,
  description TEXT,
  catalog_ids TEXT,    -- json array
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS catalogs (
  id TEXT PRIMARY KEY,
  name TEXT,
  channel TEXT,
  description TEXT,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  name TEXT,
  owner_name TEXT,
  contact_phone TEXT,
  headquarters TEXT,
  logo_url TEXT,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS outlets (
  id TEXT PRIMARY KEY,
  name TEXT,
  owner_name TEXT,
  phone TEXT,
  address TEXT,
  latitude REAL,
  longitude REAL,
  channel TEXT,
  catalog_ids TEXT,
  company_id TEXT,
  planogram_ids TEXT,
  questionnaire_ids TEXT,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS planograms (
  id TEXT PRIMARY KEY,
  name TEXT,
  category TEXT,
  image_url TEXT,
  description TEXT,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS questionnaires (
  id TEXT PRIMARY KEY,
  name TEXT,
  description TEXT,
  questions TEXT,      -- json
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS beat_plans (
  -- normalised view: one row per company in today's route
  user_id TEXT,
  date TEXT,
  company_id TEXT,
  payload TEXT,        -- full json blob for the company+stores section
  PRIMARY KEY (user_id, date, company_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  outlet_id TEXT,
  outlet_name TEXT,
  sales_rep_id TEXT,
  sales_rep_name TEXT,
  items TEXT,          -- json
  total REAL,
  status TEXT,
  created_at TEXT,
  source TEXT DEFAULT 'server'   -- 'server' | 'local'
);

CREATE TABLE IF NOT EXISTS planogram_checks (
  id TEXT PRIMARY KEY,
  outlet_id TEXT,
  outlet_name TEXT,
  sales_rep_id TEXT,
  sales_rep_name TEXT,
  score TEXT,
  notes TEXT,
  planogram_id TEXT,
  planogram_name TEXT,
  photo_uri TEXT,            -- filesystem path
  questionnaire_id TEXT,
  questionnaire_name TEXT,
  answers TEXT,              -- json
  checked_at TEXT,
  source TEXT DEFAULT 'server'
);

CREATE TABLE IF NOT EXISTS visits (
  id TEXT PRIMARY KEY,
  outlet_id TEXT,
  outlet_name TEXT,
  sales_rep_id TEXT,
  latitude REAL,
  longitude REAL,
  notes TEXT,
  checked_in_at TEXT,
  source TEXT DEFAULT 'server'
);

-- Outbox: queued mutations to be flushed in Phase B.
CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,        -- 'order' | 'visit' | 'planogram_check'
  payload TEXT NOT NULL,     -- json
  photo_uri TEXT,            -- optional filesystem path for planogram check photo
  status TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'syncing' | 'failed'
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_outlets_company ON outlets(company_id);
CREATE INDEX IF NOT EXISTS idx_orders_outlet ON orders(outlet_id);
CREATE INDEX IF NOT EXISTS idx_visits_outlet ON visits(outlet_id);
CREATE INDEX IF NOT EXISTS idx_planogram_checks_outlet ON planogram_checks(outlet_id);
CREATE INDEX IF NOT EXISTS idx_outbox_status ON outbox(status);
`;

// Web stub: methods are no-ops so the rest of the code (which calls
// db.runAsync / getFirstAsync / getAllAsync / prepareAsync) silently succeeds.
const WEB_STUB: any = {
  execAsync: async () => {},
  runAsync: async () => ({ lastInsertRowId: 0, changes: 0 }),
  getFirstAsync: async () => null,
  getAllAsync: async () => [],
  prepareAsync: async () => ({
    executeAsync: async () => ({ lastInsertRowId: 0, changes: 0 }),
    finalizeAsync: async () => {},
  }),
  closeAsync: async () => {},
};

export async function openDb(): Promise<SQLite.SQLiteDatabase> {
  if (!IS_NATIVE) return WEB_STUB as SQLite.SQLiteDatabase;
  if (_db) return _db;
  _db = await SQLite.openDatabaseAsync(DB_NAME);
  await _db.execAsync(SCHEMA);
  return _db;
}

export async function resetDb(): Promise<void> {
  if (!IS_NATIVE) return;
  const db = await openDb();
  await db.execAsync(`
    DELETE FROM meta;
    DELETE FROM products;
    DELETE FROM catalogs;
    DELETE FROM companies;
    DELETE FROM outlets;
    DELETE FROM planograms;
    DELETE FROM questionnaires;
    DELETE FROM beat_plans;
    DELETE FROM orders;
    DELETE FROM planogram_checks;
    DELETE FROM visits;
    DELETE FROM outbox;
  `);
}

export async function setMeta(key: string, value: string): Promise<void> {
  if (!IS_NATIVE) return;
  const db = await openDb();
  await db.runAsync(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key, value,
  );
}

export async function getMeta(key: string): Promise<string | null> {
  if (!IS_NATIVE) return null;
  const db = await openDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
  return row?.value ?? null;
}
