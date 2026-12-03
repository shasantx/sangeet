"use client";

import { useEffect, useRef } from "react";
import { useAuthStore } from "@/store/auth-store";
import { useLibraryStore } from "@/store/library-store";
import { listeningUserKey, useListeningStore } from "@/store/listening-store";
import type { ListenEvent } from "@/lib/mood-engine";
import type { PlaylistItem, Track } from "@/types/music";

function mergeTracks(primary: Track[], secondary: Track[], limit: number): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of [...primary, ...secondary]) {
    if (!t?.id || t.localUrl || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
    if (out.length >= limit) break;
  }
  return out;
}

function mergePlaylists(primary: PlaylistItem[], secondary: PlaylistItem[]): PlaylistItem[] {
  const map = new Map<string, PlaylistItem>();
  for (const p of [...secondary, ...primary]) {
    if (p?.id) map.set(p.id, p);
  }
  return Array.from(map.values()).slice(0, 50);
}

function mergeEvents(a: ListenEvent[], b: ListenEvent[]): ListenEvent[] {
  const seen = new Set<string>();
  const merged = [...a, ...b]
    .filter((e) => e && e.track?.id && typeof e.ts === "number")
    .sort((x, y) => x.ts - y.ts);
  const out: ListenEvent[] = [];
  for (const e of merged) {
    const key = `${e.track.id}:${e.ts}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  return out.slice(-300);
}

/**
 * Syncs Google-authenticated user's library (likes, playlists, recently played)
 * and YouTube-style listening/taste events to Supabase via /api/account/sync.
 */
export function AccountSyncBridge() {
  const user = useAuthStore((s) => s.user);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const playlists = useLibraryStore((s) => s.playlists);
  const recentlyPlayed = useLibraryStore((s) => s.recentlyPlayed);
  const byUser = useListeningStore((s) => s.byUser);

  const hydratedUserIdRef = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  // Pull & merge cloud state once per Google user session
  useEffect(() => {
    if (!user || user.mode !== "google") {
      hydratedUserIdRef.current = null;
      return;
    }
    if (hydratedUserIdRef.current === user.id) return;

    let cancelled = false;
    fetch("/api/account/sync", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (cancelled) return;
        hydratedUserIdRef.current = user.id;
        const remote = payload?.data;
        if (!remote) return;

        const lib = useLibraryStore.getState();
        useLibraryStore.setState({
          likedTracks: mergeTracks(
            lib.likedTracks,
            Array.isArray(remote.liked_tracks) ? remote.liked_tracks : [],
            200
          ),
          playlists: mergePlaylists(
            lib.playlists,
            Array.isArray(remote.playlists) ? remote.playlists : []
          ),
          recentlyPlayed: mergeTracks(
            lib.recentlyPlayed,
            Array.isArray(remote.recently_played) ? remote.recently_played : [],
            60
          )
        });

        const userKey = listeningUserKey(user.id);
        const curListening = useListeningStore.getState().byUser[userKey];
        const remoteEvents: ListenEvent[] = Array.isArray(remote.listening_events)
          ? remote.listening_events
          : [];
        if (remoteEvents.length > 0) {
          const merged = mergeEvents(curListening?.events ?? [], remoteEvents);
          useListeningStore.setState((s) => ({
            byUser: {
              ...s.byUser,
              [userKey]: {
                enabled: curListening?.enabled ?? true,
                events: merged
              }
            }
          }));
        }
      })
      .catch(() => {
        if (!cancelled) hydratedUserIdRef.current = user.id;
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Debounced cloud push whenever library or listening taste updates
  useEffect(() => {
    if (!user || user.mode !== "google") return;
    if (hydratedUserIdRef.current !== user.id) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    const userKey = listeningUserKey(user.id);
    const events = byUser[userKey]?.events ?? [];

    saveTimerRef.current = window.setTimeout(() => {
      void fetch("/api/account/sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          likedTracks: likedTracks.filter((t) => !t.localUrl).slice(0, 200),
          playlists: playlists.slice(0, 50),
          recentlyPlayed: recentlyPlayed.filter((t) => !t.localUrl).slice(0, 60),
          listeningEvents: events.slice(-300)
        })
      }).catch(() => {});
    }, 3500);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [user, likedTracks, playlists, recentlyPlayed, byUser]);

  return null;
}
