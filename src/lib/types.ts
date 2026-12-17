export type Role = "member" | "staff" | "admin";

export type StoredStatus = "booked" | "showed" | "no_show" | "canceled";

export type SheetStatus = "booked" | "showed" | "no-show" | "canceled" | "unmarked";

export type User = {
  id: string;
  email: string;
  role: Role;
  parentName: string;
  phone: string;
  juniorName: string;
  active: boolean;
  createdAt: string;
};

export type Bay = {
  id: string;
  name: string;
  active: boolean;
  sortOrder: number;
};

export type DayHours = {
  dayOfWeek: number;
  closed: boolean;
  openHour: number;
  closeHour: number;
};

export type Settings = {
  maxPerDay: number;
  maxPerWeek: number;
  advanceDays: number;
  checkinLeadMinutes: number;
};

export type Block = {
  id: string;
  bayId: string | null;
  bayName: string | null;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startHour: number | null;
  endHour: number | null;
  reason: string;
  createdAt: string;
};

export type Booking = {
  id: string;
  bayId: string;
  bayName: string;
  userId: string;
  parentName: string;
  juniorName: string;
  email: string;
  phone: string;
  date: string;
  startHour: number;
  status: StoredStatus;
  createdAt: string;
  updatedAt: string;
  canceledAt: string | null;
  attendanceAt: string | null;
  attendanceBy: string | null;
};

export type SyncState = {
  bookingId: string;
  dirty: boolean;
  state: string;
  attempts: number;
  lastError: string;
  nextAttemptAt: string | null;
  calendarEventId: string | null;
  syncedSheetStatus: string | null;
  updatedAt: string;
};

export type BookingSyncView = Booking & {
  sync: SyncState | null;
};

export type GoogleConnection = {
  refreshTokenEnc: string | null;
  email: string | null;
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  calendarId: string | null;
  calendarSummary: string | null;
  status: "disconnected" | "connected" | "needs_reconnect";
  statusMessage: string;
  summaryDirty: boolean;
  connectedAt: string | null;
  updatedAt: string;
};

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string; code: string };

export type Tallies = {
  bookings: number;
  shows: number;
  noShows: number;
  cancellations: number;
  unmarked: number;
};
