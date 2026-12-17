import { deleteBlock, findBay, getSettings, insertBlock, replaceHours, saveSettings } from "./repo";
import { now, weekdayName } from "./time";
import type { DayHours, Result, Settings } from "./types";
import { isDateStr } from "./validators";

function fail(code: string, error: string): Result<never> {
  return { ok: false, code, error };
}

export async function updateHours(days: DayHours[]): Promise<Result<{ saved: true }>> {
  if (days.length !== 7) return fail("hours", "Set hours for every day of the week.");
  const seen = new Set<number>();
  for (const day of days) {
    if (day.dayOfWeek < 0 || day.dayOfWeek > 6 || seen.has(day.dayOfWeek)) {
      return fail("hours", "Set hours for every day of the week.");
    }
    seen.add(day.dayOfWeek);
    if (!day.closed) {
      if (!Number.isInteger(day.openHour) || !Number.isInteger(day.closeHour)) {
        return fail("hours", `Choose opening and closing hours for ${weekdayName(day.dayOfWeek)}.`);
      }
      if (day.openHour < 0 || day.openHour > 23 || day.closeHour < 1 || day.closeHour > 24 || day.closeHour <= day.openHour) {
        return fail("hours-order", `${weekdayName(day.dayOfWeek)} needs a closing time after opening time.`);
      }
    }
  }
  await replaceHours(days);
  return { ok: true, saved: true };
}

export async function updateLimits(input: Settings): Promise<Result<{ saved: true }>> {
  const fields = [input.maxPerDay, input.maxPerWeek, input.advanceDays, input.checkinLeadMinutes];
  if (fields.some((value) => !Number.isInteger(value))) return fail("limits", "Use whole numbers for the limits.");
  if (input.maxPerDay < 1 || input.maxPerDay > 8) return fail("limits", "Daily bookings can be from 1 to 8.");
  if (input.maxPerWeek < 1 || input.maxPerWeek > 21) return fail("limits", "Weekly bookings can be from 1 to 21.");
  if (input.advanceDays < 1 || input.advanceDays > 60) return fail("limits", "Booking can open from 1 to 60 days ahead.");
  if (input.checkinLeadMinutes < 0 || input.checkinLeadMinutes > 180) {
    return fail("limits", "Check-in can open from 0 to 180 minutes before the bay time.");
  }
  await saveSettings(input);
  return { ok: true, saved: true };
}

export async function createBlock(input: {
  bayId: string;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startHour: number | null;
  endHour: number | null;
  reason: string;
}): Promise<Result<{ blockId: string }>> {
  if (!isDateStr(input.startDate) || !isDateStr(input.endDate) || input.endDate < input.startDate) {
    return fail("block", "Choose a start date and an end date.");
  }
  const bayId = input.bayId.trim();
  if (bayId && !(await findBay(bayId))) return fail("block", "Choose a bay, or all bays.");
  let startHour: number | null = null;
  let endHour: number | null = null;
  if (!input.allDay) {
    if (
      input.startHour === null ||
      input.endHour === null ||
      !Number.isInteger(input.startHour) ||
      !Number.isInteger(input.endHour) ||
      input.endHour <= input.startHour ||
      input.startHour < 0 ||
      input.endHour > 24
    ) {
      return fail("block", "Choose a start and end hour for the block.");
    }
    startHour = input.startHour;
    endHour = input.endHour;
  }
  const reason = input.reason.trim().slice(0, 120);
  const blockId = await insertBlock({
    bayId: bayId || null,
    startDate: input.startDate,
    endDate: input.endDate,
    allDay: input.allDay,
    startHour,
    endHour,
    reason,
    createdAt: now().toISOString(),
  });
  return { ok: true, blockId };
}

export async function removeBlock(id: string): Promise<Result<{ removed: true }>> {
  await deleteBlock(id);
  return { ok: true, removed: true };
}
