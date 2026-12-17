import { NextResponse } from "next/server";
import { buildAuthUrl, createOAuthState, oauthConfigured, publicOrigin } from "@/lib/google/oauth";
import { getCurrentUser, setOAuthNonce } from "@/lib/session";

export async function POST(request: Request) {
  const origin = publicOrigin(request);
  const back = (path: string) => NextResponse.redirect(new URL(path, origin), 303);
  const user = await getCurrentUser();
  if (!user) return back("/sign-in");
  if (user.role !== "admin") return back("/");
  if (!oauthConfigured()) return back("/admin/google?e=google-config");
  const state = createOAuthState(user.id);
  await setOAuthNonce(state.nonce);
  return NextResponse.redirect(buildAuthUrl(state.token, origin), 303);
}
