import { NextRequest, NextResponse } from "next/server";
import {
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE,
  getClearedSessionCookieOptions,
  getOAuthStateCookieOptions
} from "@/lib/auth-session";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, {
    key: "auth:logout",
    limit: 30,
    windowMs: 60_000
  });
  if (!rl.allowed) return rateLimitResponse(rl);

  // CSRF Origin verification on state-changing auth endpoint
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json(
      { error: "Forbidden origin" },
      { status: 403, headers: { "Cache-Control": "no-store, private" } }
    );
  }

  const res = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store, private" } }
  );
  res.cookies.set(SESSION_COOKIE, "", getClearedSessionCookieOptions());
  res.cookies.set(OAUTH_STATE_COOKIE, "", getOAuthStateCookieOptions(0));
  return res;
}
