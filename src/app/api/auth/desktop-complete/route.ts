import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  getSessionCookieOptions,
  sanitizeReturnTo,
  verifySession
} from "@/lib/auth-session";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Completes RFC 8252 loopback Google sign-in inside the native desktop WebView
 * by verifying the HMAC-signed session token and setting the HttpOnly cookie.
 */
export async function GET(request: NextRequest) {
  const rl = checkRateLimit(request, {
    key: "auth:desktop-complete",
    limit: 20,
    windowMs: 60_000
  });
  if (!rl.allowed) return rateLimitResponse(rl);

  const token = (request.nextUrl.searchParams.get("session") ?? "").trim();
  const safeReturnTo = sanitizeReturnTo(
    request.nextUrl.searchParams.get("returnTo"),
    "/home"
  );

  const session = verifySession(token);
  if (!session) {
    return NextResponse.redirect(
      new URL("/auth?error=invalid_state", request.url),
      { headers: { "Cache-Control": "no-store, private" } }
    );
  }

  const res = NextResponse.redirect(new URL(safeReturnTo, request.url), {
    headers: { "Cache-Control": "no-store, private" }
  });
  res.cookies.set(SESSION_COOKIE, token, getSessionCookieOptions());
  return res;
}
