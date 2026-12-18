import { useEffect, useSyncExternalStore } from "react";
import type { EngineStats } from "@/lib/torrent/engine-stats";

/**
 * The player's torrent engine numbers, shared with the Studio controls without threading them
 * through every player shell. Only the playing view writes it; null when nothing streams over P2P.
 */
let current: EngineStats | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Called by the player view: keeps the shared copy in step and clears it on unmount. */
export function usePublishStreamStats(stats: EngineStats | null) {
  useEffect(() => {
    current = stats;
    emit();
  }, [stats]);
  useEffect(
    () => () => {
      current = null;
      emit();
    },
    [],
  );
}

export function useStreamStats(): EngineStats | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}

export function fmtRate(bps: number): string {
  if (bps >= 1024 ** 2) return `${(bps / 1024 ** 2).toFixed(1)} MiB/s`;
  if (bps >= 1024) return `${Math.round(bps / 1024)} KiB/s`;
  return `${Math.max(0, Math.round(bps))} B/s`;
}

export function fmtSize(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GiB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KiB`;
  return `${Math.max(0, Math.round(bytes))} B`;
}

/** Share of the file on disk, 0–100, or null when the length is unknown. */
export function downloadedPct(stats: EngineStats): number | null {
  if (!stats.streamLen) return null;
  return Math.min(100, Math.round((stats.downloaded / stats.streamLen) * 100));
}
