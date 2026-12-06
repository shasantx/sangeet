"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { IOSGlass } from "@/components/ui/ios-glass";
import {
  IconAdjustmentsHorizontal,
  IconBolt,
  IconBrandGithub,
  IconCheck,
  IconCompass,
  IconDeviceDesktop,
  IconDeviceMobile,
  IconDownload,
  IconHeadphones,
  IconLayersIntersect,
  IconMicrophone2,
  IconMoon,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconRadio,
  IconSearch,
  IconShieldCheck,
  IconSun,
  IconUsers,
  IconWorld
} from "@tabler/icons-react";
import type { Track } from "@/types/music";
import { useAuthStore } from "@/store/auth-store";
import { usePlayerStore } from "@/store/player-store";
import { useUIStore } from "@/store/ui-store";
import { usePlatform } from "@/lib/platform";
import { TrackArtwork } from "@/components/music/track-artwork";
import { SiteFooter } from "@/components/shell/site-footer";
import { SangeetLogo } from "@/components/ui/sangeet-logo";
import { cn } from "@/lib/utils";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface ReleaseMeta {
  available: boolean;
  tag?: string;
  sizeBytes?: number;
  downloadUrl?: string;
}

const FALLBACK_TRACKS: Track[] = [
  {
    id: "preview-1",
    title: "Midnight Sessions",
    artist: "Sangeet Radio",
    thumbnail: "",
    duration: 214,
    source: "youtube"
  },
  {
    id: "preview-2",
    title: "Acoustic Late Night",
    artist: "Indie Unplugged",
    thumbnail: "",
    duration: 198,
    source: "youtube"
  },
  {
    id: "preview-3",
    title: "Desi Unplugged",
    artist: "Curated Shelf",
    thumbnail: "",
    duration: 242,
    source: "youtube"
  },
  {
    id: "preview-4",
    title: "Analog Lo-Fi",
    artist: "Focus Beats",
    thumbnail: "",
    duration: 185,
    source: "youtube"
  },
  {
    id: "preview-5",
    title: "Crimson Horizon",
    artist: "Chill Mix",
    thumbnail: "",
    duration: 227,
    source: "youtube"
  },
  {
    id: "preview-6",
    title: "Velvet Echoes",
    artist: "After Hours",
    thumbnail: "",
    duration: 205,
    source: "youtube"
  },
  {
    id: "preview-7",
    title: "Monsoon Strings",
    artist: "South Asian Indie",
    thumbnail: "",
    duration: 236,
    source: "youtube"
  },
  {
    id: "preview-8",
    title: "Neon Drive",
    artist: "Synthwave Radio",
    thumbnail: "",
    duration: 192,
    source: "youtube"
  }
];

interface ShowcaseItem {
  id: string;
  title: string;
  badge: string;
  description: string;
  mode: "windows" | "android" | "lyrics" | "studio";
}

const SHOWCASE_FEATURES: ShowcaseItem[] = [
  {
    id: "windows",
    title: "Windows Desktop",
    badge: "Rust • Tauri v2",
    description:
      "A ~3 MB native Windows app with frameless curved window controls, three-panel layout, Spotlight search (Ctrl+K), Melo floating pet, and system tray playback.",
    mode: "windows"
  },
  {
    id: "android",
    title: "Android Native",
    badge: "Media3 ExoPlayer",
    description:
      "Smooth 120 Hz Liquid Glass navigation, swipe-up Queue, ±5s YouTube-style seek, lock-screen media controls, and zero-lag background audio.",
    mode: "android"
  },
  {
    id: "lyrics",
    title: "Synced Lyrics & Radio",
    badge: "LRCLIB + Chained Radio",
    description:
      "Real-time synced lyrics with gradient active lines, tap-to-seek, shareable PNG lyric cards, and chained Song Radio that keeps discovering fresh tracks.",
    mode: "lyrics"
  },
  {
    id: "studio",
    title: "EQ, 8D Spatial & Jam",
    badge: "5-Band DSP + Realtime",
    description:
      "Sculpt every track with a 5-band Equalizer and 8D spatial rotation, download offline AAC/MP3/FLAC, or listen together in zero-delay Jam rooms.",
    mode: "studio"
  }
];

export default function LandingPage() {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const featuresSectionRef = useRef<HTMLElement>(null);
  const { isNative } = usePlatform();

  const enterAsGuest = useAuthStore((s) => s.enterAsGuest);
  const user = useAuthStore((s) => s.user);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);

  const [query, setQuery] = useState("");
  const [previewTracks, setPreviewTracks] = useState<Track[]>([]);
  const [activeFeatureIdx, setActiveFeatureIdx] = useState(0);
  const [apkMeta, setApkMeta] = useState<ReleaseMeta | null>(null);
  const [winMeta, setWinMeta] = useState<ReleaseMeta | null>(null);

  // Android & Windows native apps always land directly in /home (never the web landing page)
  useEffect(() => {
    if (!isNative) return;
    if (!user) enterAsGuest();
    router.replace("/home");
  }, [isNative, user, enterAsGuest, router]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/music/home?mood=all")
      .then((r) => r.json())
      .then((data) => {
        const shelves = Array.isArray(data?.shelves) ? data.shelves : [];
        const collected: Track[] = [];
        const seen = new Set<string>();
        for (const shelf of shelves) {
          for (const item of shelf?.items ?? []) {
            if (item?.id && !seen.has(item.id)) {
              seen.add(item.id);
              collected.push(item);
            }
            if (collected.length >= 16) break;
          }
          if (collected.length >= 16) break;
        }
        if (!cancelled && collected.length > 0) {
          setPreviewTracks(collected);
        }
      })
      .catch(() => {});

    fetch("/api/download/android?meta=1")
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setApkMeta(data);
      })
      .catch(() => {
        if (!cancelled) setApkMeta({ available: false });
      });

    fetch("/api/download/windows?meta=1")
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setWinMeta(data);
      })
      .catch(() => {
        if (!cancelled) setWinMeta({ available: false });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Native scroll-driven tab switching for Platform-adaptive craft (#features)
  // Runs reliably regardless of prefers-reduced-motion or GSAP refresh timing
  useEffect(() => {
    if (isNative) return;
    let rafId = 0;

    const syncFeatureOnScroll = () => {
      rafId = 0;
      const section = featuresSectionRef.current;
      if (!section) return;

      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const total = SHOWCASE_FEATURES.length;

      // Desktop sticky scroll range (lg+): section is ~260vh tall
      if (window.innerWidth >= 1024 && section.offsetHeight > vh * 1.15) {
        const scrollable = Math.max(1, section.offsetHeight - vh);
        const scrolled = Math.max(0, Math.min(scrollable, -rect.top));
        const progress = scrolled / scrollable;
        const nextIdx = Math.min(total - 1, Math.floor(progress * total));
        setActiveFeatureIdx((prev) => (prev === nextIdx ? prev : nextIdx));
      }
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(syncFeatureOnScroll);
    };

    syncFeatureOnScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [isNative]);

  useGSAP(
    () => {
      if (
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      // 1. Crisp hero entrance
      gsap.from(".hero-stagger", {
        y: 18,
        opacity: 0,
        duration: 0.55,
        stagger: 0.06,
        ease: "power3.out",
        clearProps: "transform,opacity"
      });

      // Desktop-only scroll-scrubbed parallax (keeps mobile/Android 120Hz native touch scroll ultra-smooth)
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        gsap.to(".bento-phone-parallax", {
          y: -28,
          ease: "none",
          scrollTrigger: {
            trigger: "#bento",
            start: "top bottom",
            end: "bottom top",
            scrub: 0.6
          }
        });

        gsap.fromTo(
          ".marquee-row-left",
          { x: 24 },
          {
            x: -96,
            ease: "none",
            scrollTrigger: {
              trigger: "#trending",
              start: "top bottom",
              end: "bottom top",
              scrub: 0.7
            }
          }
        );

        gsap.fromTo(
          ".marquee-row-right",
          { x: -96 },
          {
            x: 24,
            ease: "none",
            scrollTrigger: {
              trigger: "#trending",
              start: "top bottom",
              end: "bottom top",
              scrub: 0.7
            }
          }
        );
      });

      // 5. Scroll-triggered reveals for sections and cards
      gsap.utils.toArray<HTMLElement>(".reveal-up").forEach((el) => {
        gsap.from(el, {
          y: 28,
          opacity: 0,
          duration: 0.65,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: el,
            start: "top 88%",
            once: true
          }
        });
      });

      return () => mm.revert();
    },
    { scope: rootRef }
  );

  const handleGuestStart = () => {
    enterAsGuest();
    router.push("/home");
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) enterAsGuest();
    const q = query.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  const handlePlayPreview = (track: Track) => {
    if (!user) enterAsGuest();
    const queue = previewTracks.length > 0 ? previewTracks : [track];
    playTrack(track, queue);
    router.push("/home");
  };

  const isDark = theme === "dark";
  const showcaseTracks =
    previewTracks.length >= 8 ? previewTracks : FALLBACK_TRACKS;
  const rowOneTracks = showcaseTracks.slice(0, 6);
  const rowTwoTracks =
    showcaseTracks.length >= 12
      ? showcaseTracks.slice(6, 12)
      : [...showcaseTracks.slice(2, 8)];
  const activeFeature =
    SHOWCASE_FEATURES[activeFeatureIdx] ?? SHOWCASE_FEATURES[0];

  if (isNative) {
    return <div className="min-h-[100dvh] w-full bg-encore-shell" />;
  }

  return (
    <div
      ref={rootRef}
      className="min-h-[100dvh] w-full overflow-x-clip bg-encore-shell text-encore-text"
    >
      {/* Clean Sticky Header with Compact Floating Center LiquidGlass Nav Pill */}
      <header
        className={cn(
          "sangeet-glass-navbar sticky top-0 z-30 h-16 bg-encore-shell/90 px-4 backdrop-blur-md sm:px-6",
          isDark ? "stage-tone-dark" : "stage-tone-light"
        )}
      >
        <div className="mx-auto grid h-full max-w-6xl grid-cols-[1fr_auto] items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
          {/* Left: Brand Mark */}
          <Link href="/" className="inline-flex w-fit items-center gap-2.5">
            <SangeetLogo className="h-8 w-8" />
            <span className="font-display text-base font-semibold tracking-tight text-encore-text">
              Sangeet
            </span>
          </Link>

          {/* Center (Desktop md+): Compact Floating iOS Gaussian Blur Nav Pill */}
          <nav aria-label="Primary" className="hidden justify-center md:flex">
            <IOSGlass pill className="px-0.5">
              <div className="flex h-11 items-center gap-0.5 p-1 text-sm font-medium text-encore-subdued">
                <a
                  href="#features"
                  className="group inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 transition-colors duration-150 hover:bg-encore-hover hover:text-encore-text"
                >
                  <IconAdjustmentsHorizontal
                    className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent"
                    stroke={1.8}
                  />
                  <span>Features</span>
                </a>
                <a
                  href="#bento"
                  className="group inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 transition-colors duration-150 hover:bg-encore-hover hover:text-encore-text"
                >
                  <IconLayersIntersect
                    className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent"
                    stroke={1.8}
                  />
                  <span>Overview</span>
                </a>
                <a
                  href="#trending"
                  className="group inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 transition-colors duration-150 hover:bg-encore-hover hover:text-encore-text"
                >
                  <IconCompass
                    className="sangeet-nav-icon sangeet-icon-spin h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent"
                    stroke={1.8}
                  />
                  <span>Discover</span>
                </a>
                <a
                  href="#apps"
                  className="group inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 transition-colors duration-150 hover:bg-encore-hover hover:text-encore-text"
                >
                  <IconDownload
                    className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent"
                    stroke={1.8}
                  />
                  <span>Download</span>
                </a>
                <a
                  href="https://github.com/shasantx/sangeet"
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 transition-colors duration-150 hover:bg-encore-hover hover:text-encore-text"
                >
                  <IconBrandGithub
                    className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent"
                    stroke={1.8}
                  />
                  <span>GitHub</span>
                </a>
              </div>
            </IOSGlass>
          </nav>

          {/* Right: Theme Toggle, Sign In, Launch CTA */}
          <div className="flex items-center justify-end gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                isDark ? "Switch to light theme" : "Switch to dark theme"
              }
              className="flex h-9 w-9 items-center justify-center rounded-full text-encore-accent transition-colors duration-150 hover:bg-encore-elevated/80"
            >
              {isDark ? (
                <IconSun className="h-4 w-4" stroke={1.75} />
              ) : (
                <IconMoon className="h-4 w-4" stroke={1.75} />
              )}
            </button>

            <Link
              href="/auth"
              className="hidden rounded-full px-3.5 py-2 text-sm font-medium text-encore-subdued transition-colors duration-150 hover:bg-encore-hover hover:text-encore-text sm:inline-flex"
            >
              Sign in
            </Link>

            <button
              type="button"
              onClick={handleGuestStart}
              className="btn-cobalt h-9 rounded-full px-4 text-xs font-semibold text-white sm:px-5 sm:text-sm"
            >
              {user ? "Open player" : "Launch app"}
            </button>
          </div>
        </div>
      </header>

      {/* Band 1: Editorial Hero (Clean & Android-first responsive) */}
      <section className="zentra-aurora-mesh relative px-4 pb-12 pt-10 sm:px-6 sm:pb-24 sm:pt-20">
        <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center text-center">
          <h1 className="hero-stagger font-display text-[32px] font-bold leading-[1.06] tracking-[-0.035em] text-encore-text sm:text-[62px]">
            Music without limits,
            <br />
            on every screen.
          </h1>

          <p className="hero-stagger mt-4 max-w-xl text-[15px] leading-6 text-encore-subdued sm:mt-5 sm:text-lg sm:leading-7">
            Stream YouTube Music audio with zero ads, synced LRCLIB lyrics,
            offline downloads, 8D spatial sound, and real-time Jam rooms.
          </p>

          {/* Primary + Secondary CTAs */}
          <div className="hero-stagger mt-7 flex w-full max-w-sm flex-col items-stretch justify-center gap-2.5 sm:mt-8 sm:w-auto sm:max-w-none sm:flex-row sm:items-center sm:gap-3">
            <button
              type="button"
              onClick={handleGuestStart}
              className="btn-cobalt inline-flex h-12 items-center justify-center gap-2 rounded-full px-7 text-sm font-semibold text-white"
            >
              <IconPlayerPlayFilled className="h-4 w-4" />
              <span>Launch Sangeet free</span>
            </button>

            <a
              href="#apps"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-encore-hairline bg-encore-elevated px-7 text-sm font-medium text-encore-text transition-colors duration-150 hover:bg-encore-elevated-highlight active:scale-[0.98]"
            >
              <IconDownload
                className="h-4 w-4 text-encore-accent"
                stroke={1.75}
              />
              <span>Download apps</span>
            </a>
          </div>

          {/* Instant Search Bar */}
          <form
            onSubmit={handleSearch}
            className="hero-stagger mt-7 flex h-[52px] w-full max-w-md items-center gap-2 rounded-full border border-encore-hairline bg-encore-base pl-4 pr-2 transition-shadow duration-150 focus-within:ring-2 focus-within:ring-encore-accent/45"
          >
            <IconSearch
              className="h-4 w-4 shrink-0 text-encore-muted"
              stroke={1.75}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search songs, artists, albums..."
              className="w-full bg-transparent text-sm text-encore-text placeholder:text-encore-muted outline-none"
            />
            <button
              type="submit"
              className="btn-cobalt h-9 shrink-0 rounded-full px-4 text-xs font-semibold text-white"
            >
              Play
            </button>
          </form>

          <p className="hero-stagger mt-4 text-xs font-medium text-encore-muted">
            No account required • Local-first storage • Open Source MIT
          </p>
        </div>
      </section>

      {/* Band 2: Wallper-Style Scroll-Driven Feature Accordion + Full-Fit Showcase */}
      <section
        id="features"
        ref={featuresSectionRef}
        className="relative border-t border-encore-hairline bg-encore-base px-4 py-16 sm:px-6 lg:min-h-[240vh] lg:py-0"
      >
        <div className="mx-auto max-w-6xl lg:sticky lg:top-16 lg:flex lg:h-[calc(100vh-4rem)] lg:flex-col lg:justify-center lg:py-6">
          <div className="reveal-up mb-6 max-w-2xl">
            <h2 className="text-2xl font-bold leading-[1.08] tracking-[-0.03em] text-encore-text sm:text-4xl">
              Designed to feel native on every device.
            </h2>
          </div>

          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[0.78fr_1.42fr] lg:gap-10">
            {/* Mobile (< lg): Compact Horizontal Pill Switcher for Android smoothness */}
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1 lg:hidden">
              {SHOWCASE_FEATURES.map((item, idx) => {
                const isActive = idx === activeFeatureIdx;
                return (
                  <button
                    key={`m-${item.id}`}
                    type="button"
                    onClick={() => setActiveFeatureIdx(idx)}
                    className={cn(
                      "shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors",
                      isActive
                        ? "border-encore-accent bg-encore-accent text-white"
                        : "border-encore-hairline bg-encore-elevated text-encore-subdued"
                    )}
                  >
                    {item.title}
                  </button>
                );
              })}
            </div>
            <p className="text-sm leading-6 text-encore-subdued lg:hidden">
              {activeFeature.description}
            </p>

            {/* Desktop (lg+): Wallper-style Minimal Hairline Feature List (Auto-switches on scroll) */}
            <div className="hidden divide-y divide-encore-hairline border-y border-encore-hairline lg:block">
              {SHOWCASE_FEATURES.map((item, idx) => {
                const isActive = idx === activeFeatureIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveFeatureIdx(idx);
                      if (
                        typeof window !== "undefined" &&
                        window.innerWidth >= 1024 &&
                        featuresSectionRef.current
                      ) {
                        const rect =
                          featuresSectionRef.current.getBoundingClientRect();
                        const sectionTop = window.scrollY + rect.top;
                        const scrollable = Math.max(
                          1,
                          featuresSectionRef.current.offsetHeight -
                            window.innerHeight
                        );
                        const targetY =
                          sectionTop +
                          ((idx + 0.15) / SHOWCASE_FEATURES.length) * scrollable;
                        window.scrollTo({ top: targetY, behavior: "smooth" });
                      }
                    }}
                    className="group relative block w-full py-5 text-left transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3
                        className={cn(
                          "text-xl font-semibold tracking-[-0.02em] transition-colors sm:text-2xl",
                          isActive
                            ? "text-encore-text"
                            : "text-encore-muted group-hover:text-encore-subdued"
                        )}
                      >
                        {item.title}
                      </h3>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-opacity",
                          isActive
                            ? "bg-encore-accent/15 text-encore-accent opacity-100"
                            : "bg-encore-elevated text-encore-muted opacity-0 group-hover:opacity-75"
                        )}
                      >
                        {item.badge}
                      </span>
                    </div>

                    <div
                      className={cn(
                        "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
                        isActive
                          ? "grid-rows-[1fr] opacity-100"
                          : "grid-rows-[0fr] opacity-0"
                      )}
                    >
                      <div className="overflow-hidden">
                        <p className="mt-2.5 pr-4 text-sm leading-6 text-encore-subdued sm:text-[15px]">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right: All 4 showcase panels mounted in a single grid stack on desktop; active-only height on mobile so Android has zero empty black gaps */}
            <div className="relative grid overflow-hidden rounded-[20px] border border-encore-hairline bg-[#0f0f0f] p-3 shadow-[var(--shadow-elevated)] sm:rounded-[22px] sm:p-4">
              {/* Panel 0: Windows Desktop */}
              <div
                aria-hidden={activeFeature.mode !== "windows"}
                className={cn(
                  "col-start-1 row-start-1 flex items-center justify-center transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[opacity,transform]",
                  activeFeature.mode === "windows"
                    ? "z-10 translate-y-0 scale-100 opacity-100"
                    : "pointer-events-none z-0 hidden translate-y-3 scale-[0.985] opacity-0 lg:flex"
                )}
              >
                <div className="w-full overflow-hidden rounded-[14px] border border-white/[0.08] bg-[#0f0f0f] sm:rounded-[16px]">
                  <div className="aspect-[1440/820] max-h-[56vh] w-full overflow-hidden">
                    <img
                      src="/screenshots/windows-desktop.png?v=2"
                      alt="Sangeet Windows Desktop full interface"
                      className="h-full w-full bg-[#0f0f0f] object-contain"
                    />
                  </div>
                </div>
              </div>

              {/* Panel 1: Android Native */}
              <div
                aria-hidden={activeFeature.mode !== "android"}
                className={cn(
                  "col-start-1 row-start-1 flex flex-col items-center justify-center gap-5 py-1 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[opacity,transform] sm:flex-row sm:gap-6 sm:py-2",
                  activeFeature.mode === "android"
                    ? "z-10 translate-y-0 scale-100 opacity-100"
                    : "pointer-events-none z-0 hidden translate-y-3 scale-[0.985] opacity-0 lg:flex"
                )}
              >
                <div className="w-[168px] shrink-0 overflow-hidden rounded-[28px] border-[4px] border-[#282828] bg-[#0f0f0f] shadow-2xl ring-1 ring-white/10 sm:w-[190px]">
                  <div className="aspect-[390/844] w-full overflow-hidden rounded-[23px]">
                    <img
                      src="/screenshots/android-mobile.png?v=2"
                      alt="Sangeet Android interface"
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                </div>
                <div className="grid w-full max-w-xs grid-cols-1 gap-2.5 text-left">
                  {[
                    {
                      icon: IconDeviceMobile,
                      label: "Static 120Hz bottom dock",
                      sub: "Instant tab switching with zero frame drops"
                    },
                    {
                      icon: IconBolt,
                      label: "Swipe up for Queue & ±5s seek",
                      sub: "Fluid YouTube-style gesture controls"
                    },
                    {
                      icon: IconDownload,
                      label: "Native Media3 offline playback",
                      sub: "Gapless ExoPlayer caching on device"
                    },
                    {
                      icon: IconCheck,
                      label: "Lock-screen & Bluetooth controls",
                      sub: "Full media notification & metadata sync"
                    }
                  ].map(({ icon: Icon, label, sub }) => (
                    <div
                      key={label}
                      className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#181818] px-3.5 py-2.5"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ff0000]/15 text-[#ff0000]">
                        <Icon className="h-4 w-4" stroke={1.85} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">{label}</p>
                        <p className="truncate text-[11px] text-white/55">{sub}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Panel 2: Synced Lyrics & Radio */}
              <div
                aria-hidden={activeFeature.mode !== "lyrics"}
                className={cn(
                  "col-start-1 row-start-1 flex min-h-[280px] flex-col justify-between rounded-2xl border border-white/10 bg-[#141414] p-5 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[opacity,transform] sm:min-h-[380px] sm:p-8",
                  activeFeature.mode === "lyrics"
                    ? "z-10 translate-y-0 scale-100 opacity-100"
                    : "pointer-events-none z-0 hidden translate-y-3 scale-[0.985] opacity-0 lg:flex"
                )}
              >
                <div className="flex items-center justify-between text-xs text-white/55">
                  <span className="inline-flex items-center gap-2 font-medium text-white">
                    <IconMicrophone2 className="h-4 w-4 text-[#ff0000]" stroke={1.8} />
                    LRCLIB Synchronized Lyrics
                  </span>
                  <span className="rounded-full bg-white/[0.08] px-2.5 py-1 text-[11px]">
                    Tap any line to seek
                  </span>
                </div>

                <div className="my-6 space-y-4">
                  <p className="text-xl font-bold tracking-[-0.02em] text-white/25 sm:text-2xl">
                    Static fades out after midnight
                  </p>
                  <p className="sangeet-lyric-gradient text-2xl font-bold tracking-[-0.02em] sm:text-3xl">
                    Every word synced in real time
                  </p>
                  <p className="text-xl font-bold tracking-[-0.02em] text-white/45 sm:text-2xl">
                    Tap Song Radio for endless discovery
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs text-white/60">
                  <span className="inline-flex items-center gap-1.5">
                    <IconRadio className="h-3.5 w-3.5 text-[#ff0000]" stroke={1.8} />
                    Chained Song Radio active
                  </span>
                  <span>Export PNG Lyric Cards</span>
                </div>
              </div>

              {/* Panel 3: EQ, 8D Spatial & Jam */}
              <div
                aria-hidden={activeFeature.mode !== "studio"}
                className={cn(
                  "col-start-1 row-start-1 grid min-h-[280px] grid-cols-1 gap-4 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[opacity,transform] sm:min-h-[380px] sm:grid-cols-2",
                  activeFeature.mode === "studio"
                    ? "z-10 translate-y-0 scale-100 opacity-100"
                    : "pointer-events-none z-0 hidden translate-y-3 scale-[0.985] opacity-0 lg:grid"
                )}
              >
                  <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#181818] p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ff0000]/15 text-[#ff0000]">
                          <IconAdjustmentsHorizontal className="h-5 w-5" stroke={1.8} />
                        </span>
                        <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-medium text-white/75">
                          8D Spatial · Medium
                        </span>
                      </div>
                      <h4 className="mt-3 font-display text-base font-semibold text-white">
                        5-Band EQ &amp; 8D Spatial
                      </h4>
                      <p className="mt-1 text-xs leading-5 text-white/60">
                        Real-time Web Audio &amp; Android DSP effects with custom
                        presets and 8D head-rotation speed.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {["Studio", "Bass Boost", "Vocal", "Flat"].map((preset, idx) => (
                        <span
                          key={preset}
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-[10px] font-medium",
                            idx === 0
                              ? "border-[#ff0000]/45 bg-[#ff0000]/15 text-white"
                              : "border-white/10 bg-white/[0.03] text-white/55"
                          )}
                        >
                          {preset}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-end gap-2.5 rounded-xl border border-white/[0.06] bg-[#111114] p-3">
                      {[
                        { h: 52, db: "+2", hz: "60" },
                        { h: 78, db: "+6", hz: "230" },
                        { h: 60, db: "+3", hz: "910" },
                        { h: 86, db: "+8", hz: "3.6k" },
                        { h: 58, db: "+2", hz: "14k" }
                      ].map((band) => (
                        <div
                          key={band.hz}
                          className="flex flex-1 flex-col items-center gap-1.5"
                        >
                          <span className="text-[10px] font-semibold tabular-nums text-[#ff453a]">
                            {band.db}
                          </span>
                          <div className="relative flex h-20 w-2.5 items-end justify-center rounded-full bg-white/[0.08] p-0.5">
                            <div
                              className="relative w-full rounded-full bg-[#ff0000]"
                              style={{ height: `${band.h}%` }}
                            >
                              <span className="absolute -top-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full border border-white/80 bg-white shadow" />
                            </div>
                          </div>
                          <span className="text-[10px] text-white/50">
                            {band.hz}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#181818] p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ff0000]/15 text-[#ff0000]">
                          <IconUsers className="h-5 w-5" stroke={1.8} />
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#4caf50]/30 bg-[#4caf50]/10 px-2.5 py-0.5 text-[10px] font-medium text-[#4caf50]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#4caf50]" />
                          Live Sync
                        </span>
                      </div>
                      <h4 className="mt-3 font-display text-base font-semibold text-white">
                        Zero-Delay Jam Rooms
                      </h4>
                      <p className="mt-1 text-xs leading-5 text-white/60">
                        Share a 6-letter room code. Host play, pause, seek, and
                        queue changes sync instantly across devices.
                      </p>
                    </div>

                    <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#111114] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center -space-x-1.5">
                          {[
                            { init: "S", bg: "bg-[#ff0000]" },
                            { init: "A", bg: "bg-[#2196f3]" },
                            { init: "R", bg: "bg-[#4caf50]" }
                          ].map((member) => (
                            <span
                              key={member.init}
                              className={cn(
                                "flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-[#111114]",
                                member.bg
                              )}
                            >
                              {member.init}
                            </span>
                          ))}
                        </div>
                        <span className="text-[11px] font-medium text-white/65">
                          Host controlling queue
                        </span>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                        <div className="h-full w-2/3 rounded-full bg-[#ff0000]" />
                      </div>
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-white/[0.06] bg-[#0f0f0f] p-3 text-xs">
                      <div className="flex items-center justify-between text-white">
                        <span className="font-mono font-semibold">
                          ROOM • SNG-482
                        </span>
                        <span className="text-[11px] text-white/55">
                          0 ms drift
                        </span>
                      </div>
                      <p className="text-[11px] text-white/55">
                        3 listeners connected • Real-time room sync
                      </p>
                    </div>
                  </div>
                </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 3: Wallper Image 2 — "Everything you need, in one app." Bento Grid */}
      <section
        id="bento"
        className="border-t border-encore-hairline bg-encore-shell px-4 py-20 sm:px-6 sm:py-28"
      >
        <div className="mx-auto max-w-6xl">
          <div className="reveal-up mb-10 max-w-xl">
            <h2 className="text-3xl font-semibold leading-[1.08] tracking-[-0.03em] text-encore-text sm:text-[48px]">
              Everything you need,
              <br />
              in one app.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Tall Bento Card: Cropped Android Phone with Scroll Parallax */}
            <div className="reveal-up relative flex flex-col justify-between overflow-hidden rounded-[26px] border border-encore-hairline bg-encore-elevated p-6 sm:p-8 lg:col-span-5 lg:row-span-2">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-encore-accent/25 bg-encore-accent/10 px-3 py-1 text-xs font-semibold text-encore-accent">
                  <IconDeviceMobile className="h-3.5 w-3.5" stroke={1.8} />
                  Android App
                </span>
                <h3 className="mt-4 font-display text-2xl font-semibold tracking-[-0.02em] text-encore-text">
                  Pocket-sized 120Hz Studio
                </h3>
                <p className="mt-2 text-sm leading-6 text-encore-subdued">
                  Built with Media3 ExoPlayer for uninterrupted background
                  playback, local folder scanning, and fluid gestures.
                </p>
              </div>

              <div className="bento-phone-parallax mx-auto mt-8 -mb-14 w-[224px] overflow-hidden rounded-[34px] border-[4px] border-[#282828] bg-[#0f0f0f] shadow-[0_24px_60px_rgba(0,0,0,0.75)] ring-1 ring-white/10">
                <div className="aspect-[390/844] w-full overflow-hidden rounded-[29px]">
                  <img
                    src="/screenshots/android-mobile.png?v=2"
                    alt="Sangeet Android preview inside bento card"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
              </div>
            </div>

            {/* Right Top Bento Card: Wallper-style Live Specs & Telemetry */}
            <div className="reveal-up flex flex-col justify-between overflow-hidden rounded-[26px] border border-encore-hairline bg-encore-elevated p-6 sm:p-8 lg:col-span-7">
              <div>
                <h3 className="text-2xl font-semibold tracking-[-0.02em] text-encore-text">
                  Engineered for instant playback
                </h3>
                <p className="mt-1.5 text-sm text-encore-subdued">
                  Lightweight native binaries, zero Electron overhead, and
                  pre-fetched next-track streams.
                </p>

                <div className="mt-7 grid grid-cols-3 gap-3 border-t border-encore-hairline pt-6 sm:gap-4">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs text-encore-subdued">
                      <span className="truncate">Windows binary</span>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-encore-accent" />
                    </p>
                    <p className="mt-1 whitespace-nowrap font-display text-xl font-semibold tabular-nums text-encore-text sm:text-2xl">
                      {winMeta?.available && winMeta.sizeBytes
                        ? `${(winMeta.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                        : "~3 MB"}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs text-encore-subdued">Jam sync</p>
                    <p className="mt-1 whitespace-nowrap font-display text-xl font-semibold tabular-nums text-encore-text sm:text-2xl">
                      0 ms
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs text-encore-subdued">Audio DSP</p>
                    <p className="mt-1 whitespace-nowrap font-display text-xl font-semibold tabular-nums text-encore-text sm:text-2xl">
                      5-Band + 8D
                    </p>
                  </div>
                </div>
              </div>

              {/* Clean Minimal Waveform Curve Accent */}
              <div className="mt-6 flex items-center justify-between rounded-2xl border border-encore-hairline bg-encore-base px-4 py-3 text-xs text-encore-subdued">
                <span className="inline-flex items-center gap-2 font-medium text-encore-text">
                  <IconHeadphones className="h-4 w-4 text-encore-accent" stroke={1.8} />
                  AAC • MP3 • FLAC • WAV supported
                </span>
                <span className="font-mono text-[11px] text-encore-accent">
                  SponsorBlock ON
                </span>
              </div>
            </div>

            {/* Right Bottom Left Card: Offline Vault */}
            <div className="reveal-up rounded-[26px] border border-encore-hairline bg-encore-elevated p-6 sm:col-span-1 lg:col-span-4">
              <IconDownload
                className="h-5 w-5 text-encore-accent"
                stroke={1.75}
              />
              <h3 className="mt-4 text-lg font-semibold text-encore-text">
                Offline-first vault
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-encore-subdued">
                Download tracks with one click or scan your local music folders
                with automatic ID3 artwork extraction.
              </p>
            </div>

            {/* Right Bottom Right Card: Privacy & Zero Ads */}
            <div className="reveal-up rounded-[26px] border border-encore-hairline bg-encore-elevated p-6 sm:col-span-1 lg:col-span-3">
              <IconShieldCheck
                className="h-5 w-5 text-encore-accent"
                stroke={1.75}
              />
              <h3 className="mt-4 text-lg font-semibold text-encore-text">
                Zero ads. Ever.
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-encore-subdued">
                No paywalls, no tracking pixels, and SponsorBlock skips
                non-music segments automatically.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Band 4: Wallper Image 3 — Dual-Row Scroll-Parallax Playable Catalog */}
      <section
        id="trending"
        className="border-t border-encore-hairline bg-encore-base py-20 sm:py-28"
      >
        <div className="reveal-up mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h2 className="text-3xl font-semibold leading-[1.08] tracking-[-0.03em] text-encore-text sm:text-[48px]">
            Millions of tracks.
            <br />
            Play any cover instantly.
          </h2>
          <p className="mx-auto mt-3.5 max-w-lg text-sm leading-6 text-encore-subdued sm:text-base">
            Curated shelves refreshed live — click any card below to launch
            straight into Sangeet.
          </p>
        </div>

        {/* Two opposing parallax rows on desktop; smooth native touch scroll on Android/mobile */}
        <div className="no-scrollbar mt-8 space-y-3.5 overflow-x-auto sm:mt-12 sm:space-y-4 lg:overflow-hidden lg:[mask-image:linear-gradient(to_right,transparent_0%,black_5%,black_95%,transparent_100%)]">
          {/* Row 1 */}
          <div className="marquee-row-left flex w-max gap-4 px-4">
            {[...rowOneTracks, ...rowOneTracks.slice(0, 3)].map(
              (track, idx) => {
                const active = currentTrack?.id === track.id;
                return (
                  <button
                    key={`r1-${track.id}-${idx}`}
                    type="button"
                    onClick={() =>
                      previewTracks.length > 0
                        ? handlePlayPreview(track)
                        : handleGuestStart()
                    }
                    className="group w-[220px] shrink-0 overflow-hidden rounded-2xl border border-encore-hairline bg-encore-elevated p-2.5 text-left transition-colors hover:border-encore-accent/40 hover:bg-encore-elevated-highlight sm:w-[250px]"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-encore-shell">
                      <TrackArtwork
                        src={track.thumbnail}
                        trackId={track.id}
                        alt={track.title}
                        loading="lazy"
                        iconClassName="h-7 w-7"
                        imgClassName="transition-transform duration-300 group-hover:scale-105"
                      />
                      <span
                        className={cn(
                          "btn-cobalt absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full text-white transition-[transform,opacity] duration-150",
                          active && isPlaying
                            ? "translate-y-0 opacity-100"
                            : "translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100"
                        )}
                      >
                        {active && isPlaying ? (
                          <IconPlayerPauseFilled className="h-4 w-4" />
                        ) : (
                          <IconPlayerPlayFilled className="h-4 w-4 translate-x-0.5" />
                        )}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between gap-2 px-1">
                      <p
                        className={cn(
                          "truncate text-sm font-semibold",
                          active ? "text-encore-accent" : "text-encore-text"
                        )}
                      >
                        {track.title}
                      </p>
                      <span className="shrink-0 truncate text-[11px] text-encore-muted">
                        {track.artist.split(",")[0]}
                      </span>
                    </div>
                  </button>
                );
              }
            )}
          </div>

          {/* Row 2 */}
          <div className="marquee-row-right flex w-max gap-4 px-4">
            {[...rowTwoTracks, ...rowTwoTracks.slice(0, 3)].map(
              (track, idx) => {
                const active = currentTrack?.id === track.id;
                return (
                  <button
                    key={`r2-${track.id}-${idx}`}
                    type="button"
                    onClick={() =>
                      previewTracks.length > 0
                        ? handlePlayPreview(track)
                        : handleGuestStart()
                    }
                    className="group w-[220px] shrink-0 overflow-hidden rounded-2xl border border-encore-hairline bg-encore-elevated p-2.5 text-left transition-colors hover:border-encore-accent/40 hover:bg-encore-elevated-highlight sm:w-[250px]"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-encore-shell">
                      <TrackArtwork
                        src={track.thumbnail}
                        trackId={track.id}
                        alt={track.title}
                        loading="lazy"
                        iconClassName="h-7 w-7"
                        imgClassName="transition-transform duration-300 group-hover:scale-105"
                      />
                      <span
                        className={cn(
                          "btn-cobalt absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full text-white transition-[transform,opacity] duration-150",
                          active && isPlaying
                            ? "translate-y-0 opacity-100"
                            : "translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100"
                        )}
                      >
                        {active && isPlaying ? (
                          <IconPlayerPauseFilled className="h-4 w-4" />
                        ) : (
                          <IconPlayerPlayFilled className="h-4 w-4 translate-x-0.5" />
                        )}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between gap-2 px-1">
                      <p
                        className={cn(
                          "truncate text-sm font-semibold",
                          active ? "text-encore-accent" : "text-encore-text"
                        )}
                      >
                        {track.title}
                      </p>
                      <span className="shrink-0 truncate text-[11px] text-encore-muted">
                        {track.artist.split(",")[0]}
                      </span>
                    </div>
                  </button>
                );
              }
            )}
          </div>
        </div>
      </section>

      {/* Band 5: Sangeet on Every Device — 3 Download Cards */}
      <section
        id="apps"
        className="border-t border-encore-hairline bg-encore-shell px-4 py-20 sm:px-6 sm:py-28"
      >
        <div className="mx-auto max-w-6xl">
          <div className="reveal-up mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-[-0.025em] text-encore-text sm:text-4xl">
              Sangeet on every device
            </h2>
            <p className="mt-2.5 text-sm leading-6 text-encore-subdued sm:text-base">
              Free and open-source across Web, Android, and native Rust for
              Windows
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {/* Card 1: Web Studio */}
            <div className="reveal-up flex flex-col overflow-hidden rounded-2xl border border-encore-hairline bg-encore-base transition-transform duration-200 hover:-translate-y-0.5">
              <div className="bg-encore-elevated px-6 pb-11 pt-8 text-center">
                <IconWorld
                  className="mx-auto h-5 w-5 text-encore-accent"
                  stroke={1.75}
                />
                <p className="mt-3 text-xs font-medium text-encore-subdued">
                  Browser
                </p>
                <h3 className="mt-1 text-xl font-semibold text-encore-text">
                  Web Studio
                </h3>
                <p className="mt-1 text-xs text-encore-subdued">
                  Instant streaming, zero install
                </p>
              </div>
              <div className="-mt-5 flex flex-1 flex-col items-center px-6 pb-8 text-center">
                <button
                  type="button"
                  onClick={handleGuestStart}
                  className="btn-cobalt inline-flex h-10 items-center justify-center rounded-full px-6 text-sm font-semibold text-white"
                >
                  Open web player
                </button>
                <p className="mt-5 text-xs leading-6 text-encore-subdued">
                  Three-panel desktop layout, floating mobile navigation, synced
                  lyrics, and IndexedDB offline audio storage.
                </p>
              </div>
            </div>

            {/* Card 2: Android App */}
            <div className="reveal-up flex flex-col overflow-hidden rounded-2xl border border-encore-hairline bg-encore-base transition-transform duration-200 hover:-translate-y-0.5">
              <div className="bg-encore-elevated px-6 pb-11 pt-8 text-center">
                <IconDeviceMobile
                  className="mx-auto h-5 w-5 text-encore-accent"
                  stroke={1.75}
                />
                <p className="mt-3 text-xs font-medium text-encore-subdued">
                  Native Media3 ExoPlayer
                </p>
                <h3 className="mt-1 text-xl font-semibold text-encore-text">
                  Android App
                </h3>
                <p className="mt-1 text-xs tabular-nums text-encore-subdued">
                  {apkMeta?.available && apkMeta.sizeBytes
                    ? `v3.0 • ${(apkMeta.sizeBytes / (1024 * 1024)).toFixed(1)} MB APK`
                    : "Background audio & lock-screen controls"}
                </p>
              </div>
              <div className="-mt-5 flex flex-1 flex-col items-center px-6 pb-8 text-center">
                <a
                  href="/api/download/android"
                  download="sangeet-android.apk"
                  className="btn-cobalt inline-flex h-10 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white"
                >
                  <IconDownload className="h-4 w-4" stroke={1.8} />
                  Download APK
                </a>
                <p className="mt-5 text-xs leading-6 text-encore-subdued">
                  Native foreground audio service, lock-screen media
                  notifications, Google sign-in deep link, and 120 Hz UI.
                </p>
              </div>
            </div>

            {/* Card 3: Windows Desktop in Rust */}
            <div className="reveal-up flex flex-col overflow-hidden rounded-2xl border border-encore-hairline bg-encore-base transition-transform duration-200 hover:-translate-y-0.5">
              <div className="bg-encore-elevated px-6 pb-11 pt-8 text-center">
                <IconDeviceDesktop
                  className="mx-auto h-5 w-5 text-encore-accent"
                  stroke={1.75}
                />
                <p className="mt-3 text-xs font-medium text-encore-subdued">
                  Built in Rust • Tauri v2
                </p>
                <h3 className="mt-1 text-xl font-semibold text-encore-text">
                  Windows App
                </h3>
                <p className="mt-1 text-xs tabular-nums text-encore-subdued">
                  {winMeta?.available && winMeta.sizeBytes
                    ? `Portable • ${(winMeta.sizeBytes / (1024 * 1024)).toFixed(1)} MB .exe`
                    : "Lightweight native Windows binary"}
                </p>
              </div>
              <div className="-mt-5 flex flex-1 flex-col items-center px-6 pb-8 text-center">
                <a
                  href="/api/download/windows"
                  download="Sangeet.exe"
                  className="btn-cobalt inline-flex h-10 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white"
                >
                  <IconDownload className="h-4 w-4" stroke={1.8} />
                  Download .exe
                </a>
                <p className="mt-5 text-xs leading-6 text-encore-subdued">
                  Compiled in Rust with native WebView2, ~3 MB footprint, Melo
                  desktop pet, system tray controls, and single-instance windowing.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 6: Multi-Column Footer with Shasant Signature & GitHub Link */}
      <SiteFooter />
    </div>
  );
}
