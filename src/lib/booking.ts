import { randomUUID } from "crypto";
import { sendBookingNotice } from "./email";
import { isUniqueConstraint } from "./db";
import { sqlTransaction } from "./sql";
import {
  activeBookingForSlot,
  countActiveBookingsBetween,
  countActiveBookingsOnDate,
  findBay,
  findUserById,
  flagDirty,
  getBooking,
  getSettings,
  hoursFor,
  insertBooking,
  slotIsBlocked,
  updateBookingRecord,
} from "./repo";
import { scheduleGoogleSync } from "./google/sync";
import { sheetStatus } from "./status";
import { addDays, chicagoDate, formatDate, formatHourRange, now, slotHasEnded, slotHasStarted, weekdayIndex, weekBounds } from "./time";
import type { Bay, Booking, Result, User } from "./types";
import { isDateStr } from "./validators";

function fail(code: string, error: string): Result<never> {
  return { ok: false, code, error };
}

export function canManageAcademy(role: string): boolean {
  return role === "admin";
}

export function canMarkForOthers(role: string): boolean {
  return role === "admin" || role === "staff";
}

async function evaluate(user: User, bay: Bay, date: string, hour: number, at: Date): Promise<Result<{ ok: true }>> {
  const settings = await getSettings();
  if (!user.active) return fail("inactive", "This account is paused. Call the academy at 316.806.0033 ext. 2.");
  if (!bay.active) return fail("closed", `${bay.name} is closed.`);
  const hours = await hoursFor(weekdayIndex(date));
  if (!hours || hours.closed) return fail("closed", "The academy is closed that day.");
  if (hour < hours.openHour || hour + 1 > hours.closeHour) return fail("invalid", "That hour is outside academy hours.");
  const today = chicagoDate(at);
  if (date < today || (date === today && slotHasStarted(date, hour, at))) {
    return fail("past", "That hour has already started.");
  }
  if (date > addDays(today, settings.advanceDays)) {
    return fail("horizon", `Booking is open ${settings.advanceDays} days ahead.`);
  }
  const block = await slotIsBlocked(bay.id, date, hour);
  if (block.blocked) return fail("blocked", block.reason ? `That hour is unavailable. ${block.reason}` : "That hour is unavailable.");
  if ((await countActiveBookingsOnDate(user.id, date)) >= settings.maxPerDay) {
    return fail(
      "daily",
      `This account already has the ${settings.maxPerDay} booking${settings.maxPerDay === 1 ? "" : "s"} allowed that day.`,
    );
  }
  const week = weekBounds(date);
  if ((await countActiveBookingsBetween(user.id, week.start, week.end)) >= settings.maxPerWeek) {
    return fail("weekly", `This account already has the ${settings.maxPerWeek} bookings allowed that week.`);
  }
  return { ok: true };
}

export async function createBooking(input: {
  userId: string;
  bayId: string;
  date: string;
  startHour: number;
}): Promise<Result<{ bookingId: string }>> {
  if (!isDateStr(input.date) || !Number.isInteger(input.startHour) || input.startHour < 0 || input.startHour > 23) {
    return fail("invalid", "Choose a valid day and hour.");
  }
  const user = await findUserById(input.userId);
  const bay = await findBay(input.bayId);
  if (!user || !bay) return fail("invalid", "Choose a valid day and hour.");
  const at = now();
  const bookingId = randomUUID();
  const stamp = at.toISOString();
  try {
    const result = await sqlTransaction(async () => {
      const check = await evaluate(user, bay, input.date, input.startHour, at);
      if (!check.ok) return check;
      if (await activeBookingForSlot(bay.id, input.date, input.startHour)) {
        return fail("taken", "That hour was just booked. Choose another open hour.");
      }
      await insertBooking({
        id: bookingId,
        bayId: bay.id,
        userId: user.id,
        date: input.date,
        startHour: input.startHour,
        status: "booked",
        createdAt: stamp,
        updatedAt: stamp,
      });
      await flagDirty(bookingId, stamp);
      return { ok: true as const, bookingId };
    });
    if (result.ok) afterBookingChange(result.bookingId, "booked");
    return result;
  } catch (error) {
    if (isUniqueConstraint(error)) return fail("taken", "That hour was just booked. Choose another open hour.");
    throw error;
  }
}

export async function cancelBooking(bookingId: string, actor: User): Promise<Result<{ bookingId: string }>> {
  const booking = await getBooking(bookingId);
  if (!booking) return fail("not-found", "That booking was not found.");
  if (booking.status === "canceled") return fail("canceled", "That booking is already canceled.");
  const isAdmin = actor.role === "admin";
  if (!isAdmin && booking.userId !== actor.id) return fail("forbidden", "That booking is not on this account.");
  if (!isAdmin) {
    if (booking.status !== "booked") return fail("canceled", "This booking can no longer be canceled.");
    if (slotHasStarted(booking.date, booking.startHour, now())) {
      return fail("ended", "This bay time has already started. The desk can update it.");
    }
  }
  const stamp = now().toISOString();
  await updateBookingRecord(bookingId, {
    status: "canceled",
    updatedAt: stamp,
    canceledAt: stamp,
    attendanceAt: booking.attendanceAt,
    attendanceBy: booking.attendanceBy,
  });
  await flagDirty(bookingId, stamp);
  afterBookingChange(bookingId, "canceled");
  return { ok: true, bookingId };
}

export type SlotState = "open" | "yours" | "taken" | "blocked" | "past";

export type SlotView = {
  startHour: number;
  state: SlotState;
  reason: string;
  bookingId: string | null;
};

export async function listSlots(
  bayId: string,
  date: string,
  userId: string,
): Promise<{ dayClosed: boolean; bayClosed: boolean; slots: SlotView[] }> {
  const bay = await findBay(bayId);
  if (!bay) return { dayClosed: false, bayClosed: true, slots: [] };
  if (!bay.active) return { dayClosed: false, bayClosed: true, slots: [] };
  if (!isDateStr(date)) return { dayClosed: true, bayClosed: false, slots: [] };
  const hours = await hoursFor(weekdayIndex(date));
  if (!hours || hours.closed) return { dayClosed: true, bayClosed: false, slots: [] };
  const at = now();
  const slots: SlotView[] = [];
  for (let hour = hours.openHour; hour < hours.closeHour; hour += 1) {
    const existing = await activeBookingForSlot(bayId, date, hour);
    const block = await slotIsBlocked(bayId, date, hour);
    let state: SlotState = "open";
    let reason = "";
    if (existing && existing.userId === userId) {
      state = "yours";
    } else if (slotHasStarted(date, hour, at)) {
      state = "past";
    } else if (block.blocked) {
      state = "blocked";
      reason = block.reason;
    } else if (existing) {
      state = "taken";
    }
    slots.push({ startHour: hour, state, reason, bookingId: existing?.id ?? null });
  }
  return { dayClosed: false, bayClosed: false, slots };
}

function afterBookingChange(bookingId: string, type: "booked" | "canceled" | "showed" | "no_show"): void {
  void getBooking(bookingId).then((booking) => {
    if (!booking) return;
    void sendBookingNotice({
      type,
      to: booking.email,
      parentName: booking.parentName,
      juniorName: booking.juniorName,
      bayName: booking.bayName,
      whenLabel: `${formatDate(booking.date)}, ${formatHourRange(booking.startHour)}`,
    }).catch(() => undefined);
  });
  try {
    scheduleGoogleSync(bookingId);
  } catch (error) {
    console.error("Google sync schedule failed", error);
  }
}

export function attendanceSheetNote(booking: Booking): string {
  return sheetStatus(booking.status, booking.date, booking.startHour, now());
}

export { afterBookingChange, slotHasEnded };
