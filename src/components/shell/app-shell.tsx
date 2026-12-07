"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { WifiOff } from "lucide-react";
import { TopBar } from "@/components/shell/top-bar";
import { LeftSidebar } from "@/components/shell/left-sidebar";
import { RightPanel } from "@/components/shell/right-panel";
import { NowPlayingBar } from "@/components/shell/now-playing-bar";
import { FloatingNav } from "@/components/shell/floating-nav";
import { AppDownloadModal } from "@/components/shell/app-download-modal";
import { DownloadProgressTray } from "@/components/shell/download-progress-tray";
import { CreatePlaylistModal } from "@/components/music/create-playlist-modal";
import { PlaybackEngine } from "@/components/player/playback-engine";
import { DesktopPet } from "@/components/player/desktop-pet";
import { ListeningTracker } from "@/components/player/listening-tracker";
import { AccountSyncBridge } from "@/components/shell/account-sync-bridge";
import { CommandPalette } from "@/components/shell/command-palette";
import { MobileNowPlayingSheet } from "@/components/player/mobile-now-playing-sheet";
import { FullscreenPlayer } from "@/components/player/fullscreen-player";
import { ShortcutsModal } from "@/components/shell/shortcuts-modal";
import { PWARegister } from "@/components/pwa/pwa-register";
import { Toaster } from "@/components/ui/toaster";
import { usePlayerStore } from "@/store/player-store";
import { useUIStore } from "@/store/ui-store";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";

const STANDALONE_ROUTES = new Set(["/", "/auth", "/pet"]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const rightTab = useUIStore((s) => s.rightTab);
  const hasTrack = Boolean(currentTrack);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    setIsOffline(typeof navigator !== "undefined" && !navigator.onLine);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const isStandalone = STANDALONE_ROUTES.has(pathname);
  const isPetWindow = pathname === "/pet";

  return (
    <>
      {isStandalone ? (
        children
      ) : (
        <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-encore-shell text-encore-text">
          {/* Signature Zentra Atmospheric Cobalt-Periwinkle Aurora Mesh */}
          <div
            aria-hidden="true"
            className="zentra-aurora-mesh pointer-events-none fixed inset-0 z-0"
          />

          {/* Floating Liquid Glass TopBar over scrolling content & cobalt aurora */}
          <Suspense
            fallback={
              <div className="pointer-events-none fixed inset-x-0 top-0 z-30 h-16" />
            }
          >
            <TopBar />
          </Suspense>

          {/* 3-panel Studio Desktop grid + mobile scroll canvas (starts cleanly below fixed TopBar so scrollbar never collides with window controls) */}
          <div className="relative z-10 flex min-h-0 flex-1 gap-2 px-0 pt-[68px] sm:px-2 md:pb-2">
            {/* LeftSidebar aligned below TopBar */}
            <div className="hidden h-full shrink-0 md:flex">
              {hydrated ? (
                <LeftSidebar />
              ) : (
                <div className="h-full w-[280px] shrink-0 rounded-panel bg-encore-base/85" />
              )}
            </div>

            {/* Main scrollable canvas cleanly below TopBar */}
            <main
              className={cn(
                "relative h-full min-w-0 flex-1 overflow-y-auto overscroll-contain bg-encore-base/70 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] sm:rounded-panel md:pb-8",
                hydrated && hasTrack ? "pb-36" : "pb-24"
              )}
            >
              <div className="relative z-10 min-h-full pt-1">
                {hydrated && isOffline && pathname !== "/offline" && (
                  <div className="mx-3 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 sm:mx-6">
                    <span className="flex items-center gap-2 font-medium">
                      <WifiOff className="h-3.5 w-3.5 shrink-0" />
                      Offline mode — online streaming needs internet, your downloads are ready.
                    </span>
                    <Link
                      href="/offline"
                      className="rounded-full bg-white/15 px-3 py-1 font-semibold text-white transition-colors hover:bg-white/25"
                    >
                      Open Downloads
                    </Link>
                  </div>
                )}
                {children}
              </div>
            </main>

            {/* RightPanel: desktop/tablet (md+) only so mobile/Android never shows a stuck overlay */}
            {hydrated ? (
              rightTab ? (
                <div className="hidden md:contents xl:flex xl:h-full xl:shrink-0">
                  <RightPanel />
                </div>
              ) : null
            ) : null}
          </div>

          <div className="relative z-20 shrink-0">
            {hydrated ? (
              <NowPlayingBar />
            ) : (
              <div className="hidden h-[72px] shrink-0 bg-encore-shell md:block" />
            )}
          </div>

          {/* Liquid Glass Floating TabBar on mobile (< md) */}
          <FloatingNav />

          {/* Web-only APK & Windows App Download Popup (auto-hidden on Android/Windows) */}
          <AppDownloadModal />
          <CreatePlaylistModal />
          <DownloadProgressTray />

          <CommandPalette />
          <MobileNowPlayingSheet />
          <FullscreenPlayer />
          <ShortcutsModal />
          <DesktopPet panelOpen={Boolean(rightTab)} />
          <PWARegister />
          <Toaster />
        </div>
      )}

      {/* Mounted ONCE globally so navigating / -> /home NEVER destroys or stops playback */}
      {!isPetWindow && <PlaybackEngine />}
      <ListeningTracker />
      <AccountSyncBridge />
    </>
  );
}
