import { useSyncExternalStore } from "react";
import type { Meta } from "@/lib/cinemeta";
import { durableSetItem } from "@/lib/durable-store";

export type AutoDlStop =
  | { kind: "off" }
  | { kind: "seasonEnd" }
  | { kind: "count"; value: number; from?: number };

export type AutoDlSeries = {
  id: string;
  title: string;
  poster?: string;
  type: string;
  addedAt: number;
  allowP2p: boolean;
  maxHeight: number | null;
  stop: AutoDlStop;
  lastCheckedAt: number | null;
  lastGrabbed: string | null;
  grabbedCount: number;
  grabbedKeys: string[];
  nextAirDate: number | null;
  imdbId: string | null;
  lastError: string | null;
} & AutoDlRuleOptions;

/** Rule settings from the Downloads rule editor; older saved entries read as the defaults. */
export type AutoDlRuleOptions = {
  profileId: string | null;
  /** Another name releases use for the title, matched alongside the title itself. */
  releaseName: string | null;
  /** "new" grabs episodes that air after the rule was made, "all" every aired episode. */
  episodes: "new" | "all";
  /** A folder that overrides the download location for this rule. */
  saveTo: string | null;
  askFirst: boolean;
  skipFiller: boolean;
  replaceBetter: boolean;
};

export const DEFAULT_RULE_OPTIONS: AutoDlRuleOptions = {
  profileId: null,
  releaseName: null,
  episodes: "new",
  saveTo: null,
  askFirst: false,
  skipFiller: false,
  replaceBetter: false,
};

function optionalText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const KEY = "harbor.auto-download.v1";

let items: AutoDlSeries[] = load();
const listeners = new Set<() => void>();

function normalize(e: Partial<AutoDlSeries> & { id: string }): AutoDlSeries {
  const stop: AutoDlStop =
    e.stop && typeof e.stop === "object" && typeof (e.stop as AutoDlStop).kind === "string"
      ? (e.stop as AutoDlStop)
      : { kind: "off" };
  return {
    id: e.id,
    title: typeof e.title === "string" ? e.title : "",
    poster: typeof e.poster === "string" ? e.poster : undefined,
    type: typeof e.type === "string" ? e.type : "series",
    addedAt: typeof e.addedAt === "number" ? e.addedAt : Date.now(),
    allowP2p: e.allowP2p === true,
    maxHeight: typeof e.maxHeight === "number" ? e.maxHeight : null,
    stop,
    lastCheckedAt: typeof e.lastCheckedAt === "number" ? e.lastCheckedAt : null,
    lastGrabbed: typeof e.lastGrabbed === "string" ? e.lastGrabbed : null,
    grabbedCount: typeof e.grabbedCount === "number" ? e.grabbedCount : 0,
    grabbedKeys: Array.isArray(e.grabbedKeys)
      ? e.grabbedKeys.filter((k) => typeof k === "string")
      : [],
    nextAirDate: typeof e.nextAirDate === "number" ? e.nextAirDate : null,
    imdbId: typeof e.imdbId === "string" ? e.imdbId : null,
    lastError: typeof e.lastError === "string" ? e.lastError : null,
    profileId: optionalText(e.profileId),
    releaseName: optionalText(e.releaseName),
    episodes: e.episodes === "all" ? "all" : "new",
    saveTo: optionalText(e.saveTo),
    askFirst: e.askFirst === true,
    skipFiller: e.skipFiller === true,
    replaceBetter: e.replaceBetter === true,
  };
}

function load(): AutoDlSeries[] {
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return arr.filter((e) => e && typeof e.id === "string").map(normalize);
  } catch {
    return [];
  }
}

function persist(next: AutoDlSeries[]): void {
  // The enabled state is a persisted rule, not an optimistic transfer status.
  durableSetItem(KEY, JSON.stringify(next));
  items = next;
  listeners.forEach((l) => l());
}

export function autoDlList(): AutoDlSeries[] {
  return items;
}

export function isAutoDownloaded(id: string): boolean {
  return items.some((i) => i.id === id);
}

export function addAutoDownload(
  meta: Meta,
  options: Partial<AutoDlRuleOptions & Pick<AutoDlSeries, "allowP2p" | "maxHeight" | "stop">> = {},
): AutoDlSeries {
  const existing = items.find((i) => i.id === meta.id);
  if (existing) return existing;
  const entry: AutoDlSeries = normalize({
    id: meta.id,
    title: meta.name,
    poster: meta.poster,
    type: meta.type,
    addedAt: Date.now(),
    allowP2p: false,
    maxHeight: null,
    stop: { kind: "off" },
    lastCheckedAt: null,
    lastGrabbed: null,
    grabbedCount: 0,
    grabbedKeys: [],
    nextAirDate: null,
    imdbId: meta.id.startsWith("tt") ? meta.id : null,
    lastError: null,
    ...DEFAULT_RULE_OPTIONS,
    ...options,
  });
  persist([entry, ...items]);
  return entry;
}

export function recordGrab(id: string, key: string, grabbedLabel: string): void {
  const next = items.map((i) => {
    if (i.id !== id || i.grabbedKeys.includes(key)) return i;
    return {
      ...i,
      grabbedKeys: [...i.grabbedKeys, key],
      grabbedCount: i.grabbedCount + 1,
      lastGrabbed: grabbedLabel,
    };
  });
  persist(next);
}

export function removeAutoDownload(id: string): void {
  persist(items.filter((i) => i.id !== id));
}

export function updateAutoDownload(id: string, patch: Partial<AutoDlSeries>): void {
  persist(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
}

export function toggleAutoDownload(meta: Meta): boolean {
  if (isAutoDownloaded(meta.id)) {
    removeAutoDownload(meta.id);
    return false;
  }
  addAutoDownload(meta);
  return true;
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useAutoDownload(): AutoDlSeries[] {
  return useSyncExternalStore(
    subscribe,
    () => items,
    () => items,
  );
}

export function useIsAutoDownloaded(id: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => isAutoDownloaded(id),
    () => isAutoDownloaded(id),
  );
}
