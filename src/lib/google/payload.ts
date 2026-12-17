import { BOOKING_HEADERS, DEFAULT_CALENDAR_DESCRIPTION, DEFAULT_CALENDAR_NAME, TIME_ZONE } from "../constants";
import { calendarTitle, sheetStatus } from "../status";
import { eventDateTime, formatHour, formatStamp } from "../time";
import type { Booking, SheetStatus } from "../types";

export type CalendarChoice = {
  id: string;
  summary: string;
  description: string;
  primary: boolean;
};

export type CalendarEventBody = {
  summary: string;
  description: string;
  start: { dateTime: string; timeZone: typeof TIME_ZONE };
  end: { dateTime: string; timeZone: typeof TIME_ZONE };
};

export function bookingSheetValues(booking: Booking, at: Date): { status: SheetStatus; values: string[] } {
  const status = sheetStatus(booking.status, booking.date, booking.startHour, at);
  return {
    status,
    values: [
      booking.id,
      booking.bayName,
      booking.date,
      formatHour(booking.startHour),
      formatHour(booking.startHour + 1),
      booking.parentName,
      booking.juniorName,
      booking.email,
      booking.phone,
      status,
      formatStamp(booking.createdAt),
      formatStamp(booking.updatedAt),
    ],
  };
}

export function assertSheetShape(values: string[]): void {
  if (values.length !== BOOKING_HEADERS.length) {
    throw new Error("Tracking sheet row has the wrong number of columns.");
  }
}

export function calendarEventFor(booking: Booking, at: Date): CalendarEventBody {
  const status = sheetStatus(booking.status, booking.date, booking.startHour, at);
  const junior = booking.juniorName || "Member";
  return {
    summary: calendarTitle(status, booking.bayName, junior),
    description: [
      `Junior: ${junior}`,
      `Parent/guardian: ${booking.parentName}`,
      `Email: ${booking.email}`,
      `Phone: ${booking.phone}`,
      `Bay: ${booking.bayName}`,
      `Status: ${status}`,
      `Booking ID: ${booking.id}`,
    ].join("\n"),
    start: { dateTime: eventDateTime(booking.date, booking.startHour), timeZone: TIME_ZONE },
    end: { dateTime: eventDateTime(booking.date, booking.startHour + 1), timeZone: TIME_ZONE },
  };
}

export function recommendCalendar(list: CalendarChoice[], hintId: string): string | null {
  const byId = list.find((calendar) => calendar.id === hintId);
  if (byId) return byId.id;
  const byName = list.find((calendar) => calendar.summary.trim().toLowerCase() === DEFAULT_CALENDAR_NAME.toLowerCase());
  if (byName) return byName.id;
  const needle = DEFAULT_CALENDAR_DESCRIPTION.toLowerCase();
  const byDescription = list.find((calendar) => calendar.description.toLowerCase().includes(needle));
  return byDescription?.id ?? null;
}
