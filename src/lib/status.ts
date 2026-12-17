import type { SheetStatus, StoredStatus } from "./types";
import { slotHasEnded } from "./time";

export function sheetStatus(status: StoredStatus, date: string, startHour: number, at: Date): SheetStatus {
  if (status === "no_show") return "no-show";
  if (status === "booked" && slotHasEnded(date, startHour, at)) return "unmarked";
  if (status === "booked") return "booked";
  if (status === "showed") return "showed";
  return "canceled";
}

export function calendarPrefix(status: SheetStatus): string {
  switch (status) {
    case "showed":
      return "Showed";
    case "no-show":
      return "No-show";
    case "canceled":
      return "Canceled";
    case "unmarked":
      return "Unmarked";
    default:
      return "Booked";
  }
}

export function calendarTitle(status: SheetStatus, bayName: string, juniorName: string): string {
  const who = juniorName.trim() || "Member";
  return `[${calendarPrefix(status)}] ${bayName} - ${who}`;
}

export function displayStatus(status: StoredStatus, date: string, startHour: number, at: Date): string {
  const sheet = sheetStatus(status, date, startHour, at);
  switch (sheet) {
    case "no-show":
      return "No-show";
    case "showed":
      return "Showed";
    case "canceled":
      return "Canceled";
    case "unmarked":
      return "Unmarked";
    default:
      return "Booked";
  }
}
