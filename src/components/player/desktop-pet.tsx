"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  IconArrowLeft,
  IconArrowRight,
  IconArrowsDiagonal,
  IconArrowsShuffle,
  IconChevronDown,
  IconPin,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconRepeat,
  IconVolume,
  IconVolumeOff,
  IconX
} from "@tabler/icons-react";
import { usePlayerStore } from "@/store/player-store";
import { useToastStore } from "@/store/toast-store";
import { getWindowsBridge } from "@/lib/platform";
import { MeloPetSprite } from "@/components/player/melo-pet-sprite";
import { cn } from "@/lib/utils";

const PET_CHANNEL_NAME = "sangeet-desktop-pet";

interface DocumentPictureInPictureApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
  window?: Window | null;
}

function getDocumentPiP(): DocumentPictureInPictureApi | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { documentPictureInPicture?: DocumentPictureInPictureApi })
    .documentPictureInPicture;
}

function copyDocumentStyles(targetDoc: Document) {
  for (const el of Array.from(document.head.querySelectorAll('link[rel="stylesheet"], style'))) {
    targetDoc.head.appendChild(el.cloneNode(true));
  }
}

/** In-app handle and always-on-top floating companion ("Melo"). */
export function DesktopPet({ panelOpen = false }: { panelOpen?: boolean }) {
  const [collapsed, setCollapsed] = useState(false);
  const [detached, setDetached] = useState(false);
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const [floatingPos, setFloatingPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pipWindowRef = useRef<Window | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const title = usePlayerStore((s) => s.currentTrack?.title ?? "");
  const artist = usePlayerStore((s) => s.currentTrack?.artist ?? "");
  const hasTrack = usePlayerStore((s) => Boolean(s.currentTrack));
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isMuted = usePlayerStore((s) => s.muted);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const prevTrack = usePlayerStore((s) => s.prevTrack);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const showToast = useToastStore((s) => s.showToast);

  useEffect(() => {
    const state = { title, artist, hasTrack, isPlaying };
    void getWindowsBridge()?.setDesktopPetState?.(state).catch(() => {});
    channelRef.current?.postMessage({ type: "state", state });
  }, [artist, hasTrack, isPlaying, title]);

  useEffect(() => {
    const handleControl = (action: string) => {
      const store = usePlayerStore.getState();
      if (action === "play_pause") store.togglePlay();
      else if (action === "previous") store.prevTrack();
      else if (action === "next") void store.nextTrack();
      else if (action === "toggle_mute") store.toggleMute();
      else if (action === "toggle_shuffle") store.toggleShuffle();
      else if (action === "toggle_repeat") store.cycleRepeat();
      else if (action === "dock") {
        setDetached(false);
        popupRef.current = null;
      }
    };

    const onPetControl = (event: Event) => {
      handleControl((event as CustomEvent<string>).detail);
    };
    window.addEventListener("sangeet:desktop-pet-control", onPetControl);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(PET_CHANNEL_NAME);
      channelRef.current = channel;
      channel.onmessage = (event) => {
        const data = event.data as { type?: string; action?: string } | null;
        if (!data) return;
        if (data.type === "ready") {
          const s = usePlayerStore.getState();
          channel?.postMessage({
            type: "state",
            state: {
              title: s.currentTrack?.title ?? "",
              artist: s.currentTrack?.artist ?? "",
              hasTrack: Boolean(s.currentTrack),
              isPlaying: s.isPlaying
            }
          });
        } else if (data.type === "control" && data.action) {
          handleControl(data.action);
        }
      };
    }

    return () => {
      window.removeEventListener("sangeet:desktop-pet-control", onPetControl);
      channel?.close();
      channelRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onDock = () => setDetached(false);
    window.addEventListener("sangeet:desktop-pet-docked", onDock);
    return () => window.removeEventListener("sangeet:desktop-pet-docked", onDock);
  }, []);

  useEffect(() => {
    if (!detached || !popupRef.current) return;
    const timer = window.setInterval(() => {
      if (popupRef.current?.closed) {
        popupRef.current = null;
        setDetached(false);
      }
    }, 600);
    return () => window.clearInterval(timer);
  }, [detached]);

  const closePipWindow = () => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.close();
    }
    pipWindowRef.current = null;
    setPipContainer(null);
    setDetached(false);
  };

  const enableInAppFloat = () => {
    const x = Math.max(16, window.innerWidth - 300);
    const y = Math.max(80, window.innerHeight - 190);
    setFloatingPos({ x, y });
    setCollapsed(false);
  };

  const openDocumentPiP = async (): Promise<boolean> => {
    const pip = getDocumentPiP();
    if (!pip?.requestWindow) return false;
    try {
      const pipWin = await pip.requestWindow({ width: 280, height: 210 });
      pipWindowRef.current = pipWin;
      pipWin.document.title = "Melo · Sangeet";
      copyDocumentStyles(pipWin.document);
      pipWin.document.documentElement.className = document.documentElement.className;
      pipWin.document.body.style.margin = "0";
      pipWin.document.body.style.padding = "0";
      pipWin.document.body.style.background = "#0f0f12";
      pipWin.document.body.style.overflow = "hidden";

      const mount = pipWin.document.createElement("div");
      mount.style.width = "100%";
      mount.style.height = "100%";
      pipWin.document.body.appendChild(mount);

      pipWin.addEventListener("pagehide", () => {
        pipWindowRef.current = null;
        setPipContainer(null);
        setDetached(false);
      });

      setPipContainer(mount);
      setDetached(true);
      setFloatingPos(null);
      showToast("Melo is floating on top · drag anywhere across tabs & apps", "success");
      return true;
    } catch (err) {
      console.warn("Document PiP unavailable/cancelled:", err);
      return false;
    }
  };

  const openFloatingPet = async () => {
    // 1. Native Rust Windows app: open transparent always-on-top desktop window
    const bridge = getWindowsBridge();
    if (bridge?.openDesktopPet) {
      try {
        await bridge.openDesktopPet();
        setDetached(true);
        setFloatingPos(null);
        showToast("Melo is floating on your desktop · close it to dock again", "success");
      } catch (err) {
        console.error("openDesktopPet failed:", err);
        enableInAppFloat();
        showToast("Melo is floating in-app", "default");
      }
      return;
    }

    // 2. Chrome/Edge Web: Document Picture-in-Picture (true always-on-top across all tabs & apps!)
    if (getDocumentPiP()?.requestWindow) {
      const opened = await openDocumentPiP();
      if (opened) return;
    }

    // 3. Fallback for other browsers / Electron: compact popup window
    const popup = window.open(
      "/pet",
      "sangeet-desktop-pet",
      "width=280,height=220,resizable=no,menubar=no,toolbar=no,location=no,status=no"
    );
    if (popup && !popup.closed) {
      popupRef.current = popup;
      setDetached(true);
      setFloatingPos(null);
      showToast("Melo opened in a floating window", "success");
    } else {
      // 4. Final fallback: in-app draggable floating companion
      enableInAppFloat();
      showToast("Melo is floating in-app · drag anywhere", "default");
    }
  };

  const handleFloatPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const startOrigin = floatingPos ?? { x: rect.left, y: rect.top };
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: startOrigin.x,
      originY: startOrigin.y,
      moved: false
    };
  };

  const handleFloatPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    if (!dragRef.current.moved) return;
    const nextX = Math.max(12, Math.min(window.innerWidth - 284, dragRef.current.originX + dx));
    const nextY = Math.max(12, Math.min(window.innerHeight - 88, dragRef.current.originY + dy));
    setFloatingPos({ x: nextX, y: nextY });
  };

  const handleFloatPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    const { moved } = dragRef.current;
    dragRef.current = null;
    if (!moved) return;

    // If dragged right to the top/side edge of the browser window, pop out into always-on-top PiP/desktop!
    const nearEdge =
      e.clientY <= 24 ||
      e.clientX <= 24 ||
      e.clientX >= window.innerWidth - 24 ||
      e.clientY >= window.innerHeight - 24;
    if (nearEdge) {
      void openFloatingPet();
    }
  };

  const pipPortal =
    pipContainer &&
    createPortal(
      <div
        className="flex h-screen w-screen flex-col justify-between bg-[#0f0f12] p-3.5 text-white select-none"
        style={{ fontFamily: 'var(--font-sangeet-sans), "Poppins", sans-serif' }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <MeloPetSprite isPlaying={isPlaying} hasTrack={hasTrack} size="sm" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-encore-accent">
                Melo · {hasTrack ? (isPlaying ? "Vibing" : "Chilling") : "Idle"}
              </p>
              <p className="truncate text-xs font-semibold text-white" title={title}>
                {hasTrack ? title : "Ready when you are"}
              </p>
              <p className="truncate text-[11px] text-white/60" title={artist}>
                {hasTrack ? artist : "Always on top"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closePipWindow}
            aria-label="Dock Melo back"
            title="Dock back into Sangeet"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/75 transition-colors hover:bg-white/20 hover:text-white"
          >
            <IconX size={14} stroke={2} />
          </button>
        </div>

        <div className="flex items-center justify-center py-1">
          <MeloPetSprite isPlaying={isPlaying} hasTrack={hasTrack} size="lg" />
        </div>

        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={toggleShuffle}
            aria-label="Toggle shuffle"
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/10",
              shuffle ? "text-encore-accent" : "text-white/65"
            )}
          >
            <IconArrowsShuffle size={14} stroke={1.9} />
          </button>
          <button
            type="button"
            onClick={prevTrack}
            aria-label="Previous track"
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10"
          >
            <IconArrowLeft size={16} stroke={1.9} />
          </button>
          <button
            type="button"
            disabled={!hasTrack}
            onClick={togglePlay}
            aria-label={isPlaying ? "Pause" : "Play"}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-encore-accent text-white transition-transform active:scale-90 disabled:opacity-40"
          >
            {isPlaying ? (
              <IconPlayerPauseFilled size={16} />
            ) : (
              <IconPlayerPlayFilled size={16} className="translate-x-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void nextTrack()}
            aria-label="Next track"
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10"
          >
            <IconArrowRight size={16} stroke={1.9} />
          </button>
          <button
            type="button"
            onClick={cycleRepeat}
            aria-label="Cycle repeat"
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/10",
              repeat !== "off" ? "text-encore-accent" : "text-white/65"
            )}
          >
            <IconRepeat size={14} stroke={1.9} />
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? "Unmute" : "Mute"}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/10",
              isMuted ? "text-amber-400" : "text-white/65"
            )}
          >
            {isMuted ? <IconVolumeOff size={14} stroke={1.9} /> : <IconVolume size={14} stroke={1.9} />}
          </button>
        </div>
      </div>,
      pipContainer
    );

  if (detached) {
    return <>{pipPortal}</>;
  }

  return (
    <>
      {pipPortal}
      <aside
        aria-label="Sangeet desktop companion"
        onPointerDown={handleFloatPointerDown}
        onPointerMove={handleFloatPointerMove}
        onPointerUp={handleFloatPointerUp}
        style={
          floatingPos
            ? { left: `${floatingPos.x}px`, top: `${floatingPos.y}px`, right: "auto", bottom: "auto" }
            : undefined
        }
        className={cn(
          "fixed z-30 hidden cursor-grab active:cursor-grabbing xl:flex",
          floatingPos
            ? ""
            : cn("bottom-[94px] right-5", panelOpen && "xl:right-[344px]")
        )}
      >
        {collapsed ? (
          <button
            type="button"
            aria-label="Expand music companion"
            title="Expand music companion"
            onClick={() => setCollapsed(false)}
            className="sangeet-pet-shell flex h-[58px] w-[58px] items-center justify-center rounded-full border border-encore-hairline bg-encore-elevated shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-encore-accent"
          >
            <MeloPetSprite isPlaying={isPlaying} hasTrack={hasTrack} size="sm" />
          </button>
        ) : (
          <div className="sangeet-pet-shell flex w-[276px] items-center gap-3 rounded-2xl border border-encore-hairline bg-encore-elevated px-3 py-2.5 shadow-lg">
            <MeloPetSprite isPlaying={isPlaying} hasTrack={hasTrack} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-encore-accent">
                Melo
              </p>
              <p className="truncate text-xs font-semibold text-encore-text">
                {hasTrack ? title : "Ready when you are"}
              </p>
              <p className="truncate text-[11px] text-encore-subdued">
                {hasTrack ? (isPlaying ? `Listening · ${artist}` : artist) : "Drag or pop out"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={!hasTrack}
                aria-label={isPlaying ? "Pause music" : "Play music"}
                title={isPlaying ? "Pause · Space" : "Play · Space"}
                onClick={togglePlay}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-encore-hairline bg-encore-tinted text-encore-accent transition-[background-color,transform] duration-150 hover:bg-encore-tinted-highlight active:scale-90 disabled:opacity-40"
              >
                {isPlaying ? (
                  <IconPlayerPauseFilled className="h-4 w-4" />
                ) : (
                  <IconPlayerPlayFilled className="h-4 w-4 translate-x-0.5" />
                )}
              </button>
              <button
                type="button"
                aria-label="Float Melo over all tabs and apps"
                title="Float Melo over all tabs & apps"
                onClick={openFloatingPet}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-encore-hairline text-encore-subdued transition-[background-color,color,transform] duration-150 hover:bg-encore-base hover:text-encore-text active:scale-90"
              >
                <IconArrowsDiagonal className="h-4 w-4" stroke={1.8} />
              </button>
              {floatingPos ? (
                <button
                  type="button"
                  aria-label="Dock pet back to corner"
                  title="Dock Melo back to corner"
                  onClick={() => setFloatingPos(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-encore-accent transition-[background-color,color] duration-150 hover:bg-encore-base"
                >
                  <IconPin className="h-4 w-4" stroke={1.8} />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Minimize music companion"
                  title="Minimize companion"
                  onClick={() => setCollapsed(true)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-encore-muted transition-[background-color,color] duration-150 hover:bg-encore-base hover:text-encore-text"
                >
                  <IconChevronDown className="h-4 w-4" stroke={1.8} />
                </button>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
