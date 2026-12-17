export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 120;
}

export function phoneDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function isPhone(value: string): boolean {
  const count = phoneDigits(value).length;
  return count >= 10 && count <= 15 && value.trim().length <= 30;
}

export function isDateStr(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function isPersonName(value: string): boolean {
  return value.length >= 2 && value.length <= 80;
}

export function isPassword(value: string): boolean {
  return value.length >= 10 && value.length <= 200;
}
