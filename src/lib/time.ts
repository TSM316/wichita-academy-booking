import { TIME_ZONE } from "./constants";

const partsFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});

const dateLabelFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
  month: "short",
  day: "numeric",
});

const stampFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

let clock: () => Date = () => new Date();

export function now(): Date {
  return clock();
}

export function setClockForTests(next: (() => Date) | null): void {
  clock = next ?? (() => new Date());
}

export type ChicagoParts = {
  date: string;
  hour: number;
  minute: number;
  weekday: string;
};

export function chicagoParts(date: Date): ChicagoParts {
  const parts = partsFormat.formatToParts(date);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  let hour = Number(map.hour);
  if (hour === 24) hour = 0;
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    hour,
    minute: Number(map.minute),
    weekday: map.weekday,
  };
}

export function chicagoDate(date: Date): string {
  return chicagoParts(date).date;
}

export function weekdayIndex(dateStr: string): number {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function weekdayName(index: number): string {
  return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][index] ?? "Day";
}

export function weekdayShort(index: number): string {
  return WEEKDAYS[index] ?? "";
}

export function addDays(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function weekBounds(dateStr: string): { start: string; end: string } {
  const weekday = weekdayIndex(dateStr);
  const mondayDelta = weekday === 0 ? -6 : 1 - weekday;
  const start = addDays(dateStr, mondayDelta);
  return { start, end: addDays(start, 6) };
}

function offsetMinutes(date: Date): number {
  const parts = partsFormat.formatToParts(date);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  let hour = Number(map.hour);
  if (hour === 24) hour = 0;
  const localAsUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    hour,
    Number(map.minute),
    Number(map.second || 0),
  );
  return Math.round((localAsUtc - date.getTime()) / 60000);
}

export function zonedTimeToUtc(dateStr: string, hour: number, minute = 0): Date {
  let date = dateStr;
  let clockHour = hour;
  if (clockHour >= 24) {
    date = addDays(dateStr, Math.floor(clockHour / 24));
    clockHour = clockHour % 24;
  }
  const [year, month, day] = date.split("-").map(Number);
  let guess = Date.UTC(year, month - 1, day, clockHour + 6, minute);
  for (let i = 0; i < 4; i += 1) {
    const offset = offsetMinutes(new Date(guess));
    const next = Date.UTC(year, month - 1, day, clockHour, minute) - offset * 60_000;
    if (next === guess) break;
    guess = next;
  }
  return new Date(guess);
}

export function formatHour(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  const suffix = normalized >= 12 ? "PM" : "AM";
  const twelve = normalized % 12 === 0 ? 12 : normalized % 12;
  return `${twelve}:00 ${suffix}`;
}

export function formatHourRange(startHour: number): string {
  return `${formatHour(startHour)} to ${formatHour(startHour + 1)}`;
}

export function formatDate(dateStr: string): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  return dateLabelFormat.format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatStamp(iso: string): string {
  return stampFormat.format(new Date(iso));
}

export function slotStart(date: string, startHour: number): Date {
  return zonedTimeToUtc(date, startHour, 0);
}

export function slotEnd(date: string, startHour: number): Date {
  return zonedTimeToUtc(date, startHour + 1, 0);
}

export function slotHasStarted(date: string, startHour: number, at = now()): boolean {
  return at.getTime() >= slotStart(date, startHour).getTime();
}

export function slotHasEnded(date: string, startHour: number, at = now()): boolean {
  return at.getTime() >= slotEnd(date, startHour).getTime();
}

export function eventDateTime(date: string, hour: number): string {
  let day = date;
  let clockHour = hour;
  if (clockHour >= 24) {
    day = addDays(date, Math.floor(clockHour / 24));
    clockHour = clockHour % 24;
  }
  return `${day}T${String(clockHour).padStart(2, "0")}:00:00`;
}
