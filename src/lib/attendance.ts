import { canMarkForOthers } from "./booking";
import { sendBookingNotice } from "./email";
import { scheduleGoogleSync } from "./google/sync";
import { findUserById, flagDirty, getBooking, getSettings, updateBookingRecord } from "./repo";
import { chicagoDate, formatDate, formatHourRange, now, slotEnd, slotStart } from "./time";
import type { Result, User } from "./types";

function fail(code: string, error: string): Result<never> {
  return { ok: false, code, error };
}

export async function markAttendance(
  bookingId: string,
  status: "showed" | "no_show",
  actor: User,
): Promise<Result<{ bookingId: string }>> {
  const booking = await getBooking(bookingId);
  if (!booking) return fail("not-found", "That booking was not found.");
  if (booking.status === "canceled") return fail("canceled", "Canceled bookings stay canceled.");
  const at = now();
  if (actor.role === "member" || !canMarkForOthers(actor.role)) {
    if (status !== "showed") return fail("forbidden", "A family can mark showed for their own bay time. The desk marks no-shows.");
    if (booking.userId !== actor.id) return fail("forbidden", "That booking is not on this account.");
    if (booking.status !== "booked") return fail("status", "Check-in is only open while the booking is still unmarked.");
    const settings = await getSettings();
    const opens = slotStart(booking.date, booking.startHour).getTime() - settings.checkinLeadMinutes * 60_000;
    const ends = slotEnd(booking.date, booking.startHour).getTime();
    if (at.getTime() < opens || at.getTime() >= ends) {
      return fail("window", `Check-in opens ${settings.checkinLeadMinutes} minutes before the bay time.`);
    }
  } else if (booking.date > chicagoDate(at)) {
    return fail("status", "Attendance can be marked on the day of the bay time.");
  }
  const marker = await findUserById(actor.id);
  if (!marker) return fail("auth", "Sign in again.");
  const stamp = at.toISOString();
  await updateBookingRecord(bookingId, {
    status,
    updatedAt: stamp,
    canceledAt: null,
    attendanceAt: stamp,
    attendanceBy: actor.id,
  });
  await flagDirty(bookingId, stamp);
  const saved = await getBooking(bookingId);
  if (saved) {
    void sendBookingNotice({
      type: status,
      to: saved.email,
      parentName: saved.parentName,
      juniorName: saved.juniorName,
      bayName: saved.bayName,
      whenLabel: `${formatDate(saved.date)}, ${formatHourRange(saved.startHour)}`,
    }).catch(() => undefined);
  }
  try {
    scheduleGoogleSync(bookingId);
  } catch (error) {
    console.error("Google sync schedule failed", error);
  }
  return { ok: true, bookingId };
}
