"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  GripVertical,
  Heart,
  ListMusic,
  Loader2,
  Mic2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume1,
  Volume2,
  VolumeX
} from "lucide-react";
import { usePlayerStore } from "@/store/player-store";
import { useLibraryStore } from "@/store/library-store";
import { useLyricsStore } from "@/store/lyrics-store";
import { useOfflineStore } from "@/store/offline-store";
import { useUIStore } from "@/store/ui-store";
import { useToastStore } from "@/store/toast-store";
import { usePlatform } from "@/lib/platform";
import { useClickOutside } from "@/lib/use-click-outside";
import { getActiveLyricIndex } from "@/lib/lyrics-parser";
import { TrackArtwork } from "@/components/music/track-artwork";
import { SangeetLogo } from "@/components/ui/sangeet-logo";
import { FormatBadge } from "@/components/player/format-badge";
import { cn, formatTime } from "@/lib/utils";
import {
  buildYouTubeMusicGradient,
  buildYouTubeSheetGradient,
  useArtworkColor
} from "@/lib/use-artwork-color";

const SLEEP_OPTIONS = [
  { label: "Off", minutes: null as number | null },
  { label: "15 min", minutes: 15 },
  { label: "30 min", minutes: 30 },
  { label: "45 min", minutes: 45 },
  { label: "60 min", minutes: 60 }
];

type PanelTab = "lyrics" | "queue";
type GestureAxis = "none" | "vertical" | "horizontal";
type SwipePhase = "idle" | "exiting" | "entering";

export function FullscreenPlayer() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "f" || e.key === "F") {
        if (usePlayerStore.getState().currentTrack) {
          setOpen((v) => !v);
        }
      }
    };
    window.addEventListener("sangeet:open-fullscreen", onOpen);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("sangeet:open-fullscreen", onOpen);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  if (!open) return null;
  return <FullscreenPlayerInner onClosed={() => setOpen(false)} />;
}

function FullscreenPlayerInner({ onClosed }: { onClosed: () => void }) {
  const { isWeb } = usePlatform();
  const [open, setOpen] = useState(true);
  const [entered, setEntered] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activePanel, setActivePanel] = useState<PanelTab>("queue");
  const [scrubTime, setScrubTime] = useState<number | null>(null);
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dragY, setDragY] = useState(0);
  const [drawerDragY, setDrawerDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const [isSwipingX, setIsSwipingX] = useState(false);
  const [swipePhase, setSwipePhase] = useState<SwipePhase>("idle");

  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const sleepWrapRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const swipeTimerRef = useRef<number | null>(null);
  const swipeRafRef = useRef<number | null>(null);
  const [seekFlash, setSeekFlash] = useState<"back" | "forward" | null>(null);
  const seekFlashTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: "back" | "forward" } | null>(
    null
  );

  const triggerDoubleSeek = useCallback((side: "back" | "forward") => {
    const state = usePlayerStore.getState();
    const maxDur =
      state.duration > 0 ? state.duration : state.currentTrack?.duration || 0;
    const nextPos =
      side === "back"
        ? Math.max(0, state.currentTime - 5)
        : Math.min(maxDur, state.currentTime + 5);
    state.requestSeek(nextPos);
    setSeekFlash(side);
    if (seekFlashTimerRef.current) {
      window.clearTimeout(seekFlashTimerRef.current);
    }
    seekFlashTimerRef.current = window.setTimeout(() => {
      setSeekFlash(null);
    }, 550);
  }, []);
  const gestureAxisRef = useRef<GestureAxis>("none");
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastX: 0,
    lastY: 0,
    fromHeader: false,
    canSwipeHorizontal: false,
    innerScrollEl: null as HTMLElement | null
  });

  const lyrics = useLyricsStore((s) => s.lyrics);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const muted = usePlayerStore((s) => s.muted);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const autoplayRadio = usePlayerStore((s) => s.autoplayRadio);
  const setAutoplayRadio = usePlayerStore((s) => s.setAutoplayRadio);
  const sleepTimerEndsAt = usePlayerStore((s) => s.sleepTimerEndsAt);
  const sleepAtTrackEnd = usePlayerStore((s) => s.sleepAtTrackEnd);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const prevTrack = usePlayerStore((s) => s.prevTrack);
  const requestSeek = usePlayerStore((s) => s.requestSeek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);
  const setSleepAtTrackEnd = usePlayerStore((s) => s.setSleepAtTrackEnd);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const moveQueueItem = usePlayerStore((s) => s.moveQueueItem);
  const [dragQueueIdx, setDragQueueIdx] = useState<number | null>(null);
  const [overQueueIdx, setOverQueueIdx] = useState<number | null>(null);

  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const toggleLike = useLibraryStore((s) => s.toggleLike);

  const offlineItems = useOfflineStore((s) => s.items);
  const nativeOfflineItems = useOfflineStore((s) => s.nativeItems);
  const activeDownloads = useOfflineStore((s) => s.downloads);
  const downloadTrackOneClick = useOfflineStore((s) => s.downloadTrackOneClick);
  const exportOfflineTrack = useOfflineStore((s) => s.exportOfflineTrack);

  const openDownloadAppModal = useUIStore((s) => s.openDownloadAppModal);
  const showToast = useToastStore((s) => s.showToast);

  const artworkColor = useArtworkColor(currentTrack?.id, currentTrack?.thumbnail);
  const playerGradient = buildYouTubeMusicGradient(artworkColor);
  const drawerGradient = buildYouTubeSheetGradient(artworkColor);

  const closeSleep = useCallback(() => setSleepMenuOpen(false), []);
  useClickOutside(sleepWrapRef, sleepMenuOpen, closeSleep);

  const clearSwipeTimers = useCallback(() => {
    if (swipeTimerRef.current !== null) {
      window.clearTimeout(swipeTimerRef.current);
      swipeTimerRef.current = null;
    }
    if (swipeRafRef.current !== null) {
      window.cancelAnimationFrame(swipeRafRef.current);
      swipeRafRef.current = null;
    }
  }, []);

  const dismissAnimated = useCallback(() => {
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
    }
    clearSwipeTimers();
    setSleepMenuOpen(false);
    setIsDragging(false);
    setIsSwipingX(false);
    setSwipePhase("idle");
    setSwipeX(0);
    setIsClosing(true);
    dismissTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      setIsClosing(false);
      setEntered(false);
      setDragY(0);
      dismissTimerRef.current = null;
      onClosed();
    }, 260);
  }, [clearSwipeTimers, onClosed]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
      clearSwipeTimers();
    };
  }, [clearSwipeTimers]);

  useEffect(() => {
    if (!open) {
      setEntered(false);
      setDragY(0);
      setIsDragging(false);
      setIsClosing(false);
      setSwipeX(0);
      setIsSwipingX(false);
      setSwipePhase("idle");
      gestureAxisRef.current = "none";
      return;
    }
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => {
    if (!sleepTimerEndsAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerEndsAt]);

  useEffect(() => {
    const onOpen = () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      clearSwipeTimers();
      setIsClosing(false);
      setDragY(0);
      setSwipeX(0);
      setSwipePhase("idle");
      setOpen(true);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") {
        dismissAnimated();
      }
    };
    window.addEventListener("sangeet:open-fullscreen", onOpen);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("sangeet:open-fullscreen", onOpen);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [dismissAnimated, clearSwipeTimers]);

  const activeIdx = getActiveLyricIndex(lyrics?.synced ?? [], currentTime);

  useEffect(() => {
    if (open && activePanel === "lyrics") {
      activeLyricRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }
  }, [activeIdx, open, activePanel]);

  const commitTrackSwipe = useCallback(
    (direction: "next" | "prev") => {
      clearSwipeTimers();
      setIsSwipingX(false);
      setSwipePhase("exiting");
      setSwipeX(direction === "next" ? -340 : 340);

      swipeTimerRef.current = window.setTimeout(() => {
        if (direction === "next") {
          void nextTrack();
        } else {
          prevTrack();
        }
        setSwipePhase("entering");
        setSwipeX(direction === "next" ? 110 : -110);

        swipeRafRef.current = window.requestAnimationFrame(() => {
          swipeRafRef.current = window.requestAnimationFrame(() => {
            setSwipePhase("idle");
            setSwipeX(0);
            swipeRafRef.current = null;
          });
        });
        swipeTimerRef.current = null;
      }, 130);
    },
    [clearSwipeTimers, nextTrack, prevTrack]
  );

  const startGesture = useCallback(
    (
      clientX: number,
      clientY: number,
      target: EventTarget | null,
      fromHeader: boolean
    ) => {
      if (isClosing || swipePhase !== "idle") return;
      if (
        target instanceof HTMLElement &&
        (target.closest('input[type="range"]') ||
          target.closest("[data-sleep-popover]") ||
          (target.closest("button") && !target.closest("[data-artwork-stage]")))
      ) {
        return;
      }

      const innerScrollEl =
        target instanceof HTMLElement
          ? target.closest<HTMLElement>("[data-panel-scroll]")
          : null;
      const inRightPanel =
        target instanceof HTMLElement &&
        Boolean(target.closest("[data-right-panel]"));
      const inPlayerArea =
        target instanceof HTMLElement &&
        Boolean(target.closest("[data-artwork-stage], [data-player-column]"));
      const canSwipeHorizontal =
        !fromHeader && !inRightPanel && (!drawerOpen || inPlayerArea);

      gestureAxisRef.current = "none";
      dragRef.current = {
        active: true,
        startX: clientX,
        startY: clientY,
        startTime: performance.now(),
        lastX: 0,
        lastY: 0,
        fromHeader,
        canSwipeHorizontal,
        innerScrollEl
      };
    },
    [isClosing, swipePhase, drawerOpen]
  );

  const moveGesture = useCallback((clientX: number, clientY: number) => {
    const state = dragRef.current;
    if (!state.active) return;
    const dx = clientX - state.startX;
    const dy = clientY - state.startY;

    if (gestureAxisRef.current === "none") {
      if (Math.abs(dx) <= 10 && Math.abs(dy) <= 10) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        if (!state.canSwipeHorizontal) {
          state.active = false;
          return;
        }
        gestureAxisRef.current = "horizontal";
        setIsSwipingX(true);
      } else {
        const atTop =
          state.fromHeader ||
          ((!scrollContainerRef.current ||
            scrollContainerRef.current.scrollTop <= 0) &&
            (!state.innerScrollEl || state.innerScrollEl.scrollTop <= 0));
        if (dy > 0 && atTop) {
          gestureAxisRef.current = "vertical";
          setIsDragging(true);
        } else if (dy < 0 && !state.innerScrollEl) {
          gestureAxisRef.current = "vertical";
          setIsDragging(true);
        } else {
          state.active = false;
          return;
        }
      }
    }

    if (gestureAxisRef.current === "horizontal") {
      const clampedX = Math.max(-220, Math.min(220, dx));
      state.lastX = clampedX;
      setSwipeX(clampedX);
      return;
    }

    if (gestureAxisRef.current === "vertical") {
      state.lastY = dy;
      if (!drawerOpen) {
        if (dy > 0) {
          setDragY(dy);
          setDrawerDragY(0);
        } else {
          setDragY(0);
          setDrawerDragY(Math.max(-220, dy));
        }
      } else {
        setDragY(0);
        setDrawerDragY(Math.max(0, Math.min(360, dy)));
      }
    }
  }, [drawerOpen]);

  const endGesture = useCallback(() => {
    const state = dragRef.current;
    if (!state.active) return;

    const axis = gestureAxisRef.current;
    const finalX = state.lastX;
    const finalY = state.lastY;
    const elapsed = Math.max(1, performance.now() - state.startTime);

    state.active = false;
    gestureAxisRef.current = "none";

    if (axis === "horizontal") {
      const vx = finalX / elapsed;
      if (finalX < -54 || (finalX < -22 && vx < -0.4)) {
        commitTrackSwipe("next");
      } else if (finalX > 54 || (finalX > 22 && vx > 0.4)) {
        commitTrackSwipe("prev");
      } else {
        setIsSwipingX(false);
        setSwipeX(0);
      }
      return;
    }

    if (axis === "vertical") {
      const vy = finalY / elapsed;
      setIsDragging(false);
      setDrawerDragY(0);
      if (drawerOpen) {
        if (finalY > 75 || vy > 0.45) {
          setDragY(0);
          setDrawerOpen(false);
        } else {
          setDragY(0);
        }
      } else if (finalY > 105 || vy > 0.55) {
        dismissAnimated();
      } else if (finalY < -50 || vy < -0.38) {
        setDragY(0);
        setDrawerOpen(true);
        setActivePanel("queue");
      } else {
        setDragY(0);
      }
    }
  }, [commitTrackSwipe, dismissAnimated, drawerOpen]);

  // Safety guard: never leave mouse drag stuck if pointer is released outside window or window blurs
  useEffect(() => {
    if (!open) return;
    const cancelStuckDrag = () => endGesture();
    window.addEventListener("pointerup", cancelStuckDrag);
    window.addEventListener("pointercancel", cancelStuckDrag);
    window.addEventListener("blur", cancelStuckDrag);
    return () => {
      window.removeEventListener("pointerup", cancelStuckDrag);
      window.removeEventListener("pointercancel", cancelStuckDrag);
      window.removeEventListener("blur", cancelStuckDrag);
    };
  }, [open, endGesture]);

  if (!open || !currentTrack) return null;

  const isLiked = likedTracks.some((t) => t.id === currentTrack.id);
  const isOfflineSaved = Boolean(
    currentTrack.offlineId ||
      offlineItems.some((i) => i.id === `dl_${currentTrack.id}`) ||
      nativeOfflineItems.some((i) => i.id === currentTrack.id)
  );
  const activeDownload = activeDownloads[currentTrack.id];
  const isDownloading = Boolean(
    activeDownload && activeDownload.status === "downloading"
  );

  const safeDuration = duration > 0 ? duration : currentTrack.duration || 0;
  const displayedTime = scrubTime !== null ? scrubTime : currentTime;
  const remainingTime = Math.max(0, safeDuration - displayedTime);
  const progressPct =
    safeDuration > 0 ? Math.min(100, (displayedTime / safeDuration) * 100) : 0;
  const effectiveVolume = muted ? 0 : volume;

  const sleepRemainingSec = sleepTimerEndsAt
    ? Math.max(0, Math.ceil((sleepTimerEndsAt - nowMs) / 1000))
    : 0;
  const sleepLabel = sleepAtTrackEnd
    ? "End of track"
    : sleepTimerEndsAt
      ? `${Math.floor(sleepRemainingSec / 60)}:${String(sleepRemainingSec % 60).padStart(2, "0")}`
      : "Sleep timer";
  const hasSleepTimer = Boolean(sleepTimerEndsAt || sleepAtTrackEnd);

  const progress = Math.min(1, dragY / 320);
  const veilAlpha = isClosing || !entered ? 0 : 0.72 * (1 - progress);

  const sheetTransform = isClosing
    ? "translate3d(0, 100%, 0) scale(0.92)"
    : !entered
      ? "translate3d(0, 28px, 0) scale(0.98)"
      : dragY > 0
        ? `translate3d(0, ${dragY}px, 0) scale(${(1 - progress * 0.065).toFixed(4)})`
        : "translate3d(0, 0, 0) scale(1)";
  const sheetRadius = isClosing
    ? "30px"
    : dragY > 0
      ? `${Math.round(progress * 30)}px`
      : "0px";
  const sheetOpacity = isClosing
    ? 0
    : !entered
      ? 0
      : Number((1 - progress * 0.25).toFixed(3));

  const artworkTransition =
    isSwipingX || swipePhase === "entering"
      ? "none"
      : swipePhase === "exiting"
        ? "transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease"
        : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease";
  const artworkOpacity =
    swipePhase === "exiting" || swipePhase === "entering"
      ? 0
      : Number(Math.max(0.45, 1 - Math.abs(swipeX) / 360).toFixed(3));
  const artworkTransform = `translate3d(${swipeX}px, 0, 0) rotate(${(swipeX * 0.02).toFixed(2)}deg)`;
  const swipeIndicatorOpacity = Math.min(
    1,
    Math.max(0, (Math.abs(swipeX) - 24) / 48)
  );

  const handleDownloadAction = async () => {
    if (isWeb) {
      dismissAnimated();
      openDownloadAppModal(
        `Download "${currentTrack.title}" in 1 click using the Sangeet Android APK or Windows Rust app.`
      );
      return;
    }
    if (isOfflineSaved) {
      const targetId =
        currentTrack.offlineId ||
        offlineItems.find((i) => i.id === `dl_${currentTrack.id}`)?.id ||
        currentTrack.id;
      const ok = await exportOfflineTrack(targetId);
      showToast(
        ok ? `Saved "${currentTrack.title}" to device` : "Already saved offline",
        ok ? "success" : "default"
      );
      return;
    }
    showToast(`Downloading "${currentTrack.title}"...`);
    const ok = await downloadTrackOneClick(currentTrack);
    showToast(
      ok
        ? `Downloaded "${currentTrack.title}" for offline playback`
        : "Download could not complete",
      ok ? "success" : "error"
    );
  };

  return (
    <>
      {/* Lightweight GPU-composited backdrop veil */}
      <div
        aria-hidden="true"
        onClick={dismissAnimated}
        className="fixed inset-0 z-[94]"
        style={{
          backgroundColor: `rgba(0, 0, 0, ${veilAlpha.toFixed(2)})`,
          transition: isDragging ? "none" : "background-color 240ms ease"
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sangeet Cinema Mode"
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) startGesture(t.clientX, t.clientY, e.target, false);
        }}
        onTouchMove={(e) => {
          const t = e.touches[0];
          if (t) moveGesture(t.clientX, t.clientY);
        }}
        onTouchEnd={endGesture}
        onTouchCancel={endGesture}
        onPointerDown={(e) => {
          if (e.pointerType === "touch" || e.button !== 0) return;
          startGesture(e.clientX, e.clientY, e.target, false);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "touch") return;
          if (e.pointerType === "mouse" && e.buttons === 0) {
            if (dragRef.current.active) endGesture();
            return;
          }
          moveGesture(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (e.pointerType === "touch") return;
          endGesture();
        }}
        onPointerCancel={(e) => {
          if (e.pointerType === "touch") return;
          endGesture();
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse" && e.buttons === 0 && dragRef.current.active) {
            endGesture();
          }
        }}
        className="fixed inset-0 z-[95] flex flex-col overflow-hidden text-white will-change-transform"
        style={{
          transform: sheetTransform,
          borderRadius: sheetRadius,
          opacity: sheetOpacity,
          transition: isDragging
            ? "none"
            : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 280ms ease, opacity 260ms ease",
          backgroundColor: "#0f0f0f"
        }}
      >
        {/* Lightweight 120fps YouTube Music radial + linear ambient color gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-[background] duration-500 ease-out"
          style={{ background: playerGradient }}
        />

        {/* Top Bar & Mobile Drag Handle */}
        <header
          onPointerDown={(e) => {
            if (e.pointerType === "touch" || e.button !== 0) return;
            e.stopPropagation();
            startGesture(e.clientX, e.clientY, e.target, true);
          }}
          onTouchStart={(e) => {
            e.stopPropagation();
            const t = e.touches[0];
            if (t) startGesture(t.clientX, t.clientY, e.target, true);
          }}
          className="relative z-10 shrink-0 select-none px-4 pb-2 pt-[max(12px,env(safe-area-inset-top))] sm:px-8 sm:pt-4"
        >
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/25 lg:hidden" />

          {/* Mobile Compact Mini-Player Header when Up Next / Lyrics drawer is open */}
          {drawerOpen && (
            <div className="flex items-center justify-between gap-3 lg:hidden">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Back to player"
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left transition-opacity active:opacity-80"
              >
                <TrackArtwork
                  src={currentTrack.thumbnail}
                  trackId={currentTrack.id}
                  alt={currentTrack.title}
                  className="h-10 w-10 shrink-0 rounded-lg shadow-md"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">
                    {currentTrack.title}
                  </p>
                  <p className="truncate text-xs text-white/65">
                    {currentTrack.artist}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pause" : "Play"}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/20 active:scale-90"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Collapse drawer"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white active:scale-90"
              >
                <ChevronDown className="h-5 w-5" />
              </button>
            </div>
          )}

          <div
            className={cn(
              "items-center justify-between gap-3",
              drawerOpen ? "hidden lg:flex" : "flex"
            )}
          >
            <div className="flex items-center gap-2.5">
              <SangeetLogo className="h-8 w-8" />
              <span className="hidden text-sm font-bold tracking-tight text-white/90 sm:inline">
                Sangeet Cinema
              </span>
              <FormatBadge />
            </div>

            <button
              type="button"
              onClick={dismissAnimated}
              aria-label="Exit fullscreen"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-white/[0.08] px-3.5 text-xs font-semibold text-white backdrop-blur-xl transition-colors hover:bg-white/[0.15] active:scale-95 sm:px-4"
            >
              <ChevronDown className="h-5 w-5 lg:hidden" />
              <Minimize2 className="hidden h-4 w-4 lg:inline" />
              <span className="hidden lg:inline">Minimize</span>
            </button>
          </div>
        </header>

        {/* Main Responsive 2-Column Split on Desktop (lg+) / Single Column on Mobile */}
        <div
          ref={scrollContainerRef}
          className={cn(
            "relative z-10 mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col pt-2 lg:grid lg:grid-cols-[minmax(340px,460px)_1fr] lg:items-center lg:gap-12 lg:overflow-hidden lg:px-8 lg:py-6",
            !drawerOpen
              ? "overflow-y-auto px-5 pb-3 sm:px-8"
              : "overflow-hidden px-0 pb-0"
          )}
        >
          {/* Left Column: Swipeable Artwork + Metadata + Scrub + Transport + Volume + Utility Strip */}
          <div
            data-player-column
            className={cn(
              "mx-auto flex w-full max-w-[420px] flex-col items-center lg:mx-0 lg:max-w-none lg:items-stretch",
              drawerOpen && "hidden lg:flex"
            )}
          >
            {/* Swipeable Artwork Stage — Double-click / Double-tap left (-5s) or right (+5s) like YouTube */}
            <div
              data-artwork-stage
              onDragStart={(e) => e.preventDefault()}
              onDoubleClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const side =
                  e.clientX - rect.left < rect.width / 2 ? "back" : "forward";
                triggerDoubleSeek(side);
              }}
              onTouchEnd={(e) => {
                const t = e.changedTouches[0];
                if (!t) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const side =
                  t.clientX - rect.left < rect.width / 2 ? "back" : "forward";
                const now = performance.now();
                if (
                  lastTapRef.current &&
                  lastTapRef.current.side === side &&
                  now - lastTapRef.current.time < 300
                ) {
                  lastTapRef.current = null;
                  triggerDoubleSeek(side);
                } else {
                  lastTapRef.current = { time: now, side };
                }
              }}
              className="relative mx-auto w-full max-w-[260px] cursor-grab select-none touch-pan-y active:cursor-grabbing sm:max-w-[300px] lg:max-w-[310px] xl:max-w-[340px]"
            >
              {/* YouTube-style double-tap / double-click -5s / +5s feedback overlay */}
              {seekFlash && (
                <div
                  aria-live="polite"
                  className={cn(
                    "pointer-events-none absolute top-1/2 z-30 flex -translate-y-1/2 items-center gap-1.5 rounded-full bg-black/75 px-4 py-2 text-xs font-bold text-white backdrop-blur-md",
                    seekFlash === "back" ? "left-4" : "right-4"
                  )}
                >
                  {seekFlash === "back" ? (
                    <>
                      <RotateCcw className="h-4 w-4 text-encore-accent" />
                      <span>-5s</span>
                    </>
                  ) : (
                    <>
                      <span>+5s</span>
                      <RotateCw className="h-4 w-4 text-encore-accent" />
                    </>
                  )}
                </div>
              )}
              {/* Floating directional swipe indicators */}
              {swipeX < -24 && swipePhase !== "entering" && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute right-2 top-1/2 z-20 flex -translate-y-1/2 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold shadow-[var(--shadow-elevated)] backdrop-blur-xl transition-colors duration-150",
                    swipeX <= -72
                      ? "bg-encore-accent text-white"
                      : "bg-[#181716]/85 text-white/90"
                  )}
                  style={{ opacity: swipeIndicatorOpacity }}
                >
                  <span>Next</span>
                  <SkipForward className="h-3.5 w-3.5 fill-current" />
                </div>
              )}

              {swipeX > 24 && swipePhase !== "entering" && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute left-2 top-1/2 z-20 flex -translate-y-1/2 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold shadow-[var(--shadow-elevated)] backdrop-blur-xl transition-colors duration-150",
                    swipeX >= 72
                      ? "bg-encore-accent text-white"
                      : "bg-[#181716]/85 text-white/90"
                  )}
                  style={{ opacity: swipeIndicatorOpacity }}
                >
                  <SkipBack className="h-3.5 w-3.5 fill-current" />
                  <span>Previous</span>
                </div>
              )}

              {/* Large Artwork Frame — rounded-[24px], zero harsh border */}
              <div
                className="aspect-square w-full overflow-hidden rounded-[24px] shadow-[var(--shadow-elevated)] will-change-transform"
                style={{
                  transform: artworkTransform,
                  opacity: artworkOpacity,
                  transition: artworkTransition
                }}
              >
                <TrackArtwork
                  src={currentTrack.thumbnail}
                  trackId={currentTrack.id}
                  alt={currentTrack.title}
                  loading="eager"
                  className="pointer-events-none h-full w-full"
                  iconClassName="h-14 w-14"
                />
              </div>
            </div>

            {/* Track Title + Artist + Like */}
            <div className="mt-6 flex w-full max-w-[380px] items-center justify-between gap-3 lg:mx-auto">
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.02em] text-white sm:text-2xl">
                  {currentTrack.title}
                </h1>
                <p className="mt-0.5 truncate text-sm font-medium text-white/65">
                  {currentTrack.artist}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleLike(currentTrack)}
                aria-label={isLiked ? "Unlike track" : "Like track"}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/[0.08] active:scale-90"
              >
                <Heart
                  className={cn(
                    "h-5 w-5 transition-colors",
                    isLiked
                      ? "fill-encore-accent text-encore-accent"
                      : "text-white/75 hover:text-white"
                  )}
                />
              </button>
            </div>

            {/* Slim Scrubbable Seek Bar with Elapsed & Remaining Time */}
            <div className="mt-4 w-full max-w-[380px] lg:mx-auto">
              <div className="group relative flex h-5 items-center">
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.18] transition-[height] duration-150 group-hover:h-1.5">
                  <div
                    className="h-full rounded-full bg-white transition-colors group-hover:bg-encore-accent"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={safeDuration || 100}
                  step={0.5}
                  value={Math.min(displayedTime, safeDuration || 100)}
                  onPointerDown={() => setScrubTime(currentTime)}
                  onChange={(e) => setScrubTime(Number(e.target.value))}
                  onPointerUp={(e) => {
                    const val = Number((e.target as HTMLInputElement).value);
                    setScrubTime(null);
                    requestSeek(val);
                  }}
                  onKeyUp={(e) => {
                    const val = Number((e.target as HTMLInputElement).value);
                    setScrubTime(null);
                    requestSeek(val);
                  }}
                  aria-label="Seek position"
                  className="encore-slider absolute inset-0 h-full w-full"
                />
              </div>
              <div className="mt-1 flex justify-between font-mono text-[11px] font-medium tabular-nums text-white/55">
                <span>{formatTime(displayedTime)}</span>
                <span>-{formatTime(remainingTime)}</span>
              </div>
            </div>

            {/* Crisp 5-Button Transport Controls (Double-click/tap artwork left/right for ±5s) */}
            <div className="mt-3 flex w-full max-w-[380px] items-center justify-between lg:mx-auto">
              <button
                type="button"
                onClick={toggleShuffle}
                aria-label="Shuffle"
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-white/[0.08] active:scale-90",
                  shuffle ? "text-encore-accent" : "text-white/65 hover:text-white"
                )}
              >
                <Shuffle className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={prevTrack}
                aria-label="Previous"
                className="flex h-12 w-12 items-center justify-center rounded-full text-white transition-colors hover:bg-white/[0.08] active:scale-90"
              >
                <SkipBack className="h-7 w-7 fill-current" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pause" : "Play"}
                className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-[#0d0c0b] shadow-[var(--shadow-elevated)] transition-transform hover:scale-[1.03] active:scale-95"
              >
                {isBuffering ? (
                  <Loader2 className="h-7 w-7 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-7 w-7 fill-current" />
                ) : (
                  <Play className="h-7 w-7 translate-x-0.5 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void nextTrack()}
                aria-label="Next"
                className="flex h-12 w-12 items-center justify-center rounded-full text-white transition-colors hover:bg-white/[0.08] active:scale-90"
              >
                <SkipForward className="h-7 w-7 fill-current" />
              </button>
              <button
                type="button"
                onClick={cycleRepeat}
                aria-label={`Repeat: ${repeat}`}
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-white/[0.08] active:scale-90",
                  repeat !== "off"
                    ? "text-encore-accent"
                    : "text-white/65 hover:text-white"
                )}
              >
                {repeat === "one" ? (
                  <Repeat1 className="h-5 w-5" />
                ) : (
                  <Repeat className="h-5 w-5" />
                )}
              </button>
            </div>

            {/* Volume Slider (Tablet / Desktop) */}
            <div className="mt-4 hidden w-full max-w-[380px] items-center gap-2.5 sm:flex lg:mx-auto">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "Unmute" : "Mute"}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/65 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                {effectiveVolume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : effectiveVolume < 50 ? (
                  <Volume1 className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <div className="group relative flex h-4 flex-1 items-center">
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.18]">
                  <div
                    className="h-full rounded-full bg-white/85 transition-colors group-hover:bg-[#d6a648]"
                    style={{ width: `${effectiveVolume}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={effectiveVolume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="Volume"
                  className="encore-slider absolute inset-0 h-full w-full"
                />
              </div>
              <span className="w-8 text-right font-mono text-[11px] tabular-nums text-white/55">
                {effectiveVolume}%
              </span>
            </div>

            {/* Utility Strip: Sleek Lyrics Pill (mobile), Sleep Timer Popover & ONE Single Download Button */}
            <div className="mt-4 flex w-full max-w-[380px] flex-wrap items-center justify-center gap-2.5 lg:mx-auto">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(true);
                  setActivePanel("lyrics");
                }}
                aria-label="Open Lyrics"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-white/[0.07] px-4 py-2 text-xs font-medium text-white/85 transition-colors hover:bg-white/[0.13] active:scale-95 lg:hidden"
              >
                <Mic2 className="h-3.5 w-3.5 text-[#d6a648]" />
                <span>Lyrics</span>
              </button>

              <div ref={sleepWrapRef} className="relative">
                <button
                  type="button"
                  onClick={() => setSleepMenuOpen((v) => !v)}
                  aria-label="Sleep Timer"
                  aria-expanded={sleepMenuOpen}
                  className={cn(
                    "inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-colors",
                    hasSleepTimer
                      ? "bg-encore-tinted text-encore-accent"
                      : "bg-white/[0.07] text-white/85 hover:bg-white/[0.13]"
                  )}
                >
                  <Moon className="h-3.5 w-3.5" />
                  <span className={cn(sleepTimerEndsAt && "font-mono tabular-nums")}>
                    {sleepLabel}
                  </span>
                </button>

                {sleepMenuOpen && (
                  <div
                    data-sleep-popover
                    className="absolute bottom-12 left-1/2 z-50 w-48 -translate-x-1/2 rounded-2xl bg-[#181716]/95 p-1.5 shadow-[var(--shadow-elevated)] backdrop-blur-2xl"
                  >
                    <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/50">
                      Sleep timer
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSleepAtTrackEnd(true);
                        setSleepMenuOpen(false);
                        showToast("Sleep timer: end of track", "success");
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium text-white/90 transition-colors hover:bg-white/[0.08]"
                    >
                      <span>End of track</span>
                      {sleepAtTrackEnd && (
                        <Check className="h-3.5 w-3.5 text-[#d6a648]" />
                      )}
                    </button>
                    {SLEEP_OPTIONS.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => {
                          if (opt.minutes === null) {
                            setSleepAtTrackEnd(false);
                          }
                          setSleepTimer(opt.minutes);
                          setSleepMenuOpen(false);
                          showToast(
                            opt.minutes
                              ? `Sleep timer set for ${opt.minutes} min`
                              : "Sleep timer off",
                            opt.minutes ? "success" : "default"
                          );
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium text-white/90 transition-colors hover:bg-white/[0.08]"
                      >
                        <span>{opt.label}</span>
                        {opt.minutes === null && !hasSleepTimer && (
                          <Check className="h-3.5 w-3.5 text-[#d6a648]" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={isDownloading}
                onClick={() => void handleDownloadAction()}
                aria-label="Download track"
                className={cn(
                  "inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-colors disabled:opacity-60",
                  isOfflineSaved
                    ? "bg-[#e2363e]/25 text-[#d6a648]"
                    : "bg-white/[0.07] text-white/85 hover:bg-white/[0.13]"
                )}
              >
                {isDownloading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#d6a648]" />
                    <span className="font-mono tabular-nums">
                      {activeDownload ? `${activeDownload.progress}%` : "Downloading"}
                    </span>
                  </>
                ) : isOfflineSaved ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#d6a648]" />
                    <span>Saved</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Column: Live Synced Lyrics & Up Next Queue (seamless color-matched drawer on mobile, transparent on desktop) */}
          <div
            data-right-panel
            className={cn(
              "flex min-h-0 w-full flex-1 flex-col overflow-hidden lg:h-full lg:max-h-[78vh] lg:flex-initial",
              !drawerOpen
                ? "hidden lg:flex"
                : "mt-1 flex rounded-t-[24px] border-t border-white/[0.08] bg-[image:var(--drawer-bg)] px-4 pt-3 lg:mt-0 lg:transform-none lg:rounded-none lg:border-0 lg:bg-none lg:px-0 lg:pt-0"
            )}
            style={
              drawerOpen
                ? ({
                    "--drawer-bg": drawerGradient,
                    transform:
                      drawerDragY > 0
                        ? `translate3d(0, ${drawerDragY}px, 0)`
                        : undefined,
                    transition: isDragging
                      ? "none"
                      : "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)"
                  } as React.CSSProperties)
                : undefined
            }
          >
            {/* Mobile YouTube Music Drawer Tab Bar (UP NEXT | LYRICS) */}
            <div className="mb-3 shrink-0 lg:hidden">
              <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-white/30" />
              <div className="grid grid-cols-2 border-b border-white/[0.1]">
                <button
                  type="button"
                  onClick={() => setActivePanel("queue")}
                  className={cn(
                    "relative pb-2.5 text-center text-xs font-semibold uppercase tracking-[0.12em] transition-colors",
                    activePanel === "queue"
                      ? "text-white"
                      : "text-white/55 hover:text-white/80"
                  )}
                >
                  Up Next
                  {activePanel === "queue" && (
                    <span className="absolute inset-x-6 bottom-0 h-[2px] rounded-full bg-white" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel("lyrics")}
                  className={cn(
                    "relative pb-2.5 text-center text-xs font-semibold uppercase tracking-[0.12em] transition-colors",
                    activePanel === "lyrics"
                      ? "text-white"
                      : "text-white/55 hover:text-white/80"
                  )}
                >
                  Lyrics
                  {activePanel === "lyrics" && (
                    <span className="absolute inset-x-6 bottom-0 h-[2px] rounded-full bg-white" />
                  )}
                </button>
              </div>
            </div>

            {/* Desktop YouTube Music Underline Switcher (lg+) */}
            <div className="mb-4 hidden border-b border-white/[0.1] lg:flex lg:gap-6">
              <button
                type="button"
                onClick={() => setActivePanel("queue")}
                className={cn(
                  "relative inline-flex items-center gap-2 pb-3 text-xs font-semibold uppercase tracking-[0.12em] transition-colors",
                  activePanel === "queue"
                    ? "text-white"
                    : "text-white/55 hover:text-white/85"
                )}
              >
                <ListMusic className="h-3.5 w-3.5" />
                Up Next ({queue.length})
                {activePanel === "queue" && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-white" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActivePanel("lyrics")}
                className={cn(
                  "relative inline-flex items-center gap-2 pb-3 text-xs font-semibold uppercase tracking-[0.12em] transition-colors",
                  activePanel === "lyrics"
                    ? "text-white"
                    : "text-white/55 hover:text-white/85"
                )}
              >
                <Mic2 className="h-3.5 w-3.5" />
                Lyrics
                {activePanel === "lyrics" && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-white" />
                )}
              </button>
            </div>

            {/* Panel Body */}
            <div
              data-panel-scroll
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 sm:pr-3"
            >
              {activePanel === "lyrics" ? (
                lyrics?.synced && lyrics.synced.length > 0 ? (
                  <div
                    key="lyrics-panel"
                    className="sangeet-panel-enter sangeet-mask-y space-y-5 py-6 sm:py-8"
                  >
                    {lyrics.synced.map((line, idx) => (
                      <button
                        key={`${line.time}-${idx}`}
                        ref={idx === activeIdx ? activeLyricRef : null}
                        type="button"
                        onClick={() => requestSeek(line.time)}
                        className={cn(
                          "block w-full origin-left py-0.5 text-left text-[22px] font-bold leading-[1.28] tracking-[-0.02em] transition-all duration-300 sm:text-[26px]",
                          idx === activeIdx
                            ? "scale-[1.02]"
                            : idx < activeIdx
                              ? "text-white/25 hover:text-white/60"
                              : "text-white/45 hover:text-white/75"
                        )}
                      >
                        <span
                          className={cn(
                            idx === activeIdx && "sangeet-lyric-gradient"
                          )}
                        >
                          {line.text}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : lyrics?.plain ? (
                  <pre className="whitespace-pre-wrap py-4 font-sans text-lg font-semibold leading-relaxed text-white/85">
                    {lyrics.plain}
                  </pre>
                ) : (
                  <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-white/55">
                    <Mic2 className="mb-3 h-9 w-9 opacity-45" />
                    <p className="text-sm font-medium">
                      No synchronized lyrics found for this track.
                    </p>
                  </div>
                )
              ) : (
                <div key="queue-panel" className="sangeet-panel-enter pb-6 pt-1">
                  {/* YouTube Music-style Autoplay + Queue Header */}
                  <div className="mb-3 flex items-center justify-between gap-3 px-1">
                    <div>
                      <p className="text-xs font-semibold text-white/90">
                        Playing next
                      </p>
                      <p className="text-[11px] text-white/50">
                        {queue.length} {queue.length === 1 ? "song" : "songs"} in queue
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoplayRadio}
                      onClick={() => setAutoplayRadio(!autoplayRadio)}
                      className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-white/85 transition-colors hover:bg-white/[0.14]"
                    >
                      <span>Autoplay</span>
                      <span
                        className={cn(
                          "relative inline-flex h-4 w-7 items-center rounded-full transition-colors",
                          autoplayRadio ? "bg-encore-accent" : "bg-white/25"
                        )}
                      >
                        <span
                          className={cn(
                            "h-3 w-3 rounded-full bg-white transition-transform",
                            autoplayRadio ? "translate-x-3.5" : "translate-x-0.5"
                          )}
                        />
                      </span>
                    </button>
                  </div>

                  {queue.length === 0 ? (
                    <div className="flex min-h-[260px] flex-col items-center justify-center text-white/55">
                      <ListMusic className="mb-3 h-9 w-9 opacity-45" />
                      <p className="text-sm font-medium">Your queue is empty.</p>
                      <p className="mt-1 text-xs text-white/40">
                        {autoplayRadio
                          ? "Similar songs will load automatically."
                          : "Turn on Autoplay to keep music playing."}
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {queue.map((t, idx) => (
                        <div
                          key={`${t.id}-${idx}`}
                          data-player-queue-idx={idx}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-xl px-1.5 py-2 transition-colors hover:bg-white/[0.08]",
                            dragQueueIdx === idx && "bg-white/[0.14] opacity-90",
                            overQueueIdx === idx &&
                              dragQueueIdx !== null &&
                              dragQueueIdx !== idx &&
                              "ring-1 ring-white/50"
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => playTrack(t, queue.slice(idx))}
                            className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <TrackArtwork
                              src={t.thumbnail}
                              trackId={t.id}
                              alt={t.title}
                              className="h-11 w-11 shrink-0 rounded-md"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13.5px] font-medium text-white">
                                {t.title}
                              </p>
                              <p className="truncate text-xs text-white/60">
                                {t.artist}
                              </p>
                            </div>
                            {t.durationText && (
                              <span className="shrink-0 font-mono text-[11px] tabular-nums text-white/45">
                                {t.durationText}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            aria-label={`Drag to reorder ${t.title}`}
                            title="Hold & drag to reorder"
                            onTouchStart={(e) => e.stopPropagation()}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              e.currentTarget.setPointerCapture(e.pointerId);
                              setDragQueueIdx(idx);
                              setOverQueueIdx(idx);
                            }}
                            onPointerMove={(e) => {
                              if (dragQueueIdx === null) return;
                              e.stopPropagation();
                              const el = document
                                .elementFromPoint(e.clientX, e.clientY)
                                ?.closest<HTMLElement>("[data-player-queue-idx]");
                              const target = el?.dataset.playerQueueIdx;
                              if (target !== undefined) {
                                const parsed = Number(target);
                                if (!Number.isNaN(parsed)) setOverQueueIdx(parsed);
                              }
                            }}
                            onPointerUp={(e) => {
                              e.stopPropagation();
                              if (
                                dragQueueIdx !== null &&
                                overQueueIdx !== null &&
                                dragQueueIdx !== overQueueIdx
                              ) {
                                moveQueueItem(dragQueueIdx, overQueueIdx);
                              }
                              setDragQueueIdx(null);
                              setOverQueueIdx(null);
                            }}
                            onPointerCancel={(e) => {
                              e.stopPropagation();
                              setDragQueueIdx(null);
                              setOverQueueIdx(null);
                            }}
                            className="flex h-10 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-white/40 transition-colors hover:text-white active:cursor-grabbing"
                          >
                            <GripVertical className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromQueue(idx)}
                            aria-label={`Remove ${t.title} from queue`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/[0.1] hover:text-encore-negative"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Seamless Color-Matched YouTube Music Bottom Dock on Mobile (< lg) */}
        {!drawerOpen && (
          <div
            className="relative z-20 shrink-0 rounded-t-[22px] border-t border-white/[0.08] px-4 pb-[max(10px,env(safe-area-inset-bottom))] pt-2 lg:hidden"
            style={{
              background: drawerGradient,
              transform:
                drawerDragY < 0
                  ? `translate3d(0, ${drawerDragY * 0.45}px, 0)`
                  : undefined,
              transition: isDragging
                ? "none"
                : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)"
            }}
          >
            <div className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-white/30" />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(true);
                  setActivePanel("queue");
                }}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold uppercase tracking-[0.12em] text-white/85 transition-colors hover:bg-white/[0.08] active:scale-95"
              >
                <ListMusic className="h-3.5 w-3.5" />
                <span>Up Next</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(true);
                  setActivePanel("lyrics");
                }}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold uppercase tracking-[0.12em] text-white/85 transition-colors hover:bg-white/[0.08] active:scale-95"
              >
                <Mic2 className="h-3.5 w-3.5" />
                <span>Lyrics</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
