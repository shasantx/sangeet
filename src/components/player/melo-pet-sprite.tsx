"use client";

import { cn } from "@/lib/utils";

interface MeloPetSpriteProps {
  isPlaying: boolean;
  hasTrack?: boolean;
  size?: "sm" | "lg";
  className?: string;
}

/**
 * Animated ASCII-inspired vector companion ("Melo") with reactive expressions,
 * headphone earcups, and subtle beat bounce.
 */
export function MeloPetSprite({
  isPlaying,
  hasTrack = true,
  size = "sm",
  className
}: MeloPetSpriteProps) {
  const isLarge = size === "lg";
  const px = isLarge ? 104 : 38;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "sangeet-melo-wrap relative inline-flex shrink-0 items-center justify-center select-none",
        isPlaying && "is-playing",
        !hasTrack && "is-idle",
        className
      )}
      style={{ width: px, height: px }}
    >
      <svg
        viewBox="0 0 64 64"
        width={px}
        height={px}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="sangeet-melo-svg overflow-visible"
      >
        {/* Headphone band */}
        <path
          d="M14 31C14 19.954 22.059 11 32 11C41.941 11 50 19.954 50 31"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          className="text-encore-accent"
        />

        {/* Left & Right Headphone Earcups */}
        <rect
          x="7"
          y="27"
          width="8"
          height="16"
          rx="4"
          fill="currentColor"
          className="sangeet-melo-ear text-encore-accent"
        />
        <rect
          x="49"
          y="27"
          width="8"
          height="16"
          rx="4"
          fill="currentColor"
          className="sangeet-melo-ear text-encore-accent"
        />

        {/* Main rounded cube body */}
        <rect
          x="14"
          y="18"
          width="36"
          height="34"
          rx="12"
          fill="#16161a"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="2"
        />

        {/* Inner visor screen */}
        <rect
          x="19"
          y="24"
          width="26"
          height="20"
          rx="7"
          fill="#0b0b0e"
        />

        {/* ASCII-style expressive eyes */}
        {isPlaying ? (
          <g className="sangeet-melo-eyes-happy" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            {/* ^  ^ happy vibing eyes */}
            <path d="M23 33L26 30L29 33" />
            <path d="M35 33L38 30L41 33" />
          </g>
        ) : (
          <g className="sangeet-melo-eyes-blink" fill="#ffffff">
            <rect x="24" y="30" width="3.5" height="5" rx="1.75" />
            <rect x="36.5" y="30" width="3.5" height="5" rx="1.75" />
          </g>
        )}

        {/* Mouth: singing / smiling / chill */}
        {isPlaying ? (
          <path
            d="M28.5 37.5C29.5 40 34.5 40 35.5 37.5"
            stroke="#ff3b30"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        ) : hasTrack ? (
          <path
            d="M29 38H35"
            stroke="rgba(255,255,255,0.65)"
            strokeWidth="2"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M30 38.5C31 39.3 33 39.3 34 38.5"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        )}

        {/* Little feet */}
        <rect x="22" y="52" width="6" height="4" rx="2" fill="#2a2a32" />
        <rect x="36" y="52" width="6" height="4" rx="2" fill="#2a2a32" />

        {/* Floating music note when playing */}
        {isPlaying && (
          <g className="sangeet-melo-note" fill="#ff3b30">
            <path d="M53 9V16.5C52.4 16.2 51.7 16.2 51.1 16.4C50 16.8 49.3 17.8 49.6 18.7C49.9 19.6 51.1 20 52.2 19.6C53.2 19.3 53.9 18.4 53.9 17.6V11.5L58 10.5V15.5C57.4 15.2 56.7 15.2 56.1 15.4C55 15.8 54.3 16.8 54.6 17.7C54.9 18.6 56.1 19 57.2 18.6C58.2 18.3 58.9 17.4 58.9 16.6V7.5L53 9Z" />
          </g>
        )}
      </svg>
    </span>
  );
}
