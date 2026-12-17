export const TIME_ZONE = "America/Chicago";

export const FOOTER_TEXT =
  "Corey and Pete Golf FORE Kids CO DBA Wichita Golf Marathon, EIN 87-2631117, 316.806.0033 ext. 2, Corey@Wichita.golf.";

export const ACADEMY_PHONE = "316.806.0033 ext. 2";

export const BAYS = [
  { id: "foresight", name: "ForeSight Bay", sortOrder: 1 },
  { id: "full-swing", name: "Full Swing Bay", sortOrder: 2 },
  { id: "rapsodo-1", name: "Rapsodo Bay 1", sortOrder: 3 },
  { id: "rapsodo-2", name: "Rapsodo Bay 2", sortOrder: 4 },
  { id: "study-hall", name: "Study Hall", sortOrder: 5 },
] as const;

export const DEFAULT_HOURS: { day: number; closed: number; openHour: number; closeHour: number }[] = [
  { day: 0, closed: 1, openHour: 9, closeHour: 17 },
  { day: 1, closed: 0, openHour: 15, closeHour: 20 },
  { day: 2, closed: 0, openHour: 15, closeHour: 20 },
  { day: 3, closed: 0, openHour: 15, closeHour: 20 },
  { day: 4, closed: 0, openHour: 15, closeHour: 20 },
  { day: 5, closed: 0, openHour: 15, closeHour: 20 },
  { day: 6, closed: 0, openHour: 9, closeHour: 17 },
];

export const DEFAULT_LIMITS = {
  maxPerDay: 1,
  maxPerWeek: 3,
  advanceDays: 14,
  checkinLeadMinutes: 30,
};

export const SESSION_COOKIE = "academy_session";
export const OAUTH_COOKIE = "google_oauth_state";

export const DEFAULT_CALENDAR_ID = "ftwichitaacademy@gmail.com";
export const DEFAULT_CALENDAR_NAME = "First Tee Wichita Academy";
export const DEFAULT_CALENDAR_DESCRIPTION =
  "Calendar for all Bookings for Hitting Bays and Study Hall";

export const TRACKING_SHEET_TITLE = "First Tee Academy Tracking";

export const BOOKING_HEADERS = [
  "Booking ID",
  "Bay",
  "Date",
  "Start",
  "End",
  "Member",
  "Junior",
  "Email",
  "Phone",
  "Status",
  "Created at",
  "Updated at",
] as const;

export const SUMMARY_HEADERS = [
  "Member",
  "Junior",
  "Email",
  "Phone",
  "Bookings",
  "Shows",
  "No-shows",
  "Cancellations",
  "Unmarked",
  "Show rate",
] as const;

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/calendar",
];

export function calendarHintId(): string {
  return process.env.GOOGLE_CALENDAR_HINT?.trim() || DEFAULT_CALENDAR_ID;
}
