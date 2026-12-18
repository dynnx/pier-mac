import { useSyncExternalStore } from "react";

// Channels the user hid from the Studio guide and channel list. Kept on this device only.
const KEY = "harbor.iptv.hiddenChannels.v1";
const EMPTY: ReadonlySet<string> = new Set();

let cache: ReadonlySet<string> | null = null;
const listeners = new Set<() => void>();

function load(): ReadonlySet<string> {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === "string"))
      : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function persist(next: ReadonlySet<string>) {
  cache = next;
  try {
    if (next.size === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify([...next]));
  } catch {}
  for (const l of listeners) l();
}

export function setChannelHidden(id: string, hidden: boolean): void {
  const cur = load();
  if (cur.has(id) === hidden) return;
  const next = new Set(cur);
  if (hidden) next.add(id);
  else next.delete(id);
  persist(next);
}

export function clearHiddenChannels(): void {
  persist(EMPTY);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useHiddenChannels(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, load, load);
}
