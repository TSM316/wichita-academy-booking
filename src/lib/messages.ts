import type { Settings } from "./types";

const ERRORS: Record<string, (settings: Settings) => string> = {
  taken: () => "That hour was just booked. Choose another open hour.",
  daily: (settings) =>
    `This account already has the ${settings.maxPerDay} booking${settings.maxPerDay === 1 ? "" : "s"} allowed that day.`,
  weekly: (settings) =>
    `This account already has the ${settings.maxPerWeek} bookings allowed that week.`,
  horizon: (settings) => `Booking is open ${settings.advanceDays} days ahead.`,
  past: () => "That hour has already started.",
  blocked: () => "That hour is unavailable.",
  closed: () => "The academy is closed then, or that bay is closed.",
  "hours-order": () => "Closing time needs to be after opening time.",
  hours: () => "Set opening and closing hours for each open day.",
  limits: () => "Check the booking limits. Use whole numbers inside the allowed range.",
  block: () => "Choose a valid date range and hours for the block.",
  self: () => "You cannot change your own access.",
  "last-admin": () => "Keep at least one owner account.",
  google: () => "Google could not be connected. Tap Connect Google again.",
  inactive: () => "This account is paused. Call the academy at 316.806.0033 ext. 2.",
  invalid: () => "Choose a valid day and hour.",
  auth: () => "That email or password does not match.",
  window: (settings) => `Check-in opens ${settings.checkinLeadMinutes} minutes before the bay time.`,
  forbidden: () => "That booking is not on this account.",
  ended: () => "This bay time has already started. The desk can update it.",
  canceled: () => "Canceled bookings stay canceled.",
  status: () => "Attendance can be marked on the day of the bay time.",
  password: () => "Use a password of at least 10 characters, and enter the current password.",
  email: () => "Enter a valid email address.",
  phone: () => "Enter a phone number with at least 10 digits.",
  name: () => "Enter the parent or guardian name and the junior's name.",
  duplicate: () => "An account with that email already exists. Sign in instead.",
  mismatch: () => "The two passwords do not match.",
  "google-config": () => "Google is not set up on the server yet. The README lists the one-time steps.",
  calendar: () => "Choose a calendar from the list.",
  "not-found": () => "That booking was not found.",
  saved: () => "Saved.",
};

const NOTICES: Record<string, string> = {
  booked: "Booked. It is on your list.",
  "booked-sync": "Booked. It is on your list and is being sent to the tracking sheet.",
  canceled: "Canceled. That hour is open again.",
  showed: "Marked showed.",
  noshow: "Marked no-show.",
  saved: "Saved.",
  password: "Password updated.",
  google: "Google is connected. Choose the academy calendar.",
  calendar: "Calendar saved. Bookings are being sent there.",
  sync: "Trying the Google send again.",
};

export function messageFor(code: string | undefined, settings: Settings): string | null {
  if (!code || !ERRORS[code]) return null;
  return ERRORS[code](settings);
}

export function noticeFor(code: string | undefined): string | null {
  if (!code) return null;
  return NOTICES[code] ?? null;
}

export function syncLabel(state: string | null | undefined): string {
  switch (state) {
    case "synced":
      return "On the sheet";
    case "pending":
      return "Sending";
    case "error":
      return "Needs another try";
    case "waiting":
      return "Waiting for Google";
    default:
      return "Not sent yet";
  }
}
