"use client";

import { useEffect, useRef, useState } from "react";
import {
  IconArrowLeft,
  IconArrowRight,
  IconArrowsShuffle,
  IconHeart,
  IconHeartFilled,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconRepeat,
  IconVolume,
  IconVolumeOff,
  IconX
} from "@tabler/icons-react";
import { getWindowsBridge, type DesktopPetState } from "@/lib/platform";
import { MeloPetSprite } from "@/components/player/melo-pet-sprite";

const PET_CHANNEL_NAME = "sangeet-desktop-pet";

declare global {
  interface Window {
    __sangeetDesktopPetState?: (state: DesktopPetState) => void;
  }
}

const EMPTY_STATE: DesktopPetState = {
  title: "Ready when you are",
  artist: "Your Sangeet sidekick",
  hasTrack: false,
  isPlaying: false
};

export function DesktopPetWindow() {
  const [pet, setPet] = useState(EMPTY_STATE);
  const [liked, setLiked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [shuffled, setShuffled] = useState(false);
  const [repeated, setRepeated] = useState(false);
  const bridge = getWindowsBridge();
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    window.__sangeetDesktopPetState = setPet;
    void bridge?.getDesktopPetState?.().then(setPet).catch(() => {});

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(PET_CHANNEL_NAME);
      channelRef.current = channel;
      channel.onmessage = (event) => {
        const data = event.data as { type?: string; state?: DesktopPetState } | null;
        if (data?.type === "state" && data.state) {
          setPet(data.state);
        }
      };
      channel.postMessage({ type: "ready" });
    }

    return () => {
      delete window.__sangeetDesktopPetState;
      channel?.close();
      channelRef.current = null;
    };
  }, [bridge]);

  const closePetWindow = () => {
    const winBridge = getWindowsBridge();
    if (winBridge?.closeDesktopPet) {
      void winBridge.closeDesktopPet().catch(() => {});
      return;
    }
    channelRef.current?.postMessage({ type: "control", action: "dock" });
    window.close();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      if (event.target instanceof Element && event.target.closest("button, input, textarea, [contenteditable='true']")) return;
      if (event.altKey && event.key.startsWith("Arrow")) {
        event.preventDefault();
        const step = event.shiftKey ? 64 : 20;
        const delta = event.key === "ArrowLeft" ? [-step, 0]
          : event.key === "ArrowRight" ? [step, 0]
            : event.key === "ArrowUp" ? [0, -step] : [0, step];
        void getWindowsBridge()?.moveDesktopPet?.(delta[0], delta[1]).catch(() => {});
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        sendControl("play_pause");
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        sendControl("previous");
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        sendControl("next");
      } else if (event.key.toLowerCase() === "m") {
        event.preventDefault();
        setMuted((v) => !v);
        sendControl("toggle_mute");
      } else if (event.key.toLowerCase() === "l") {
        event.preventDefault();
        setLiked((v) => !v);
        sendControl("like");
      } else if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        setShuffled((v) => !v);
        sendControl("toggle_shuffle");
      } else if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        setRepeated((v) => !v);
        sendControl("toggle_repeat");
      } else if (event.key === "Escape") {
        event.preventDefault();
        closePetWindow();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const sendControl = (action: string) => {
    const winBridge = getWindowsBridge();
    if (winBridge?.desktopPetControl) {
      void (winBridge.desktopPetControl as (a: string) => Promise<void>)(action).catch(() => {});
      return;
    }
    channelRef.current?.postMessage({ type: "control", action });
  };

  const startDrag = (event: React.MouseEvent<HTMLElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
    void getWindowsBridge()?.startDragging?.().catch(() => {});
  };

  return (
    <main
      className="sangeet-desktop-pet-window group"
      onMouseDown={startDrag}
      tabIndex={0}
      aria-label="Melo floating music pet. Drag to move; use Alt and arrow keys to reposition."
    >
      <button
        type="button"
        aria-label="Close floating pet"
        title="Hide pet"
        className="sangeet-desktop-pet-close"
        onClick={closePetWindow}
      >
        <IconX size={13} stroke={2} />
      </button>

      <div className="sangeet-desktop-pet-sprite-wrap" aria-live="polite">
        <MeloPetSprite
          isPlaying={pet.isPlaying}
          hasTrack={pet.hasTrack}
          size="lg"
          className="sangeet-desktop-pet-sprite"
        />
        {pet.isPlaying && (
          <span className="sangeet-desktop-pet-equalizer" aria-hidden="true">
            <i /><i /><i />
          </span>
        )}
      </div>

      <div className="sangeet-desktop-pet-hover-panel">
        <p className="sangeet-desktop-pet-name">
          MELO · {pet.hasTrack ? (pet.isPlaying ? "VIBING" : "CHILLING") : "IDLE"}
        </p>
        <p className="sangeet-desktop-pet-title" title={pet.title}>
          {pet.hasTrack ? pet.title : "Ready when you are"}
        </p>
        <p className="sangeet-desktop-pet-artist" title={pet.artist}>
          {pet.hasTrack ? pet.artist : "Your desktop music buddy"}
        </p>
        <div className="sangeet-desktop-pet-controls" aria-label="Music shortcuts">
          <PetControl
            label="Toggle shuffle"
            shortcut="S"
            onClick={() => { setShuffled((v) => !v); sendControl("toggle_shuffle"); }}
          >
            <IconArrowsShuffle size={13} stroke={1.9} className={shuffled ? "text-encore-accent" : ""} />
          </PetControl>
          <PetControl
            label="Previous track"
            shortcut="Left"
            onClick={() => sendControl("previous")}
          >
            <IconArrowLeft size={16} stroke={1.9} />
          </PetControl>
          <PetControl
            label={pet.isPlaying ? "Pause music" : "Play music"}
            shortcut="Space"
            emphasized
            onClick={() => sendControl("play_pause")}
          >
            {pet.isPlaying ? <IconPlayerPauseFilled size={15} /> : <IconPlayerPlayFilled size={15} />}
          </PetControl>
          <PetControl
            label="Next track"
            shortcut="Right"
            onClick={() => sendControl("next")}
          >
            <IconArrowRight size={16} stroke={1.9} />
          </PetControl>
          <PetControl
            label="Toggle repeat"
            shortcut="R"
            onClick={() => { setRepeated((v) => !v); sendControl("toggle_repeat"); }}
          >
            <IconRepeat size={13} stroke={1.9} className={repeated ? "text-encore-accent" : ""} />
          </PetControl>
          <PetControl
            label={liked ? "Unlike song" : "Like song"}
            shortcut="L"
            onClick={() => { setLiked((v) => !v); sendControl("like"); }}
          >
            {liked ? (
              <IconHeartFilled size={13} className="text-rose-400" />
            ) : (
              <IconHeart size={13} stroke={1.9} />
            )}
          </PetControl>
          <PetControl
            label={muted ? "Unmute" : "Mute"}
            shortcut="M"
            onClick={() => { setMuted((v) => !v); sendControl("toggle_mute"); }}
          >
            {muted ? <IconVolumeOff size={13} stroke={1.9} className="text-amber-400" /> : <IconVolume size={13} stroke={1.9} />}
          </PetControl>
        </div>
        <p className="sangeet-desktop-pet-hint">Drag to move · Alt+arrows reposition · Space play/pause</p>
      </div>
    </main>
  );
}

function PetControl({
  children,
  label,
  shortcut,
  emphasized = false,
  onClick
}: {
  children: React.ReactNode;
  label: string;
  shortcut: string;
  emphasized?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${label} (${shortcut})`}
      title={`${label} · ${shortcut}`}
      onClick={onClick}
      className={`sangeet-desktop-pet-control${emphasized ? " is-emphasized" : ""}`}
    >
      {children}
    </button>
  );
}
