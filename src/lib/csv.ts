import { BOOKING_HEADERS } from "./constants";
import { bookingSheetValues } from "./google/payload";
import type { ReportRow } from "./reports";
import type { Booking } from "./types";
import { now } from "./time";

function escapeCell(value: string): string {
  let cell = value ?? "";
  if (/^[=+\-@]/.test(cell)) cell = `'${cell}`;
  if (/[",\r\n]/.test(cell)) return `"${cell.replaceAll('"', '""')}"`;
  return cell;
}

export function toCsv(headers: string[], rows: string[][]): string {
  const lines = [headers, ...rows].map((row) => row.map((cell) => escapeCell(cell)).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function bookingsCsv(bookings: Booking[], at = now()): string {
  return toCsv(
    [...BOOKING_HEADERS],
    bookings.map((booking) => bookingSheetValues(booking, at).values),
  );
}

export function reportCsv(rows: ReportRow[]): string {
  return toCsv(
    ["Member", "Junior", "Email", "Phone", "Bookings", "Shows", "No-shows", "Cancellations", "Unmarked", "Show rate"],
    rows.map((row) => [
      row.parentName,
      row.juniorName,
      row.email,
      row.phone,
      String(row.bookings),
      String(row.shows),
      String(row.noShows),
      String(row.cancellations),
      String(row.unmarked),
      row.showRate,
    ]),
  );
}
