"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  GlassButton,
  GlassIconButton,
  LiquidGlass
} from "glasskit-liquid-glass";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Download,
  Home,
  Library,
  LogOut,
  Minus,
  Moon,
  Play,
  Plus,
  Radio,
  Search,
  Square,
  Sun,
  User,
  X
} from "lucide-react";
import type { Track } from "@/types/music";
import { TrackArtwork } from "@/components/music/track-artwork";
import { SangeetLogo } from "@/components/ui/sangeet-logo";
import { JamIndicator } from "@/components/jam/jam-indicator";
import { useAuthStore } from "@/store/auth-store";
import { useLibraryStore } from "@/store/library-store";
import { usePlayerStore } from "@/store/player-store";
import { useUIStore } from "@/store/ui-store";
import { getWindowsBridge, usePlatform } from "@/lib/platform";
import { cn } from "@/lib/utils";

export function TopBar() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const searchDropdownRef = useRef<HTMLDivElement | null>(null);
  const profileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const syncSession = useAuthStore((s) => s.syncSession);

  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const openDownloadAppModal = useUIStore((s) => s.openDownloadAppModal);

  const { isWeb, isWindows } = usePlatform();

  const recentSearches = useLibraryStore((s) => s.recentSearches);
  const addRecentSearch = useLibraryStore((s) => s.addRecentSearch);
  const clearRecentSearches = useLibraryStore((s) => s.clearRecentSearches);
  const playTrack = usePlayerStore((s) => s.playTrack);

  const initialQuery = pathname === "/search" ? searchParams.get("q") ?? "" : "";
  const [query, setQuery] = useState(initialQuery);
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<Track[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [profileOpen, setProfileOpen] = useState(false);

  const closeSearch = useCallback(() => {
    setFocused(false);
    setActiveIndex(-1);
  }, []);
  const closeProfile = useCallback(() => setProfileOpen(false), []);

  // Click-outside for Search: check BOTH the search bar AND the detached suggestions popover
  useEffect(() => {
    if (!focused) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        searchWrapRef.current?.contains(target) ||
        searchDropdownRef.current?.contains(target)
      ) {
        return;
      }
      closeSearch();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeSearch();
    };
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [focused, closeSearch]);

  // Click-outside for Profile: check BOTH the trigger button AND the popover menu
  useEffect(() => {
    if (!profileOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        profileTriggerRef.current?.contains(target) ||
        profileMenuRef.current?.contains(target)
      ) {
        return;
      }
      closeProfile();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeProfile();
    };
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileOpen, closeProfile]);

  // Close popovers cleanly on route change
  useEffect(() => {
    setProfileOpen(false);
    setFocused(false);
    setActiveIndex(-1);
  }, [pathname]);

  useEffect(() => {
    void syncSession();
  }, [syncSession]);

  useEffect(() => {
    if (pathname === "/search") {
      setQuery(searchParams.get("q") ?? "");
    }
  }, [pathname, searchParams]);

  // Live debounced search suggestions
  useEffect(() => {
    setActiveIndex(-1);
    if (!focused || query.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const id = window.setTimeout(() => {
      fetch(`/api/music/search?q=${encodeURIComponent(query.trim())}`)
        .then((r) => r.json())
        .then((data) => {
          if (!cancelled && Array.isArray(data?.tracks)) {
            setSuggestions(data.tracks.slice(0, 5));
          }
        })
        .catch(() => {});
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [query, focused]);

  // Press "/" anywhere or tap mobile bottom Search orb to focus top search bar
  useEffect(() => {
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
      if (e.key === "/") {
        e.preventDefault();
        setFocused(true);
        inputRef.current?.focus();
      }
    };
    const onFocusTopSearch = () => {
      if (inputRef.current && inputRef.current.offsetParent !== null) {
        setFocused(true);
        inputRef.current.focus();
        inputRef.current.select();
      } else {
        window.dispatchEvent(new Event("sangeet:open-command"));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("sangeet:focus-top-search", onFocusTopSearch);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("sangeet:focus-top-search", onFocusTopSearch);
    };
  }, []);

  // Prefetch primary desktop routes so switching tabs feels instantaneous
  useEffect(() => {
    ["/home", "/explore", "/library", "/jam", "/offline", "/queue"].forEach(
      (route) => {
        router.prefetch(route);
      }
    );
  }, [router]);

  const isShowingSuggestions = query.trim().length >= 2 && suggestions.length > 0;
  const isShowingRecents = query.trim().length === 0 && recentSearches.length > 0;
  const showDropdown = focused && (isShowingSuggestions || isShowingRecents);
  const listLength = isShowingSuggestions
    ? suggestions.length
    : isShowingRecents
      ? recentSearches.length
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (showDropdown && activeIndex >= 0 && activeIndex < listLength) {
      if (isShowingSuggestions) {
        const track = suggestions[activeIndex];
        addRecentSearch(query.trim());
        playTrack(track, suggestions);
        closeSearch();
        return;
      }
      if (isShowingRecents) {
        const term = recentSearches[activeIndex];
        setQuery(term);
        closeSearch();
        router.push(`/search?q=${encodeURIComponent(term)}`);
        return;
      }
    }
    const trimmed = query.trim();
    closeSearch();
    if (trimmed) {
      addRecentSearch(trimmed);
      router.push(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/search");
    }
  };

  const profileLabel =
    !user || user.mode === "guest" ? "Guest" : user.name;

  return (
    <header
      data-tauri-drag-region
      className={cn(
        "sangeet-glass-navbar fixed inset-x-0 top-0 z-30 flex min-h-16 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-encore-shell/75 pl-[max(14px,env(safe-area-inset-left))] pr-[max(14px,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] backdrop-blur-2xl select-none sm:px-4",
        theme === "dark" ? "stage-tone-dark" : "stage-tone-light"
      )}
    >
      {/* Left: Brand + Mobile Back (on secondary pages) + Desktop Back/Forward Pill */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {pathname !== "/home" && (
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-encore-elevated text-encore-text transition-colors hover:bg-encore-highlight active:scale-95 sm:hidden"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2} />
          </button>
        )}
        <Link
          href="/home"
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-encore-text transition-opacity duration-150 hover:opacity-90 md:w-auto md:gap-2 md:px-2",
            pathname !== "/home" && "hidden sm:flex"
          )}
          title="Sangeet"
        >
          <SangeetLogo className="h-8 w-8" />
          <span className="hidden text-[15px] font-semibold tracking-tight text-encore-text md:inline">
            Sangeet
          </span>
        </Link>

        <div className="hidden sm:block">
          <LiquidGlass
            radius={999}
            bezelWidth={18}
            refraction={0.85}
            interactive
            variant={theme === "dark" ? "dark" : "clear"}
            className="h-11"
          >
            <div className="flex h-full items-center gap-0.5 p-1">
              <button
                type="button"
                onClick={() => router.back()}
                aria-label="Go back"
                className="flex h-9 w-9 items-center justify-center rounded-full text-encore-subdued transition-colors duration-150 hover:bg-encore-hover hover:text-encore-text active:scale-95"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.9} />
              </button>
              <span aria-hidden="true" className="h-4 w-px bg-encore-hairline" />
              <button
                type="button"
                onClick={() => router.forward()}
                aria-label="Go forward"
                className="flex h-9 w-9 items-center justify-center rounded-full text-encore-subdued transition-colors duration-150 hover:bg-encore-hover hover:text-encore-text active:scale-95"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.9} />
              </button>
            </div>
          </LiquidGlass>
        </div>
      </div>

      {/* Center: Desktop Spotlight Search Orb + Segmented Nav Pill (matches desktop ref) / Mobile Search Capsule */}
      <div
        ref={searchWrapRef}
        className="flex min-w-0 flex-1 items-center justify-center gap-2 max-w-[560px]"
      >
        {/* Desktop (md+): Segmented Liquid Glass Nav Pill (left) + Detached Search Glass Orb (right) */}
        <div className="hidden items-center gap-2 md:flex">
          <LiquidGlass
            radius={999}
            bezelWidth={20}
            refraction={0.88}
            interactive
            variant={theme === "dark" ? "dark" : "clear"}
            className="h-11"
          >
            <nav aria-label="Primary" className="flex h-full items-center gap-0.5 p-1">
              {[
                { href: "/home", label: "Home", icon: Home, spin: false },
                { href: "/explore", label: "Explore", icon: Compass, spin: true },
                { href: "/library", label: "My Library", icon: Library, spin: false },
                { href: "/jam", label: "Jam", icon: Radio, spin: false }
              ].map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/home"
                    ? pathname === "/home"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors duration-150",
                      active
                        ? "bg-encore-highlight text-encore-text"
                        : "text-encore-subdued hover:text-encore-text"
                    )}
                  >
                    <Icon
                      className={cn(
                        "sangeet-nav-icon h-3.5 w-3.5",
                        item.spin && "sangeet-icon-spin",
                        active ? "text-encore-accent" : "text-current"
                      )}
                      strokeWidth={1.9}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </LiquidGlass>

          <GlassIconButton
            aria-label="Search (Ctrl+K)"
            title="Search (Ctrl+K or /)"
            variant={theme === "dark" ? "dark" : "clear"}
            onClick={() =>
              window.dispatchEvent(new Event("sangeet:open-command"))
            }
          >
            <Search className="h-4 w-4" strokeWidth={1.9} />
          </GlassIconButton>
        </div>

        {/* Mobile (< md): Clean Static Shasant-Portfolio Search Pill (no Liquid Glass on Android/mobile) */}
        <div className="w-full md:hidden">
          <div className="h-11 flex-1 rounded-full border border-encore-hairline bg-encore-elevated shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors focus-within:border-encore-accent/55">
            <form onSubmit={handleSubmit} className="relative flex h-full w-full min-w-0 items-center">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-encore-subdued"
                strokeWidth={1.85}
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onFocus={() => setFocused(true)}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (!showDropdown || listLength === 0) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActiveIndex((prev) => (prev + 1) % listLength);
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActiveIndex((prev) =>
                      prev <= 0 ? listLength - 1 : prev - 1
                    );
                  } else if (e.key === "Escape") {
                    closeSearch();
                    inputRef.current?.blur();
                  }
                }}
                placeholder="Search songs, artists..."
                className={cn(
                  "h-11 w-full min-w-0 border-0 bg-transparent pl-10 text-sm text-encore-text placeholder:text-encore-muted outline-none",
                  query ? "pr-10" : "pr-3"
                )}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setSuggestions([]);
                    setActiveIndex(-1);
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-encore-muted transition-colors hover:bg-encore-hover hover:text-encore-text"
                >
                  <X className="h-4 w-4" strokeWidth={1.8} />
                </button>
              )}
            </form>
          </div>
        </div>
      </div>

      {/* Right: Jam, Get App GlassButton, Mobile Explore, Theme Orb, Profile */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <JamIndicator />
        {isWeb && (
          <div className="hidden lg:block">
            <GlassButton
              variant="prominent"
              icon={<Download className="h-3.5 w-3.5" strokeWidth={2} />}
              onClick={() =>
                openDownloadAppModal(
                  "Get 1-click offline downloads & local music scanning with Sangeet for Android and Windows."
                )
              }
            >
              Get App
            </GlassButton>
          </div>
        )}

        <Link
          href="/explore"
          aria-label="Explore"
          title="Explore genres & moods"
          aria-current={pathname === "/explore" ? "page" : undefined}
          className={cn(
            "dhun-glass-orb flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-150 sm:hidden",
            pathname === "/explore"
              ? "bg-encore-accent text-white"
              : "text-encore-text"
          )}
        >
          <Compass className="h-4 w-4" strokeWidth={1.85} />
        </Link>

        <GlassIconButton
          aria-label={
            theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
          }
          title={
            theme === "dark"
              ? "Switch to light theme (T)"
              : "Switch to dark theme (T)"
          }
          variant={theme === "dark" ? "dark" : "clear"}
          onClick={toggleTheme}
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" strokeWidth={1.85} />
          ) : (
            <Moon className="h-4 w-4" strokeWidth={1.85} />
          )}
        </GlassIconButton>

        <LiquidGlass
          radius={999}
          bezelWidth={18}
          refraction={0.85}
          interactive
          variant={theme === "dark" ? "dark" : "clear"}
          className="h-11 shrink-0"
        >
          <div className="flex h-11 items-center p-1">
            <button
              ref={profileTriggerRef}
              type="button"
              onClick={() => setProfileOpen((o) => !o)}
              aria-expanded={profileOpen}
              aria-label="Profile menu"
              className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-medium text-encore-text transition-colors hover:bg-encore-hover sm:w-auto sm:gap-2 sm:pl-0.5 sm:pr-2.5"
            >
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={profileLabel}
                  className="h-8 w-8 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-encore-tinted text-encore-accent">
                  <User className="h-4 w-4" strokeWidth={1.7} />
                </span>
              )}
              <span className="hidden max-w-[84px] truncate leading-none sm:inline lg:max-w-[104px]">
                {profileLabel}
              </span>
            </button>
          </div>
        </LiquidGlass>

        {/* Curved Smooth Desktop Window Controls (always visible on Windows, including 420px mini-player) */}
        {isWindows && (
          <LiquidGlass
            radius={999}
            bezelWidth={18}
            refraction={0.85}
            interactive
            variant={theme === "dark" ? "dark" : "clear"}
            className="ml-1 flex h-11 shrink-0"
          >
            <div
              data-no-drag
              onMouseDown={(e) => e.stopPropagation()}
              className="flex h-full items-center gap-0.5 p-1"
            >
              <button
                type="button"
                aria-label="Minimize window"
                title="Minimize"
                onClick={() => void getWindowsBridge()?.minimizeWindow?.()}
                className="flex h-9 w-9 items-center justify-center rounded-full text-encore-subdued transition-colors duration-150 hover:bg-encore-hover hover:text-encore-text"
              >
                <Minus className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
              <button
                type="button"
                aria-label="Maximize or restore window"
                title="Maximize"
                onClick={() => void getWindowsBridge()?.toggleMaximizeWindow?.()}
                className="flex h-9 w-9 items-center justify-center rounded-full text-encore-subdued transition-colors duration-150 hover:bg-encore-hover hover:text-encore-text"
              >
                <Square className="h-3 w-3" strokeWidth={2} />
              </button>
              <button
                type="button"
                aria-label="Close to tray"
                title="Close to tray"
                onClick={() => void getWindowsBridge()?.closeWindow?.()}
                className="flex h-9 w-9 items-center justify-center rounded-full text-encore-subdued transition-colors duration-150 hover:bg-[#ff0000] hover:text-white"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
          </LiquidGlass>
        )}
      </div>

      {/* Search Suggestions Popover (Liquid Glass frosted card) */}
      {showDropdown && (
        <div
          ref={searchDropdownRef}
          onMouseDown={(e) => e.preventDefault()}
          className="absolute left-2.5 right-2.5 top-[68px] z-50 mx-auto max-w-[540px]"
        >
          <LiquidGlass
            radius={22}
            bezelWidth={20}
            refraction={0.9}
            interactive
            variant={theme === "dark" ? "dark" : "clear"}
            className="sangeet-topbar-glass sangeet-glass-popover"
          >
            <div className="p-1.5">
              {isShowingSuggestions ? (
                <div className="space-y-0.5">
                  <p className="px-2.5 py-1.5 text-xs font-medium text-encore-muted">
                    Instant results
                  </p>
                  {suggestions.map((track, idx) => (
                    <button
                      key={track.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        addRecentSearch(query.trim());
                        playTrack(track, suggestions);
                        closeSearch();
                      }}
                      className={cn(
                        "flex min-h-[44px] w-full items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-left transition-colors duration-150",
                        activeIndex === idx
                          ? "bg-encore-tinted/80"
                          : "hover:bg-encore-hover"
                      )}
                    >
                      <TrackArtwork
                        src={track.thumbnail}
                        trackId={track.id}
                        alt={track.title}
                        className="h-8 w-8 shrink-0 rounded-md"
                        iconClassName="h-3.5 w-3.5"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-encore-text">
                          {track.title}
                        </p>
                        <p className="truncate text-xs text-encore-muted">
                          {track.artist}
                        </p>
                      </div>
                      <Play
                        className="h-3.5 w-3.5 shrink-0 text-encore-accent"
                        strokeWidth={1.8}
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between px-2.5 py-1">
                    <span className="text-xs font-medium text-encore-muted">
                      Recent searches
                    </span>
                    <button
                      type="button"
                      onClick={clearRecentSearches}
                      className="min-h-[36px] rounded-[6px] px-2 text-xs text-encore-muted hover:text-encore-text"
                    >
                      Clear
                    </button>
                  </div>
                  {recentSearches.map((term, idx) => (
                    <button
                      key={term}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        setQuery(term);
                        closeSearch();
                        router.push(`/search?q=${encodeURIComponent(term)}`);
                      }}
                      className={cn(
                        "flex min-h-[44px] w-full items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-left text-xs text-encore-text transition-colors duration-150",
                        activeIndex === idx
                          ? "bg-encore-tinted/80"
                          : "hover:bg-encore-hover"
                      )}
                    >
                      <Clock
                        className="h-3.5 w-3.5 text-encore-muted"
                        strokeWidth={1.6}
                      />
                      <span className="truncate">{term}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </LiquidGlass>
        </div>
      )}

      {/* Profile Menu Popover — Liquid Glass Card */}
      {profileOpen && (
        <div
          ref={profileMenuRef}
          className="absolute right-2.5 top-[68px] z-50 w-64 sm:right-4"
        >
          <LiquidGlass
            radius={24}
            bezelWidth={20}
            refraction={0.9}
            interactive
            variant={theme === "dark" ? "dark" : "clear"}
            className="sangeet-topbar-glass sangeet-glass-popover"
          >
            <div className="p-2">
              <div className="px-2.5 py-2">
                <p className="truncate text-xs font-semibold text-encore-text">
                  {user?.name || "Guest listener"}
                </p>
                <p className="truncate text-xs text-encore-subdued">
                  {user?.email || `${user?.mode || "Guest"} mode`}
                </p>
              </div>
              <div className="my-1 h-px bg-encore-hairline" />
              <div className="space-y-0.5 py-1">
                <button
                  type="button"
                  onClick={() => {
                    closeProfile();
                    window.dispatchEvent(new Event("sangeet:create-playlist"));
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-xs font-semibold text-encore-accent transition-colors hover:bg-encore-hover"
                >
                  <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
                  <span>Create playlist</span>
                </button>
                <Link
                  href="/stats"
                  onClick={closeProfile}
                  className="flex min-h-[44px] items-center rounded-xl px-2.5 text-xs font-medium text-encore-text transition-colors hover:bg-encore-hover"
                >
                  Listening stats
                </Link>
                <Link
                  href="/settings"
                  onClick={closeProfile}
                  className="flex min-h-[44px] items-center rounded-xl px-2.5 text-xs text-encore-subdued transition-colors hover:bg-encore-hover hover:text-encore-text"
                >
                  Settings &amp; Equalizer
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    toggleTheme();
                  }}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-left text-xs text-encore-subdued transition-colors hover:bg-encore-hover hover:text-encore-text"
                >
                  <span>Appearance</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-encore-tinted px-2.5 py-0.5 text-[11px] font-semibold capitalize text-encore-accent">
                    {theme}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeProfile();
                    window.dispatchEvent(new Event("sangeet:open-shortcuts"));
                  }}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-left text-xs text-encore-subdued transition-colors hover:bg-encore-hover hover:text-encore-text"
                >
                  <span>Keyboard shortcuts</span>
                  <kbd className="font-mono text-[10px] text-encore-muted">?</kbd>
                </button>
                {isWeb && (
                  <Link
                    href="/"
                    onClick={closeProfile}
                    className="flex min-h-[44px] items-center rounded-xl px-2.5 text-xs text-encore-subdued transition-colors hover:bg-encore-hover hover:text-encore-text"
                  >
                    Overview page
                  </Link>
                )}
              </div>
              <div className="my-1 h-px bg-encore-hairline" />
              {user ? (
                <button
                  type="button"
                  onClick={async () => {
                    closeProfile();
                    await logout();
                    router.push("/auth");
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-xs font-medium text-encore-negative transition-colors hover:bg-encore-hover"
                >
                  <LogOut className="h-3.5 w-3.5" strokeWidth={1.6} />
                  Sign out
                </button>
              ) : (
                <Link
                  href="/auth"
                  onClick={closeProfile}
                  className="flex min-h-[44px] items-center rounded-xl px-2.5 text-xs font-semibold text-encore-accent transition-colors hover:bg-encore-hover"
                >
                  Sign in
                </Link>
              )}
            </div>
          </LiquidGlass>
        </div>
      )}
    </header>
  );
}
