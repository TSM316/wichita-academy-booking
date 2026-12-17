import { SUMMARY_HEADERS } from "./constants";
import { listAllBookings, listBookingsInRange, listUsers } from "./repo";
import { sheetStatus } from "./status";
import { formatStamp, now } from "./time";
import type { Booking, Tallies, User } from "./types";

export type ReportRow = {
  userId: string;
  parentName: string;
  juniorName: string;
  email: string;
  phone: string;
  bookings: number;
  shows: number;
  noShows: number;
  cancellations: number;
  unmarked: number;
  showRate: string;
};

export function emptyTallies(): Tallies {
  return { bookings: 0, shows: 0, noShows: 0, cancellations: 0, unmarked: 0 };
}

export function showRate(shows: number, noShows: number): string {
  const decided = shows + noShows;
  if (decided === 0) return "n/a";
  return `${Math.round((shows / decided) * 100)}%`;
}

export function addBooking(tallies: Tallies, booking: Booking, at: Date): void {
  tallies.bookings += 1;
  if (booking.status === "showed") tallies.shows += 1;
  else if (booking.status === "no_show") tallies.noShows += 1;
  else if (booking.status === "canceled") tallies.cancellations += 1;
  else if (sheetStatus(booking.status, booking.date, booking.startHour, at) === "unmarked") tallies.unmarked += 1;
}

export function reportRows(users: User[], bookings: Booking[], at: Date): ReportRow[] {
  const byUser = new Map<string, Tallies>();
  for (const booking of bookings) {
    const current = byUser.get(booking.userId) ?? emptyTallies();
    addBooking(current, booking, at);
    byUser.set(booking.userId, current);
  }
  const rows = users
    .filter((user) => user.role === "member" || (byUser.get(user.id)?.bookings ?? 0) > 0)
    .map((user) => {
      const tallies = byUser.get(user.id) ?? emptyTallies();
      return {
        userId: user.id,
        parentName: user.parentName,
        juniorName: user.juniorName,
        email: user.email,
        phone: user.phone,
        ...tallies,
        showRate: showRate(tallies.shows, tallies.noShows),
      };
    });
  rows.sort((a, b) => (a.juniorName || a.parentName).localeCompare(b.juniorName || b.parentName));
  return rows;
}

export async function reportForRange(startDate: string, endDate: string, at = now()): Promise<ReportRow[]> {
  return reportRows(await listUsers(), await listBookingsInRange(startDate, endDate), at);
}

export async function allTimeReport(at = now()): Promise<ReportRow[]> {
  return reportRows(await listUsers(), await listAllBookings(), at);
}

export async function summaryValues(at = now()): Promise<string[][]> {
  const rows = await allTimeReport(at);
  const totals = rows.reduce(
    (sum, row) => {
      sum.bookings += row.bookings;
      sum.shows += row.shows;
      sum.noShows += row.noShows;
      sum.cancellations += row.cancellations;
      sum.unmarked += row.unmarked;
      return sum;
    },
    emptyTallies(),
  );
  const body = rows.map((row) => [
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
  ]);
  return [
    [`Updated automatically ${formatStamp(at.toISOString())}. This tab is rewritten by the booking app.`],
    ["Show rate is shows divided by shows plus no-shows. Unmarked visits and cancellations are left out of the rate."],
    [""],
    [...SUMMARY_HEADERS],
    ...body,
    [""],
    [
      "All members",
      "",
      "",
      "",
      String(totals.bookings),
      String(totals.shows),
      String(totals.noShows),
      String(totals.cancellations),
      String(totals.unmarked),
      showRate(totals.shows, totals.noShows),
    ],
  ];
}
