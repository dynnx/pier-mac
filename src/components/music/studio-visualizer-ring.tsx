import { useEffect, useRef } from "react";
import { acquireMusicMeter, type MusicAudioMeterState } from "@/lib/music/audio-meter";
import { DOCK_VISUALIZER_BARS, musicDockSpectrum } from "@/lib/music/dock-visualizer";
import type { MusicTrack } from "@/lib/music/types";

/** Room around the artwork for the longest bar, in CSS pixels. */
export const STUDIO_RING_REACH = 46;
const BAR_WIDTH = 2.5;
const BAR_PITCH = 8;
const REST = 0.06;

/** Linear read between the eight measured octave bands; `at` runs 0 (lowest) to 1 (highest). */
function bandAt(levels: readonly number[], at: number): number {
  const scaled = Math.max(0, Math.min(1, at)) * (DOCK_VISUALIZER_BARS - 1);
  const low = Math.floor(scaled);
  const high = Math.min(DOCK_VISUALIZER_BARS - 1, low + 1);
  const mix = scaled - low;
  return levels[low] * (1 - mix) + levels[high] * mix;
}

/** A fixed per-bar texture so neighbouring bars do not move as one flat block. */
function grain(index: number): number {
  const x = Math.sin(index * 12.9898) * 43758.5453;
  return 0.72 + (x - Math.floor(x)) * 0.28;
}

/**
 * The bars around the full-screen artwork: a row rising from the top edge, taller toward the
 * corners, and rows reaching out from both sides, longest at the middle. Heights come from the
 * native octave meter only. Where there is no meter (a browser, a video, a cast) the bars sit at
 * a quiet rest shape instead of inventing a spectrum. Reduced motion draws the rest shape once.
 */
export function StudioVisualizerRing({
  track,
  playing,
  enabled,
  size,
}: {
  track: MusicTrack;
  playing: boolean;
  enabled: boolean;
  /** Edge of the square artwork in CSS pixels. */
  size: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trackId = track.id;
  const connectorId = track.connectorId ?? null;
  const live = enabled && playing && track.mediaKind !== "video" && size > 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size <= 0) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const outer = size + STUDIO_RING_REACH * 2;
    canvas.width = Math.round(outer * ratio);
    canvas.height = Math.round(outer * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    const across = Math.max(8, Math.floor((size - BAR_PITCH) / BAR_PITCH));
    const down = Math.max(6, Math.floor((size * 0.86) / BAR_PITCH));
    const topBars = new Float32Array(across);
    const sideBars = new Float32Array(down);
    let target = musicDockSpectrum(undefined, false);
    let frame = 0;
    let release: (() => void) | undefined;
    const color =
      getComputedStyle(canvas).getPropertyValue("--studio-ring-color").trim() ||
      "rgba(255, 246, 226, 0.62)";

    const shape = (
      levels: readonly number[],
      topIndex: number | null,
      sideIndex: number | null,
    ) => {
      if (topIndex !== null) {
        // Corners carry the low end, the middle the highs.
        const u = across === 1 ? 0.5 : topIndex / (across - 1);
        const fromCenter = Math.abs(u - 0.5) * 2;
        const corner = 0.35 + fromCenter * 0.65;
        return Math.max(REST * corner, bandAt(levels, 1 - fromCenter) * corner * grain(topIndex));
      }
      const v = down === 1 ? 0.5 : (sideIndex ?? 0) / (down - 1);
      const fromMiddle = Math.abs(v - 0.5) * 2;
      const middle = 1 - fromMiddle * 0.72;
      return Math.max(
        REST * middle,
        bandAt(levels, fromMiddle) * middle * grain((sideIndex ?? 0) + 97),
      );
    };

    const draw = () => {
      context.clearRect(0, 0, outer, outer);
      context.fillStyle = color;
      const start = STUDIO_RING_REACH;
      const topSpan = (across - 1) * BAR_PITCH;
      const topOffset = start + (size - topSpan) / 2 - BAR_WIDTH / 2;
      for (let i = 0; i < across; i += 1) {
        const length = 4 + topBars[i] * (STUDIO_RING_REACH - 12);
        context.beginPath();
        context.roundRect(
          topOffset + i * BAR_PITCH,
          start - 8 - length,
          BAR_WIDTH,
          length,
          BAR_WIDTH / 2,
        );
        context.fill();
      }
      const sideSpan = (down - 1) * BAR_PITCH;
      const sideOffset = start + (size - sideSpan) / 2 - BAR_WIDTH / 2;
      for (let i = 0; i < down; i += 1) {
        const length = 4 + sideBars[i] * (STUDIO_RING_REACH - 12);
        const y = sideOffset + i * BAR_PITCH;
        context.beginPath();
        context.roundRect(start - 8 - length, y, length, BAR_WIDTH, BAR_WIDTH / 2);
        context.roundRect(start + size + 8, y, length, BAR_WIDTH, BAR_WIDTH / 2);
        context.fill();
      }
    };

    const settle = (instant: boolean) => {
      let moving = false;
      for (let i = 0; i < across; i += 1) {
        const goal = shape(target, i, null);
        const now = topBars[i];
        // Quick rise, slower fall: the bars answer the kick and rest before the next one.
        const next = instant ? goal : now + (goal - now) * (goal > now ? 0.55 : 0.16);
        topBars[i] = next;
        if (Math.abs(goal - next) > 0.002) moving = true;
      }
      for (let i = 0; i < down; i += 1) {
        const goal = shape(target, null, i);
        const now = sideBars[i];
        const next = instant ? goal : now + (goal - now) * (goal > now ? 0.55 : 0.16);
        sideBars[i] = next;
        if (Math.abs(goal - next) > 0.002) moving = true;
      }
      return moving;
    };

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const tick = () => {
      frame = 0;
      const moving = settle(false);
      draw();
      if (moving) frame = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!frame && !motion.matches) frame = requestAnimationFrame(tick);
    };
    const take = (state: MusicAudioMeterState) => {
      const data = state.data;
      const mine = !!data && data.trackId === trackId && (data.connectorId ?? null) === connectorId;
      target = musicDockSpectrum(data?.spectrumDb, mine && data.active && state.status === "ready");
      wake();
    };
    const sync = () => {
      if (live && !document.hidden && !motion.matches) {
        if (!release) release = acquireMusicMeter(take);
        wake();
        return;
      }
      release?.();
      release = undefined;
      target = musicDockSpectrum(undefined, false);
      if (motion.matches) {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        settle(true);
        draw();
      } else wake();
    };

    settle(true);
    draw();
    sync();
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
      release?.();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [live, size, trackId, connectorId]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="studio-now-ring"
      data-on={enabled || undefined}
      style={{
        width: size + STUDIO_RING_REACH * 2,
        height: size + STUDIO_RING_REACH * 2,
        margin: -STUDIO_RING_REACH,
      }}
    />
  );
}
