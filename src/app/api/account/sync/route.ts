import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SESSION_COOKIE, verifySession } from "@/lib/auth-session";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

function getServerSupabase() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

export async function GET(request: NextRequest) {
  const rl = checkRateLimit(request, {
    key: "account:sync:get",
    limit: 60,
    windowMs: 60_000
  });
  if (!rl.allowed) return rateLimitResponse(rl);

  const session = verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store, private" } }
    );
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      { synced: false, data: null },
      { headers: { "Cache-Control": "no-store, private" } }
    );
  }

  const { data, error } = await supabase
    .from("sangeet_user_state")
    .select("liked_tracks, playlists, recently_played, listening_events, updated_at")
    .eq("user_id", session.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { synced: false, data: null },
      { headers: { "Cache-Control": "no-store, private" } }
    );
  }

  return NextResponse.json(
    { synced: true, data: data ?? null },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, {
    key: "account:sync:post",
    limit: 30,
    windowMs: 60_000
  });
  if (!rl.allowed) return rateLimitResponse(rl);

  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json(
      { error: "Forbidden origin" },
      { status: 403, headers: { "Cache-Control": "no-store, private" } }
    );
  }

  const session = verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store, private" } }
    );
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      { synced: false },
      { headers: { "Cache-Control": "no-store, private" } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" },
      { status: 400, headers: { "Cache-Control": "no-store, private" } }
    );
  }

  const likedTracks = Array.isArray(body.likedTracks)
    ? body.likedTracks.slice(0, 200)
    : [];
  const playlists = Array.isArray(body.playlists)
    ? body.playlists.slice(0, 50)
    : [];
  const recentlyPlayed = Array.isArray(body.recentlyPlayed)
    ? body.recentlyPlayed.slice(0, 60)
    : [];
  const listeningEvents = Array.isArray(body.listeningEvents)
    ? body.listeningEvents.slice(-300)
    : [];

  const { error } = await supabase.from("sangeet_user_state").upsert(
    {
      user_id: session.id,
      email: session.email ?? null,
      display_name: session.name,
      liked_tracks: likedTracks,
      playlists,
      recently_played: recentlyPlayed,
      listening_events: listeningEvents,
      updated_at: new Date().toISOString()
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return NextResponse.json(
      { synced: false },
      { status: 500, headers: { "Cache-Control": "no-store, private" } }
    );
  }

  return NextResponse.json(
    { synced: true },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
