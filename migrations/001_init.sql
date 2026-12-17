CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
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
  WHERE status <> 'canceled';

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
