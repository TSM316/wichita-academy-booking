import { randomBytes } from "crypto";
import { GOOGLE_SCOPES } from "../constants";
import { readSignedPayload, signPayload } from "../crypto";

export function oauthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function publicOrigin(request?: { headers: { get(name: string): string | null } }): string {
  const configured = process.env.APP_URL?.trim() || process.env.RENDER_EXTERNAL_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const host = request?.headers.get("x-forwarded-host") || request?.headers.get("host") || "localhost:3000";
  const proto = request?.headers.get("x-forwarded-proto") || (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`.replace(/\/$/, "");
}

export function redirectUri(origin?: string): string {
  return `${(origin || publicOrigin()).replace(/\/$/, "")}/api/google/callback`;
}

export function buildAuthUrl(state: string, origin?: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    redirect_uri: redirectUri(origin),
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    scope: GOOGLE_SCOPES.join(" "),
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function createOAuthState(userId: string, at = Date.now()): { token: string; nonce: string } {
  const nonce = randomBytes(16).toString("base64url");
  const token = signPayload(JSON.stringify({ userId, nonce, exp: at + 10 * 60 * 1000 }));
  return { token, nonce };
}

export function verifyOAuthState(token: string, nonce: string, userId: string, at = Date.now()): boolean {
  const raw = readSignedPayload(token);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as { userId?: string; nonce?: string; exp?: number };
    if (parsed.userId !== userId || parsed.nonce !== nonce) return false;
    if (!parsed.exp || parsed.exp < at) return false;
    return true;
  } catch {
    return false;
  }
}
