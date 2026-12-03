"use client";

import { useEffect, useState } from "react";
import { pickHeroColor } from "@/lib/utils";

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const colorCache = new Map<string, RgbColor>();

function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace("#", "");
  const num = parseInt(clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean, 16);
  if (Number.isNaN(num)) return { r: 72, g: 38, b: 44 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

/** Clamp luminance so white text always maintains crisp contrast over the gradient. */
function tuneForDarkPlayer(r: number, g: number, b: number): RgbColor {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  // Gently boost saturation if too gray, cap brightness so it feels rich like YouTube Music
  let nr = r;
  let ng = g;
  let nb = b;
  const lum = 0.2126 * nr + 0.7152 * ng + 0.0722 * nb;
  if (lum > 145) {
    const scale = 145 / lum;
    nr *= scale;
    ng *= scale;
    nb *= scale;
  } else if (lum < 48 && max > 10) {
    const scale = Math.min(2.0, 56 / Math.max(lum, 18));
    nr = Math.min(180, nr * scale);
    ng = Math.min(180, ng * scale);
    nb = Math.min(180, nb * scale);
  }
  if (max - min < 18 && max > 20) {
    // Keep near-monochrome artwork sleek slate instead of muddy brown
    const avg = Math.round(Math.min(96, Math.max(46, (nr + ng + nb) / 3)));
    return { r: avg, g: avg, b: Math.min(108, avg + 6) };
  }
  return {
    r: Math.round(nr),
    g: Math.round(ng),
    b: Math.round(nb)
  };
}

export function useArtworkColor(trackId?: string, thumbnail?: string): RgbColor {
  const fallbackHex = pickHeroColor(trackId || "sangeet");
  const fallbackRgb = tuneForDarkPlayer(
    hexToRgb(fallbackHex).r,
    hexToRgb(fallbackHex).g,
    hexToRgb(fallbackHex).b
  );
  const cacheKey = thumbnail || trackId || "default";

  const [color, setColor] = useState<RgbColor>(
    () => colorCache.get(cacheKey) ?? fallbackRgb
  );

  useEffect(() => {
    const cached = colorCache.get(cacheKey);
    if (cached) {
      setColor(cached);
      return;
    }
    setColor(fallbackRgb);
    if (!thumbnail || typeof window === "undefined") return;

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";

    img.onload = () => {
      if (cancelled) return;
      try {
        const size = 24;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let weightSum = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 180) continue;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          const lum = (r + g + b) / 3;
          // Prefer vibrant mid-tones over pure black/white borders
          if (lum < 18 || lum > 242) continue;
          const w = 0.25 + sat * sat * 2.5;
          rSum += r * w;
          gSum += g * w;
          bSum += b * w;
          weightSum += w;
        }

        if (weightSum > 0) {
          const tuned = tuneForDarkPlayer(
            rSum / weightSum,
            gSum / weightSum,
            bSum / weightSum
          );
          if (colorCache.size > 80) {
            const first = colorCache.keys().next().value;
            if (first) colorCache.delete(first);
          }
          colorCache.set(cacheKey, tuned);
          setColor(tuned);
        }
      } catch {
        // Cross-origin canvas taint — keep deterministic hero fallback
      }
    };

    img.src = thumbnail;
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey, thumbnail]);

  return color;
}

export function buildYouTubeMusicGradient(c: RgbColor): string {
  const dr = Math.round(c.r * 0.28);
  const dg = Math.round(c.g * 0.28);
  const db = Math.round(c.b * 0.28);
  return `radial-gradient(120% 70% at 50% 0%, rgba(${c.r}, ${c.g}, ${c.b}, 0.72) 0%, rgba(${c.r}, ${c.g}, ${c.b}, 0.28) 48%, transparent 80%), linear-gradient(180deg, rgba(${dr}, ${dg}, ${db}, 0.98) 0%, #0d0d0d 100%)`;
}

export function buildYouTubeSheetGradient(c: RgbColor): string {
  const dr = Math.round(c.r * 0.34);
  const dg = Math.round(c.g * 0.34);
  const db = Math.round(c.b * 0.34);
  return `linear-gradient(180deg, rgba(${dr}, ${dg}, ${db}, 0.96) 0%, rgba(${Math.round(dr * 0.55)}, ${Math.round(dg * 0.55)}, ${Math.round(db * 0.55)}, 0.98) 48%, #0d0d0d 100%)`;
}
