import { NextRequest, NextResponse } from "next/server";
import { getRadioTracks, searchYouTubeMusic } from "@/lib/ytmusic";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export async function GET(request: NextRequest) {
  const rl = checkRateLimit(request, {
    key: "music:radio",
    limit: 60,
    windowMs: 60_000
  });
  if (!rl.allowed) return rateLimitResponse(rl);

  const videoId = (request.nextUrl.searchParams.get("videoId") ?? "").trim();
  const fallbackQuery = (request.nextUrl.searchParams.get("q") ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, 200);

  if (!VIDEO_ID_PATTERN.test(videoId) && !fallbackQuery) {
    return NextResponse.json(
      { tracks: [], error: "Invalid videoId" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    let tracks = VIDEO_ID_PATTERN.test(videoId)
      ? await getRadioTracks(videoId)
      : [];

    // Fallback to similar-artist/title search when YouTube mix is empty or track is local/Audius
    if (tracks.length === 0 && fallbackQuery) {
      const search = await searchYouTubeMusic(fallbackQuery);
      tracks = search.tracks.filter((t) => t.id !== videoId).slice(0, 15);
    }

    // Final safety net so endless radio never stops playing
    if (tracks.length === 0) {
      const trending = await searchYouTubeMusic("top music hits official audio");
      tracks = trending.tracks.filter((t) => t.id !== videoId).slice(0, 15);
    }

    return NextResponse.json(
      { tracks },
      {
        headers: {
          "Cache-Control": "public, max-age=120, stale-while-revalidate=300"
        }
      }
    );
  } catch {
    return NextResponse.json(
      { tracks: [], error: "Failed to load radio tracks." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
