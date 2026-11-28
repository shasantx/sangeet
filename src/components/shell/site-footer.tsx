import Link from "next/link";
import {
  ArrowUpRight,
  Compass,
  Github,
  HardDriveDownload,
  Headphones,
  Laptop,
  LayoutGrid,
  LogIn,
  Mic2,
  Scale,
  ShieldCheck,
  Smartphone,
  Tag
} from "lucide-react";
import { SangeetLogo } from "@/components/ui/sangeet-logo";

export function SiteFooter({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <footer className="mt-10 border-t border-encore-hairline px-4 py-6 text-xs text-encore-muted sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-medium text-encore-text">
              <SangeetLogo className="h-4 w-4" />
              Sangeet v3.0
            </span>
            <span>•</span>
            <span>
              Crafted by{" "}
              <a
                href="https://github.com/shasantx"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-encore-accent hover:underline"
              >
                Shasant
              </a>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://github.com/shasantx/sangeet"
              target="_blank"
              rel="noreferrer"
              className="group inline-flex items-center gap-1.5 text-encore-subdued transition-colors hover:text-encore-accent"
            >
              <Github
                className="sangeet-nav-icon h-3.5 w-3.5"
                strokeWidth={1.75}
              />
              <span>shasantx/sangeet</span>
            </a>
            <Link href="/privacy" className="hover:text-encore-text">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-encore-text">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="border-t border-encore-hairline bg-encore-shell px-6 py-16 text-encore-subdued">
      <div className="mx-auto max-w-6xl">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
          {/* Brand + Signature */}
          <div className="space-y-3">
            <Link href="/" className="group inline-flex items-center gap-2.5">
              <SangeetLogo className="sangeet-nav-icon h-8 w-8" />
              <span className="text-lg font-semibold tracking-tight text-encore-text">
                Sangeet
              </span>
              <span className="rounded-full border border-encore-hairline bg-encore-elevated px-2 py-0.5 text-[10px] font-semibold text-encore-subdued">
                v3.0
              </span>
            </Link>
            <p className="max-w-xs text-xs leading-relaxed text-encore-muted">
              Free, open-source music discovery and playback studio built for
              web, Android, and Rust Windows desktop.
            </p>
            <p className="pt-1 text-xs text-encore-subdued">
              Signed &amp; maintained by{" "}
              <a
                href="https://github.com/shasantx"
                target="_blank"
                rel="noreferrer"
                className="group inline-flex items-center gap-1 font-medium text-encore-accent hover:underline"
              >
                <span>Shasant (@shasantx)</span>
                <ArrowUpRight className="sangeet-nav-icon sangeet-icon-nudge h-3 w-3" />
              </a>
            </p>
          </div>

          {/* Product */}
          <div className="space-y-2.5 text-xs">
            <p className="font-semibold text-encore-text">Player</p>
            <ul className="space-y-2">
              <li>
                <Link
                  href="/home"
                  className="group inline-flex items-center gap-1.5 transition-colors hover:text-encore-accent"
                >
                  <Headphones className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent" />
                  <span>Web Studio</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/explore"
                  className="group inline-flex items-center gap-1.5 transition-colors hover:text-encore-accent"
                >
                  <Compass className="sangeet-nav-icon sangeet-icon-spin h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent" />
                  <span>Explore</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/lyrics"
                  className="group inline-flex items-center gap-1.5 transition-colors hover:text-encore-accent"
                >
                  <Mic2 className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent" />
                  <span>Synced Lyrics</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/offline"
                  className="group inline-flex items-center gap-1.5 transition-colors hover:text-encore-accent"
                >
                  <HardDriveDownload className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent" />
                  <span>Offline Library</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Platforms */}
          <div className="space-y-2.5 text-xs">
            <p className="font-semibold text-encore-text">Downloads</p>
            <ul className="space-y-2">
              <li>
                <a
                  href="/api/download/android"
                  className="group inline-flex items-center gap-1.5 transition-colors hover:text-encore-accent"
                >
                  <Smartphone className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent" />
                  <span>Android APK</span>
                </a>
              </li>
              <li>
                <a
                  href="/api/download/windows"
                  className="group inline-flex items-center gap-1.5 transition-colors hover:text-encore-accent"
                >
                  <Laptop className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent" />
                  <span>Windows (Rust)</span>
                </a>
              </li>
              <li>
                <Link
                  href="/more"
                  className="group inline-flex items-center gap-1.5 transition-colors hover:text-encore-accent"
                >
                  <LayoutGrid className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent" />
                  <span>All Features</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/auth"
                  className="group inline-flex items-center gap-1.5 transition-colors hover:text-encore-accent"
                >
                  <LogIn className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent" />
                  <span>Sign in</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Open Source */}
          <div className="space-y-2.5 text-xs">
            <p className="font-semibold text-encore-text">Open Source</p>
            <ul className="space-y-2">
              <li>
                <a
                  href="https://github.com/shasantx/sangeet"
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-1.5 transition-colors hover:text-encore-accent"
                >
                  <Github className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent" />
                  <span>GitHub Repository</span>
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/shasantx/sangeet/releases"
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-1.5 transition-colors hover:text-encore-accent"
                >
                  <Tag className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent" />
                  <span>Releases</span>
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/shasantx/sangeet/blob/main/LICENSE"
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-1.5 transition-colors hover:text-encore-accent"
                >
                  <Scale className="sangeet-nav-icon h-3.5 w-3.5 text-encore-muted group-hover:text-encore-accent" />
                  <span>MIT License</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Social icon pill */}
          <div className="flex items-start gap-2.5">
            <a
              href="https://github.com/shasantx/sangeet"
              target="_blank"
              rel="noreferrer"
              aria-label="Sangeet on GitHub"
              className="group flex h-10 w-10 items-center justify-center rounded-full border border-encore-hairline bg-encore-elevated text-encore-text transition-colors duration-150 hover:border-encore-accent hover:bg-encore-accent hover:text-encore-on-accent"
            >
              <Github
                className="sangeet-nav-icon h-4 w-4"
                strokeWidth={1.8}
              />
            </a>
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-encore-hairline pt-6 text-xs text-encore-muted">
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/privacy" className="hover:text-encore-text">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-encore-text">
              Terms
            </Link>
            <a
              href="https://github.com/shasantx/sangeet"
              target="_blank"
              rel="noreferrer"
              className="hover:text-encore-accent"
            >
              github.com/shasantx/sangeet
            </a>
          </div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px]">
            <ShieldCheck className="h-3.5 w-3.5 text-encore-accent" />
            <span>© {new Date().getFullYear()} Shasant • Sangeet v3.0 • MIT License</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
