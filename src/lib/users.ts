import { ACADEMY_PHONE } from "./constants";
import { hashPassword, verifyPassword } from "./password";
import {
  countActiveAdmins,
  deleteSessionsForUser,
  findUserAuthByEmail,
  findUserByEmail,
  findUserById,
  insertUser,
  updatePasswordHash,
  updateUserActive,
  updateUserRole,
} from "./repo";
import type { Result, Role, User } from "./types";
import { now } from "./time";
import { cleanName, isEmail, isPassword, isPersonName, isPhone, normalizeEmail } from "./validators";

function fail(code: string, error: string): Result<never> {
  return { ok: false, code, error };
}

export async function registerMember(input: {
  parentName: string;
  email: string;
  phone: string;
  juniorName: string;
  password: string;
}): Promise<Result<{ userId: string }>> {
  const parentName = cleanName(input.parentName);
  const juniorName = cleanName(input.juniorName);
  const email = normalizeEmail(input.email);
  const phone = input.phone.trim();
  if (!isPersonName(parentName) || !isPersonName(juniorName)) return fail("name", "Enter the parent or guardian name and the junior's name.");
  if (!isEmail(email)) return fail("email", "Enter a valid email address.");
  if (!isPhone(phone)) return fail("phone", "Enter a phone number with at least 10 digits.");
  if (!isPassword(input.password)) return fail("password", "Use a password of at least 10 characters.");
  if (await findUserByEmail(email)) return fail("duplicate", "An account with that email already exists. Sign in instead.");
  const userId = await insertUser({
    email,
    passwordHash: hashPassword(input.password),
    role: "member",
    parentName,
    phone,
    juniorName,
    createdAt: now().toISOString(),
  });
  return { ok: true, userId };
}

export async function authenticate(email: string, password: string): Promise<Result<{ user: User }>> {
  const record = await findUserAuthByEmail(normalizeEmail(email));
  if (!record || !verifyPassword(password, record.passwordHash)) {
    return fail("auth", "That email or password does not match.");
  }
  if (!record.active) {
    return fail("inactive", `This account is paused. Call the academy at ${ACADEMY_PHONE}.`);
  }
  const { passwordHash: _hash, ...user } = record;
  return { ok: true, user };
}

export async function changePassword(userId: string, currentPassword: string, nextPassword: string): Promise<Result<{ userId: string }>> {
  const user = await findUserById(userId);
  if (!user) return fail("auth", "Sign in again.");
  const record = await findUserAuthByEmail(user.email);
  if (!record || !verifyPassword(currentPassword, record.passwordHash)) {
    return fail("password", "The current password does not match.");
  }
  if (!isPassword(nextPassword)) return fail("password", "Use a password of at least 10 characters.");
  await updatePasswordHash(userId, hashPassword(nextPassword));
  await deleteSessionsForUser(userId);
  return { ok: true, userId };
}

export async function setMemberRole(actorId: string, userId: string, role: Role): Promise<Result<{ userId: string }>> {
  if (actorId === userId) return fail("self", "You cannot change your own access.");
  const user = await findUserById(userId);
  if (!user) return fail("not-found", "That account was not found.");
  if (user.role === "admin" && role !== "admin" && (await countActiveAdmins()) <= 1) {
    return fail("last-admin", "Keep at least one owner account.");
  }
  await updateUserRole(userId, role);
  return { ok: true, userId };
}

export async function setMemberActive(actorId: string, userId: string, active: boolean): Promise<Result<{ userId: string }>> {
  if (actorId === userId) return fail("self", "You cannot change your own access.");
  const user = await findUserById(userId);
  if (!user) return fail("not-found", "That account was not found.");
  if (user.role === "admin" && !active && (await countActiveAdmins()) <= 1) {
    return fail("last-admin", "Keep at least one owner account.");
  }
  await updateUserActive(userId, active);
  if (!active) await deleteSessionsForUser(userId);
  return { ok: true, userId };
}
