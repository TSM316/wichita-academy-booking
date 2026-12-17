import { NextResponse } from "next/server";
import { finishGoogleConnect } from "@/lib/google/setup";
import { publicOrigin, verifyOAuthState } from "@/lib/google/oauth";
import { getCurrentUser, takeOAuthNonce } from "@/lib/session";

export async function GET(request: Request) {
  const origin = publicOrigin(request);
  const back = (path: string) => NextResponse.redirect(new URL(path, origin));
  const user = await getCurrentUser();
  if (!user) return back("/sign-in");
  if (user.role !== "admin") return back("/");
  const url = new URL(request.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const nonce = await takeOAuthNonce();
  if (!code || !verifyOAuthState(state, nonce, user.id)) {
    return back("/admin/google?e=google");
  }
  try {
    const result = await finishGoogleConnect(code, origin);
    if (!result.ok) return back(`/admin/google?e=${result.code}`);
  } catch {
    return back("/admin/google?e=google");
  }
  return back("/admin/google?n=google");
}
