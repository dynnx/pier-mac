import { useEffect, useRef, useState } from "react";
import { Topbar } from "@/chrome/topbar";
import { useT } from "@/lib/i18n";
import type { PlayerSnapshot } from "@/lib/player/bridge";
import { markPlaybackTrace } from "@/lib/perf/playback-trace";
import type { PlayerSrc } from "@/lib/view";
import { ChannelTile } from "./channel-tile";

/**
 * The Studio look's wait screen for a live channel: black, the channel's logo tile and name,
 * a small spinner with "Preparing" and a Back link. It shows and hides on the same rules as the
 * film loader (until the first frame, not after an error or the end), then fades out.
 */
export function StudioLiveLoader({
  src,
  snap,
  forceShow,
  onCancel,
  onShowingChange,
}: {
  src: PlayerSrc;
  snap: PlayerSnapshot;
  forceShow?: boolean;
  onCancel: () => void;
  onShowingChange?: (showing: boolean) => void;
}) {
  const t = useT();
  const everPlayedRef = useRef(false);
  if (snap.firstFrameReady) everPlayedRef.current = true;
  const sessionKey = `${src.meta.id}::${src.episode?.season ?? ""}:${src.episode?.episode ?? ""}`;
  const lastSessionRef = useRef(sessionKey);
  if (lastSessionRef.current !== sessionKey) {
    lastSessionRef.current = sessionKey;
    everPlayedRef.current = false;
  }
  const showing =
    !!forceShow || (!everPlayedRef.current && snap.errorCode == null && snap.status !== "ended");

  useEffect(() => {
    if (showing) markPlaybackTrace(src.playbackTraceId, "loader-shown");
  }, [showing, src.playbackTraceId]);
  useEffect(() => {
    onShowingChange?.(showing);
  }, [showing, onShowingChange]);
  useEffect(() => () => onShowingChange?.(false), [onShowingChange]);

  const [mounted, setMounted] = useState(showing);
  useEffect(() => {
    if (showing) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), 320);
    return () => window.clearTimeout(timer);
  }, [showing]);
  if (!mounted) return null;

  const name = src.meta.name || src.title || "";
  const logo = src.meta.logo ?? src.meta.poster ?? null;

  return (
    <div
      data-tauri-drag-region
      className={`absolute inset-0 z-[80] bg-black transition-opacity duration-300 motion-reduce:transition-none ${
        showing ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <Topbar connecting />
      <div
        data-tauri-drag-region
        className="studio-anim-fade-in absolute inset-0 flex flex-col items-center justify-center gap-4"
      >
        <ChannelTile channel={{ name, logo }} size="lg" />
        <p dir="auto" className="max-w-[70vw] truncate text-[15px] font-semibold text-white">
          {name}
        </p>
        <p
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 text-[13px] text-white/60"
        >
          <span
            aria-hidden
            className="size-3.5 animate-spin rounded-full border-2 border-white/25 border-t-white/80 motion-reduce:animate-none"
          />
          {snap.buffering ? t("Buffering") : t("Preparing")}
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="mt-2 h-8 rounded-full px-3.5 text-[13px] font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          {t("Back")}
        </button>
      </div>
    </div>
  );
}
