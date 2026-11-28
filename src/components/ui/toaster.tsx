"use client";

import { LiquidGlass } from "glasskit-liquid-glass";
import { CheckCircle2, Info, XCircle } from "lucide-react";
import { useToastStore } from "@/store/toast-store";
import { useUIStore } from "@/store/ui-store";
import { cn } from "@/lib/utils";

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);
  const theme = useUIStore((s) => s.theme);

  if (toasts.length === 0) return null;

  return (
    <div
      className={cn(
        "pointer-events-none fixed bottom-[calc(156px+env(safe-area-inset-bottom))] left-1/2 z-[100] flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 flex-col items-center gap-2 md:bottom-24",
        theme === "dark" ? "stage-tone-dark" : "stage-tone-light"
      )}
    >
      {toasts.map((toast) => (
        <LiquidGlass
          key={toast.id}
          radius={999}
          bezelWidth={18}
          refraction={0.9}
          interactive={false}
          variant={theme === "dark" ? "dark" : "clear"}
          className="studio-enter pointer-events-auto"
        >
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className={cn(
              "flex items-center gap-2 px-4 py-2 text-xs font-semibold",
              toast.tone === "error" ? "text-encore-negative" : "text-encore-text"
            )}
          >
            {toast.tone === "success" ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-encore-accent" />
            ) : toast.tone === "error" ? (
              <XCircle className="h-3.5 w-3.5 text-encore-negative" />
            ) : (
              <Info className="h-3.5 w-3.5 text-encore-accent" />
            )}
            <span>{toast.message}</span>
          </button>
        </LiquidGlass>
      ))}
    </div>
  );
}
