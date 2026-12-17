import { cookies } from "next/headers";
import { OAUTH_COOKIE, SESSION_COOKIE } from "./constants";
import { deleteSession, findUserBySession, insertSession } from "./repo";
import { now } from "./time";
import type { User } from "./types";

export async function getCurrentUser(): Promise<User | null> {
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (!id) return null;
  return await findUserBySession(id, now().toISOString());
}

export async function startSession(userId: string): Promise<void> {
  const at = now();
  const expires = new Date(at.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const id = await insertSession(userId, expires, at.toISOString());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, id, cookieOptions(30 * 24 * 60 * 60));
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (id) await deleteSession(id);
  jar.set(SESSION_COOKIE, "", cookieOptions(0));
}

export async function setOAuthNonce(nonce: string): Promise<void> {
  const jar = await cookies();
  jar.set(OAUTH_COOKIE, nonce, cookieOptions(600));
}

export async function takeOAuthNonce(): Promise<string> {
  const jar = await cookies();
  const nonce = jar.get(OAUTH_COOKIE)?.value ?? "";
  jar.set(OAUTH_COOKIE, "", cookieOptions(0));
  return nonce;
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure:
      (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "").trim().startsWith("https://") ||
      Boolean(process.env.CURSOR_APP_ID || process.env.RENDER),
    path: "/",
    maxAge,
  };
}
