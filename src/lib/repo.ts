import { randomUUID } from "crypto";
import { sqlAll, sqlGet, sqlRun, sqlTransaction } from "./sql";
import type {
  Bay,
  Block,
  Booking,
  DayHours,
  GoogleConnection,
  Role,
  Settings,
  StoredStatus,
  SyncState,
  User,
} from "./types";

function on(value: unknown): boolean {
  return Number(value) === 1;
}

function prep(sql: string) {
  return {
    get: (...params: unknown[]) => sqlGet(sql, params),
    all: (...params: unknown[]) => sqlAll(sql, params),
    run: (...params: unknown[]) => sqlRun(sql, params),
  };
}


type UserRow = {
  id: string;
  email: string;
  password_hash?: string;
  role: Role;
  parent_name: string;
  phone: string;
  junior_name: string;
  active: number;
  created_at: string;
};

type BookingRow = {
  id: string;
  bay_id: string;
  bay_name: string;
  user_id: string;
  parent_name: string;
  junior_name: string;
  email: string;
  phone: string;
  slot_date: string;
  start_hour: number;
  status: StoredStatus;
  created_at: string;
  updated_at: string;
  canceled_at: string | null;
  attendance_at: string | null;
  attendance_by: string | null;
};

const BOOKING_SELECT = `
  SELECT b.id, b.bay_id, bay.name AS bay_name, b.user_id,
         u.parent_name, u.junior_name, u.email, u.phone,
         b.slot_date, b.start_hour, b.status, b.created_at, b.updated_at,
         b.canceled_at, b.attendance_at, b.attendance_by
  FROM bookings b
  JOIN bays bay ON bay.id = b.bay_id
  JOIN users u ON u.id = b.user_id
`;

function mapUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    parentName: row.parent_name,
    phone: row.phone,
    juniorName: row.junior_name,
    active: on(row.active),
    createdAt: row.created_at,
  };
}

function mapBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    bayId: row.bay_id,
    bayName: row.bay_name,
    userId: row.user_id,
    parentName: row.parent_name,
    juniorName: row.junior_name,
    email: row.email,
    phone: row.phone,
    date: row.slot_date,
    startHour: row.start_hour,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    canceledAt: row.canceled_at,
    attendanceAt: row.attendance_at,
    attendanceBy: row.attendance_by,
  };
}

export async function insertUser(input: {
  email: string;
  passwordHash: string;
  role: Role;
  parentName: string;
  phone: string;
  juniorName: string;
  createdAt: string;
}): Promise<string> {
  const id = randomUUID();
  await prep(
      `INSERT INTO users (id, email, password_hash, role, parent_name, phone, junior_name, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    )
    .run(id, input.email, input.passwordHash, input.role, input.parentName, input.phone, input.juniorName, input.createdAt);
  return id;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const row = await prep(`SELECT * FROM users WHERE email = ?`).get(email) as UserRow | undefined;
  return row ? mapUser(row) : null;
}

export async function findUserAuthByEmail(email: string): Promise<(User & { passwordHash: string }) | null> {
  const row = await prep(`SELECT * FROM users WHERE email = ?`).get(email) as (UserRow & { password_hash: string }) | undefined;
  if (!row) return null;
  return { ...mapUser(row), passwordHash: row.password_hash };
}

export async function findUserById(id: string): Promise<User | null> {
  const row = await prep(`SELECT * FROM users WHERE id = ?`).get(id) as UserRow | undefined;
  return row ? mapUser(row) : null;
}

export async function listUsers(): Promise<User[]> {
  const rows = await prep(`SELECT * FROM users ORDER BY junior_name, parent_name, email`).all() as UserRow[];
  return rows.map(mapUser);
}

export async function countActiveAdmins(): Promise<number> {
  const row = await prep(`SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1`).get() as { n: number };
  return Number(row.n);
}

export async function countMembers(): Promise<number> {
  const row = await prep(`SELECT COUNT(*) AS n FROM users WHERE role = 'member'`).get() as { n: number };
  return Number(row.n);
}

export async function updateUserRole(id: string, role: Role): Promise<void> {
  await prep(`UPDATE users SET role = ? WHERE id = ?`).run(role, id);
}

export async function updateUserActive(id: string, active: boolean): Promise<void> {
  await prep(`UPDATE users SET active = ? WHERE id = ?`).run(active ? 1 : 0, id);
}

export async function updatePasswordHash(id: string, passwordHash: string): Promise<void> {
  await prep(`UPDATE users SET password_hash = ? WHERE id = ?`).run(passwordHash, id);
}

export async function insertSession(userId: string, expiresAt: string, createdAt: string): Promise<string> {
  const id = randomUUID();
  await prep(`INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`).run(id, userId, expiresAt, createdAt);
  return id;
}

export async function findUserBySession(sessionId: string, atIso: string): Promise<User | null> {
  const row = await prep(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > ? AND u.active = 1`,
    )
    .get(sessionId, atIso) as UserRow | undefined;
  return row ? mapUser(row) : null;
}

export async function deleteSession(sessionId: string): Promise<void> {
  await prep(`DELETE FROM sessions WHERE id = ?`).run(sessionId);
}

export async function deleteSessionsForUser(userId: string): Promise<void> {
  await prep(`DELETE FROM sessions WHERE user_id = ?`).run(userId);
}

export async function listBays(): Promise<Bay[]> {
  const rows = await prep(`SELECT * FROM bays ORDER BY sort_order`).all() as {
    id: string;
    name: string;
    active: number;
    sort_order: number;
  }[];
  return rows.map((row) => ({ id: row.id, name: row.name, active: on(row.active), sortOrder: row.sort_order }));
}

export async function findBay(id: string): Promise<Bay | null> {
  return (await listBays()).find((bay) => bay.id === id) ?? null;
}

export async function setBayActive(id: string, active: boolean): Promise<void> {
  await prep(`UPDATE bays SET active = ? WHERE id = ?`).run(active ? 1 : 0, id);
}

export async function insertBay(id: string, name: string, sortOrder: number): Promise<void> {
  await prep(`INSERT INTO bays (id, name, active, sort_order) VALUES (?, ?, 1, ?)`).run(id, name, sortOrder);
}

export async function listHours(): Promise<DayHours[]> {
  const rows = await prep(`SELECT * FROM hours ORDER BY day_of_week`).all() as {
    day_of_week: number;
    closed: number;
    open_hour: number;
    close_hour: number;
  }[];
  return rows.map((row) => ({
    dayOfWeek: row.day_of_week,
    closed: on(row.closed),
    openHour: row.open_hour,
    closeHour: row.close_hour,
  }));
}

export async function hoursFor(day: number): Promise<DayHours | null> {
  return (await listHours()).find((row) => row.dayOfWeek === day) ?? null;
}

export async function replaceHours(days: DayHours[]): Promise<void> {
  await sqlTransaction(async () => {
    for (const day of days) {
      await sqlRun(
        `INSERT INTO hours (day_of_week, closed, open_hour, close_hour)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(day_of_week) DO UPDATE SET closed = excluded.closed, open_hour = excluded.open_hour, close_hour = excluded.close_hour`,
        [day.dayOfWeek, day.closed ? 1 : 0, day.openHour, day.closeHour],
      );
    }
  });
}

export async function getSettings(): Promise<Settings> {
  const row = await prep(`SELECT * FROM settings WHERE id = 1`).get() as
    | { max_per_day: number; max_per_week: number; advance_days: number; checkin_lead_minutes: number }
    | undefined;
  if (!row) {
    return { maxPerDay: 1, maxPerWeek: 3, advanceDays: 14, checkinLeadMinutes: 30 };
  }
  return {
    maxPerDay: row.max_per_day,
    maxPerWeek: row.max_per_week,
    advanceDays: row.advance_days,
    checkinLeadMinutes: row.checkin_lead_minutes,
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await prep(
      `INSERT INTO settings (id, max_per_day, max_per_week, advance_days, checkin_lead_minutes)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         max_per_day = excluded.max_per_day,
         max_per_week = excluded.max_per_week,
         advance_days = excluded.advance_days,
         checkin_lead_minutes = excluded.checkin_lead_minutes`,
    )
    .run(settings.maxPerDay, settings.maxPerWeek, settings.advanceDays, settings.checkinLeadMinutes);
}

export async function listBlocks(): Promise<Block[]> {
  const rows = await prep(
      `SELECT bl.*, bay.name AS bay_name
       FROM blocks bl
       LEFT JOIN bays bay ON bay.id = bl.bay_id
       ORDER BY bl.start_date, bl.start_hour`,
    )
    .all() as {
    id: string;
    bay_id: string | null;
    bay_name: string | null;
    start_date: string;
    end_date: string;
    all_day: number;
    start_hour: number | null;
    end_hour: number | null;
    reason: string;
    created_at: string;
  }[];
  return rows.map((row) => ({
    id: row.id,
    bayId: row.bay_id,
    bayName: row.bay_name,
    startDate: row.start_date,
    endDate: row.end_date,
    allDay: on(row.all_day),
    startHour: row.start_hour,
    endHour: row.end_hour,
    reason: row.reason,
    createdAt: row.created_at,
  }));
}

export async function insertBlock(input: {
  bayId: string | null;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startHour: number | null;
  endHour: number | null;
  reason: string;
  createdAt: string;
}): Promise<string> {
  const id = randomUUID();
  await prep(
      `INSERT INTO blocks (id, bay_id, start_date, end_date, all_day, start_hour, end_hour, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      input.bayId,
      input.startDate,
      input.endDate,
      input.allDay ? 1 : 0,
      input.startHour,
      input.endHour,
      input.reason,
      input.createdAt,
    );
  return id;
}

export async function deleteBlock(id: string): Promise<void> {
  await prep(`DELETE FROM blocks WHERE id = ?`).run(id);
}

export async function slotIsBlocked(bayId: string, date: string, startHour: number): Promise<{ blocked: boolean; reason: string }> {
  const row = await prep(
      `SELECT reason FROM blocks
       WHERE start_date <= ? AND end_date >= ?
         AND (bay_id IS NULL OR bay_id = ?)
         AND (all_day = 1 OR (start_hour < ? AND end_hour > ?))
       ORDER BY all_day DESC
       LIMIT 1`,
    )
    .get(date, date, bayId, startHour + 1, startHour) as { reason: string } | undefined;
  return { blocked: Boolean(row), reason: row?.reason ?? "" };
}

export async function insertBooking(input: {
  id?: string;
  bayId: string;
  userId: string;
  date: string;
  startHour: number;
  status: StoredStatus;
  createdAt: string;
  updatedAt: string;
  canceledAt?: string | null;
  attendanceAt?: string | null;
  attendanceBy?: string | null;
}): Promise<string> {
  const id = input.id ?? randomUUID();
  await prep(
      `INSERT INTO bookings (
         id, bay_id, user_id, slot_date, start_hour, status, created_at, updated_at, canceled_at, attendance_at, attendance_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      input.bayId,
      input.userId,
      input.date,
      input.startHour,
      input.status,
      input.createdAt,
      input.updatedAt,
      input.canceledAt ?? null,
      input.attendanceAt ?? null,
      input.attendanceBy ?? null,
    );
  return id;
}

export async function getBooking(id: string): Promise<Booking | null> {
  const row = await prep(`${BOOKING_SELECT} WHERE b.id = ?`).get(id) as BookingRow | undefined;
  return row ? mapBooking(row) : null;
}

export async function listBookingsForUser(userId: string): Promise<Booking[]> {
  const rows = await prep(`${BOOKING_SELECT} WHERE b.user_id = ? ORDER BY b.slot_date, b.start_hour`).all(userId) as BookingRow[];
  return rows.map(mapBooking);
}

export async function listBookingsForDate(date: string): Promise<Booking[]> {
  const rows = await prep(`${BOOKING_SELECT} WHERE b.slot_date = ? ORDER BY bay.sort_order, b.start_hour`).all(date) as BookingRow[];
  return rows.map(mapBooking);
}

export async function listBookingsInRange(startDate: string, endDate: string): Promise<Booking[]> {
  const rows = await prep(`${BOOKING_SELECT} WHERE b.slot_date >= ? AND b.slot_date <= ? ORDER BY b.slot_date, b.start_hour`)
    .all(startDate, endDate) as BookingRow[];
  return rows.map(mapBooking);
}

export async function listAllBookings(): Promise<Booking[]> {
  const rows = await prep(`${BOOKING_SELECT} ORDER BY b.slot_date DESC, b.start_hour DESC`).all() as BookingRow[];
  return rows.map(mapBooking);
}

export async function activeBookingForSlot(bayId: string, date: string, startHour: number): Promise<Booking | null> {
  const row = await prep(`${BOOKING_SELECT} WHERE b.bay_id = ? AND b.slot_date = ? AND b.start_hour = ? AND b.status != 'canceled'`)
    .get(bayId, date, startHour) as BookingRow | undefined;
  return row ? mapBooking(row) : null;
}

export async function countActiveBookingsOnDate(userId: string, date: string): Promise<number> {
  const row = await prep(`SELECT COUNT(*) AS n FROM bookings WHERE user_id = ? AND slot_date = ? AND status != 'canceled'`)
    .get(userId, date) as { n: number };
  return Number(row.n);
}

export async function countActiveBookingsBetween(userId: string, startDate: string, endDate: string): Promise<number> {
  const row = await prep(
      `SELECT COUNT(*) AS n FROM bookings
       WHERE user_id = ? AND slot_date >= ? AND slot_date <= ? AND status != 'canceled'`,
    )
    .get(userId, startDate, endDate) as { n: number };
  return Number(row.n);
}

export async function updateBookingRecord(
  id: string,
  patch: { status: StoredStatus; updatedAt: string; canceledAt?: string | null; attendanceAt?: string | null; attendanceBy?: string | null },
): Promise<void> {
  await prep(
      `UPDATE bookings
       SET status = ?, updated_at = ?, canceled_at = ?, attendance_at = ?, attendance_by = ?
       WHERE id = ?`,
    )
    .run(patch.status, patch.updatedAt, patch.canceledAt ?? null, patch.attendanceAt ?? null, patch.attendanceBy ?? null, id);
}

export async function flagDirty(bookingId: string, atIso: string): Promise<void> {
  await prep(
      `INSERT INTO booking_sync (booking_id, dirty, state, attempts, last_error, next_attempt_at, calendar_event_id, synced_sheet_status, updated_at)
       VALUES (?, 1, 'pending', 0, '', NULL, NULL, NULL, ?)
       ON CONFLICT(booking_id) DO UPDATE SET
         dirty = 1,
         state = 'pending',
         next_attempt_at = NULL,
         updated_at = excluded.updated_at`,
    )
    .run(bookingId, atIso);
}

export async function markAllDirty(atIso: string): Promise<void> {
  const ids = await prep(`SELECT id FROM bookings`).all() as { id: string }[];
  for (const row of ids) await flagDirty(row.id, atIso);
}

export async function listDirtyDue(atIso: string): Promise<string[]> {
  const rows = await prep(
      `SELECT booking_id FROM booking_sync
       WHERE dirty = 1 AND (next_attempt_at IS NULL OR next_attempt_at <= ?)`,
    )
    .all(atIso) as { booking_id: string }[];
  return rows.map((row) => row.booking_id);
}

export async function getSync(bookingId: string): Promise<SyncState | null> {
  const row = await prep(`SELECT * FROM booking_sync WHERE booking_id = ?`).get(bookingId) as
    | {
        booking_id: string;
        dirty: number;
        state: string;
        attempts: number;
        last_error: string;
        next_attempt_at: string | null;
        calendar_event_id: string | null;
        synced_sheet_status: string | null;
        updated_at: string;
      }
    | undefined;
  if (!row) return null;
  return {
    bookingId: row.booking_id,
    dirty: on(row.dirty),
    state: row.state,
    attempts: row.attempts,
    lastError: row.last_error,
    nextAttemptAt: row.next_attempt_at,
    calendarEventId: row.calendar_event_id,
    syncedSheetStatus: row.synced_sheet_status,
    updatedAt: row.updated_at,
  };
}

export async function listBookingsWithSync(): Promise<{ booking: Booking; sync: SyncState | null }[]> {
  const bookings = await listAllBookings();
  const rows = [];
  for (const booking of bookings) rows.push({ booking, sync: await getSync(booking.id) });
  return rows;
}

export async function saveSyncSuccess(input: {
  bookingId: string;
  atIso: string;
  calendarEventId: string | null;
  syncedSheetStatus: string;
}): Promise<void> {
  await prep(
      `UPDATE booking_sync
       SET dirty = 0, state = 'synced', attempts = 0, last_error = '', next_attempt_at = NULL,
           calendar_event_id = ?, synced_sheet_status = ?, updated_at = ?
       WHERE booking_id = ?`,
    )
    .run(input.calendarEventId, input.syncedSheetStatus, input.atIso, input.bookingId);
}

export async function saveSyncError(input: { bookingId: string; atIso: string; attempts: number; message: string; nextAttemptAt: string }): Promise<void> {
  await prep(
      `UPDATE booking_sync
       SET dirty = 1, state = 'error', attempts = ?, last_error = ?, next_attempt_at = ?, updated_at = ?
       WHERE booking_id = ?`,
    )
    .run(input.attempts, input.message, input.nextAttemptAt, input.atIso, input.bookingId);
}

export async function saveSyncWaiting(atIso: string): Promise<void> {
  await prep(
      `UPDATE booking_sync
       SET state = 'waiting', last_error = 'Google is not connected yet.', updated_at = ?
       WHERE dirty = 1`,
    )
    .run(atIso);
}

export async function clearEventIds(): Promise<void> {
  await prep(`UPDATE booking_sync SET calendar_event_id = NULL`).run();
}

export async function listCalendarEventIds(): Promise<{ bookingId: string; eventId: string }[]> {
  const rows = await prep(`SELECT booking_id, calendar_event_id FROM booking_sync WHERE calendar_event_id IS NOT NULL`)
    .all() as { booking_id: string; calendar_event_id: string }[];
  return rows.map((row) => ({ bookingId: row.booking_id, eventId: row.calendar_event_id }));
}

export async function getGoogleConnection(): Promise<GoogleConnection | null> {
  const row = await prep(`SELECT * FROM google_connection WHERE id = 1`).get() as
    | {
        refresh_token_enc: string | null;
        account_email: string | null;
        spreadsheet_id: string | null;
        spreadsheet_url: string | null;
        calendar_id: string | null;
        calendar_summary: string | null;
        status: GoogleConnection["status"];
        status_message: string;
        summary_dirty: number;
        connected_at: string | null;
        updated_at: string;
      }
    | undefined;
  if (!row) return null;
  return {
    refreshTokenEnc: row.refresh_token_enc,
    email: row.account_email,
    spreadsheetId: row.spreadsheet_id,
    spreadsheetUrl: row.spreadsheet_url,
    calendarId: row.calendar_id,
    calendarSummary: row.calendar_summary,
    status: row.status,
    statusMessage: row.status_message,
    summaryDirty: on(row.summary_dirty),
    connectedAt: row.connected_at,
    updatedAt: row.updated_at,
  };
}

export async function saveGoogleConnection(input: GoogleConnection): Promise<void> {
  await prep(
      `INSERT INTO google_connection (
         id, refresh_token_enc, account_email, spreadsheet_id, spreadsheet_url, calendar_id, calendar_summary,
         status, status_message, summary_dirty, connected_at, updated_at
       ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         refresh_token_enc = excluded.refresh_token_enc,
         account_email = excluded.account_email,
         spreadsheet_id = excluded.spreadsheet_id,
         spreadsheet_url = excluded.spreadsheet_url,
         calendar_id = excluded.calendar_id,
         calendar_summary = excluded.calendar_summary,
         status = excluded.status,
         status_message = excluded.status_message,
         summary_dirty = excluded.summary_dirty,
         connected_at = excluded.connected_at,
         updated_at = excluded.updated_at`,
    )
    .run(
      input.refreshTokenEnc,
      input.email,
      input.spreadsheetId,
      input.spreadsheetUrl,
      input.calendarId,
      input.calendarSummary,
      input.status,
      input.statusMessage,
      input.summaryDirty ? 1 : 0,
      input.connectedAt,
      input.updatedAt,
    );
}

export async function setGoogleMessage(status: GoogleConnection["status"], message: string, atIso: string, summaryDirty?: boolean): Promise<void> {
  const current = await getGoogleConnection();
  if (!current) return;
  await saveGoogleConnection({
    ...current,
    status,
    statusMessage: message,
    summaryDirty: summaryDirty ?? current.summaryDirty,
    updatedAt: atIso,
  });
}
