import bcrypt from "bcryptjs";

function rounds(): number {
  const value = Number(process.env.BCRYPT_ROUNDS || 10);
  if (!Number.isInteger(value) || value < 4 || value > 14) return 10;
  return value;
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, rounds());
}

export function verifyPassword(password: string, passwordHash: string): boolean {
  return bcrypt.compareSync(password, passwordHash);
}
