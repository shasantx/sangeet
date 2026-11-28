"use client";

import { useEffect } from "react";
import {
  GlassSettingsProvider,
  useGlassSettings
} from "glasskit-liquid-glass";
import { useUIStore } from "@/store/ui-store";
import { getAndroidBridge, getPlatform, getWindowsBridge } from "@/lib/platform";

function ThemeAndGlassSync({ children }: { children: React.ReactNode }) {
  const theme = useUIStore((s) => s.theme);
  const { updateSetting } = useGlassSettings();

  useEffect(() => {
    const root = document.documentElement;
    const platform = getPlatform();
    root.classList.remove("dark", "light");
    root.classList.add(theme);
    root.dataset.theme = theme;
    root.dataset.platform = platform;

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", theme === "light" ? "#ffffff" : "#0f0f0f");
    }

    updateSetting("siteTheme", theme);

    try {
      getAndroidBridge()?.setSystemTheme?.(theme);
      getWindowsBridge()?.setSystemTheme?.(theme);
    } catch {}
  }, [theme, updateSetting]);

  return <>{children}</>;
}

export function LiquidGlassProvider({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <GlassSettingsProvider
      persistTheme={false}
      defaultSettings={{
        refraction: 0.88,
        blur: 3.4,
        aberration: 0.16,
        specular: 0.95,
        bezelWidth: 24,
        saturation: 1.3,
        renderMode: "auto",
        useSvgRefraction: false,
        siteTheme: "dark"
      }}
    >
      <ThemeAndGlassSync>{children}</ThemeAndGlassSync>
    </GlassSettingsProvider>
  );
}
