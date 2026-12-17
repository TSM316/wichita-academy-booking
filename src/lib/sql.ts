import { AsyncLocalStorage } from "async_hooks";
import fs from "fs";
import path from "path";
import type { Pool, PoolClient } from "pg";

export type StorageKind = "sqlite" | "postgres";

const SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('member', 'staff', 'admin')),
  parent_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  junior_name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bays (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS hours (
  day_of_week INTEGER PRIMARY KEY CHECK (day_of_week BETWEEN 0 AND 6),
  closed INTEGER NOT NULL DEFAULT 0,
  open_hour INTEGER NOT NULL,
  close_hour INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS blocks (
  id TEXT PRIMARY KEY,
  bay_id TEXT REFERENCES bays(id) ON DELETE CASCADE,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  all_day INTEGER NOT NULL DEFAULT 1,
  start_hour INTEGER,
  end_hour INTEGER,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  max_per_day INTEGER NOT NULL,
  max_per_week INTEGER NOT NULL,
  advance_days INTEGER NOT NULL,
  checkin_lead_minutes INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  bay_id TEXT NOT NULL REFERENCES bays(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  slot_date TEXT NOT NULL,
  start_hour INTEGER NOT NULL CHECK (start_hour BETWEEN 0 AND 23),
  status TEXT NOT NULL CHECK (status IN ('booked', 'showed', 'no_show', 'canceled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  canceled_at TEXT,
  attendance_at TEXT,
  attendance_by TEXT REFERENCES users(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_active_slot
  ON bookings (bay_id, slot_date, start_hour)
  WHERE status != 'canceled';

CREATE INDEX IF NOT EXISTS bookings_user_date ON bookings (user_id, slot_date);
CREATE INDEX IF NOT EXISTS bookings_date ON bookings (slot_date);

CREATE TABLE IF NOT EXISTS google_connection (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  refresh_token_enc TEXT,
  account_email TEXT,
  spreadsheet_id TEXT,
  spreadsheet_url TEXT,
  calendar_id TEXT,
  calendar_summary TEXT,
  status TEXT NOT NULL DEFAULT 'disconnected',
  status_message TEXT NOT NULL DEFAULT '',
  summary_dirty INTEGER NOT NULL DEFAULT 0,
  connected_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS booking_sync (
  booking_id TEXT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
  dirty INTEGER NOT NULL DEFAULT 1,
  state TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  next_attempt_at TEXT,
  calendar_event_id TEXT,
  synced_sheet_status TEXT,
  updated_at TEXT NOT NULL
);
`;

type SqliteDatabase = {
  pragma: (source: string, options?: { simple: boolean }) => unknown;
  exec: (sql: string) => void;
  prepare: (sql: string) => {
    get: (...params: unknown[]) => unknown;
    all: (...params: unknown[]) => unknown[];
    run: (...params: unknown[]) => unknown;
  };
  close: () => void;
};

const sqliteScope = new AsyncLocalStorage<boolean>();
const pgScope = new AsyncLocalStorage<PoolClient>();

let sqliteDb: SqliteDatabase | null = null;
let sqlitePath: string | null = null;
let sqliteChain: Promise<unknown> = Promise.resolve();
let pgPool: Pool | null = null;
let pgReady: Promise<void> | null = null;

export function rewritePlaceholders(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => {
    index += 1;
    return `$${index}`;
  });
}

export function databasePath(): string {
  return process.env.DATABASE_PATH || path.join(process.cwd(), "data", "academy.db");
}

export function postgresSchemaPath(): string {
  return path.join(process.cwd(), "migrations", "001_init.sql");
}

export function postgresSchemaSql(): string {
  return fs.readFileSync(postgresSchemaPath(), "utf8");
}

const STRIPPED_QUERY_KEYS = new Set(["sslmode", "ssl", "channel_binding", "uselibpqcompat"]);

function queryParams(connectionString: string): Map<string, string> {
  const queryAt = connectionString.indexOf("?");
  const params = new Map<string, string>();
  if (queryAt === -1) return params;
  for (const part of connectionString.slice(queryAt + 1).split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    const rawKey = eq === -1 ? part : part.slice(0, eq);
    const rawValue = eq === -1 ? "" : part.slice(eq + 1);
    let key = rawKey;
    let value = rawValue;
    try {
      key = decodeURIComponent(rawKey);
      value = decodeURIComponent(rawValue);
    } catch {
      key = rawKey;
      value = rawValue;
    }
    params.set(key.toLowerCase(), value.toLowerCase());
  }
  return params;
}

export function postgresConnectionString(connectionString: string): string {
  const queryAt = connectionString.indexOf("?");
  if (queryAt === -1) return connectionString;
  const kept = connectionString
    .slice(queryAt + 1)
    .split("&")
    .filter((part) => {
      if (!part) return false;
      const rawKey = part.split("=")[0] ?? "";
      let key = rawKey;
      try {
        key = decodeURIComponent(rawKey);
      } catch {
        key = rawKey;
      }
      return !STRIPPED_QUERY_KEYS.has(key.toLowerCase());
    });
  return kept.length ? `${connectionString.slice(0, queryAt)}?${kept.join("&")}` : connectionString.slice(0, queryAt);
}

export function postgresNeedsTls(connectionString: string, hosted = hostedApp()): boolean {
  const params = queryParams(connectionString);
  const mode = params.get("sslmode");
  if (mode === "disable") return false;
  if (mode === "require" || mode === "prefer" || mode === "verify-ca" || mode === "verify-full") return true;
  const ssl = params.get("ssl");
  if (ssl === "true" || ssl === "1") return true;
  if (params.has("channel_binding")) return true;
  if (/neon\.tech/i.test(connectionString)) return true;
  return hosted;
}

export type PostgresPoolConfig = {
  connectionString: string;
  ssl?: { rejectUnauthorized: false };
};

export function postgresPoolConfig(connectionString: string, hosted = hostedApp()): PostgresPoolConfig {
  const config: PostgresPoolConfig = { connectionString: postgresConnectionString(connectionString) };
  if (postgresNeedsTls(connectionString, hosted)) config.ssl = { rejectUnauthorized: false };
  return config;
}

export function postgresMigrationStatements(sql = postgresSchemaSql()): string[] {
  const statements = sql
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  for (const statement of statements) {
    if (!/\bIF NOT EXISTS\b/i.test(statement)) {
      throw new Error("Refusing a migration statement that is not idempotent.");
    }
  }
  return statements;
}

export async function applyPostgresMigrations(run: (sql: string) => Promise<unknown>): Promise<void> {
  for (const statement of postgresMigrationStatements()) await run(statement);
}

export async function migratePostgres(): Promise<void> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    if (hostedApp()) {
      throw new Error("DATABASE_URL is missing. This hosted app cannot keep bookings in a local file.");
    }
    return;
  }
  const { Pool: PgPool } = await import("pg");
  const migrating = new PgPool({
    ...postgresPoolConfig(url),
    max: 1,
    connectionTimeoutMillis: 20_000,
  });
  try {
    const statements = postgresMigrationStatements();
    for (const statement of statements) await migrating.query(statement);
    console.log(`Applied ${statements.length} startup migration statements.`);
  } finally {
    await migrating.end();
  }
}

export function hostedApp(): boolean {
  return Boolean(process.env.CURSOR_APP_ID || process.env.RENDER || process.env.RENDER_SERVICE_ID);
}

export function storageKind(): StorageKind {
  const url = process.env.DATABASE_URL?.trim();
  if (url) return "postgres";
  if (hostedApp()) {
    throw new Error("DATABASE_URL is missing. This hosted app cannot keep bookings in a local file.");
  }
  return "sqlite";
}

export function isUniqueConstraint(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  const code = String((error as { code: string }).code);
  return code.startsWith("SQLITE_CONSTRAINT") || code === "23505";
}

export async function resetDb(): Promise<void> {
  if (sqliteDb) sqliteDb.close();
  sqliteDb = null;
  sqlitePath = null;
  sqliteChain = Promise.resolve();
  pgReady = null;
  if (pgPool) {
    const pool = pgPool;
    pgPool = null;
    await pool.end();
  }
}

export async function sqlGet<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  const rows = await sqlAll<T>(sql, params);
  return rows[0];
}

export async function sqlAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (storageKind() === "postgres") return pgAll<T>(sql, params);
  return sqliteAll<T>(sql, params);
}

export async function sqlRun(sql: string, params: unknown[] = []): Promise<void> {
  if (storageKind() === "postgres") {
    await pgAll(sql, params);
    return;
  }
  await sqliteQueue(async () => {
    const db = await openSqlite();
    db.prepare(sql).run(...params);
  });
}

export async function sqlTransaction<T>(fn: () => Promise<T>): Promise<T> {
  if (storageKind() === "postgres") return pgTransaction(fn);
  return sqliteQueue(async () => {
    const db = await openSqlite();
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = await sqliteScope.run(true, fn);
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  });
}

async function sqliteAll<T>(sql: string, params: unknown[]): Promise<T[]> {
  return sqliteQueue(async () => {
    const db = await openSqlite();
    return db.prepare(sql).all(...params) as T[];
  });
}

async function sqliteQueue<T>(fn: () => Promise<T>): Promise<T> {
  if (sqliteScope.getStore()) return fn();
  const run = sqliteChain.then(fn, fn);
  sqliteChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function openSqlite(): Promise<SqliteDatabase> {
  const file = databasePath();
  if (sqliteDb && sqlitePath === file) return sqliteDb;
  if (sqliteDb) sqliteDb.close();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const loaded = (await import(/* webpackIgnore: true */ "better-sqlite3")) as {
    default: new (filename: string) => SqliteDatabase;
  };
  const next = new loaded.default(file);
  next.pragma("journal_mode = WAL");
  next.pragma("foreign_keys = ON");
  next.pragma("busy_timeout = 5000");
  const version = Number(next.pragma("user_version", { simple: true }) ?? 0);
  if (version < 1) {
    next.exec(SQLITE_SCHEMA);
    next.pragma("user_version = 1");
  }
  sqliteDb = next;
  sqlitePath = file;
  return next;
}

async function pgAll<T>(sql: string, params: unknown[]): Promise<T[]> {
  await ensurePostgres();
  const text = rewritePlaceholders(sql);
  const client = pgScope.getStore();
  const result = client ? await client.query(text, params) : await pool().query(text, params);
  return result.rows as T[];
}

async function pgTransaction<T>(fn: () => Promise<T>): Promise<T> {
  await ensurePostgres();
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await pgScope.run(client, fn);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The connection may already be closed.
    }
    throw error;
  } finally {
    client.release();
  }
}

function pool(): Pool {
  if (!pgPool) throw new Error("Postgres is not open.");
  return pgPool;
}

async function ensurePostgres(): Promise<void> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL is missing.");
  if (!pgPool) {
    const { Pool: PgPool } = await import("pg");
    pgPool = new PgPool({
      ...postgresPoolConfig(url),
      max: 1,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 20_000,
    });
  }
  if (!pgReady) {
    const pending = applyPostgresMigrations((statement) => pool().query(statement)).catch((error: unknown) => {
      if (pgReady === pending) pgReady = null;
      throw error;
    });
    pgReady = pending;
  }
  await pgReady;
}
