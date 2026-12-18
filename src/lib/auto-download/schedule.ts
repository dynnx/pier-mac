import { useSyncExternalStore } from "react";
import { durableSetItem } from "@/lib/durable-store";

/** How often rules look for new releases, and whether they look at all. */
export type AutoDlSchedule = {
  enabled: boolean;
  intervalMinutes: number;
};

// A sub-key of the durable auto-download prefix, so it is kept in user-data.json and backups.
const KEY = "harbor.auto-download.v1.schedule";

export const DEFAULT_INTERVAL_MINUTES = 6 * 60;
export const INTERVAL_CHOICES = [15, 30, 60, 3 * 60, 6 * 60, 12 * 60, 24 * 60] as const;

const DEFAULT_SCHEDULE: AutoDlSchedule = {
  enabled: true,
  intervalMinutes: DEFAULT_INTERVAL_MINUTES,
};

let schedule: AutoDlSchedule = load();
const listeners = new Set<() => void>();

function normalize(raw: unknown): AutoDlSchedule {
  if (!raw || typeof raw !== "object") return DEFAULT_SCHEDULE;
  const value = raw as Partial<AutoDlSchedule>;
  const interval =
    typeof value.intervalMinutes === "number" &&
    (INTERVAL_CHOICES as readonly number[]).includes(value.intervalMinutes)
      ? value.intervalMinutes
      : DEFAULT_INTERVAL_MINUTES;
  return { enabled: value.enabled !== false, intervalMinutes: interval };
}

function load(): AutoDlSchedule {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalize(JSON.parse(raw)) : DEFAULT_SCHEDULE;
  } catch {
    return DEFAULT_SCHEDULE;
  }
}

export function autoDlSchedule(): AutoDlSchedule {
  return schedule;
}

export function setAutoDlSchedule(patch: Partial<AutoDlSchedule>): void {
  const next = normalize({ ...schedule, ...patch });
  durableSetItem(KEY, JSON.stringify(next));
  schedule = next;
  listeners.forEach((l) => l());
}

export function subscribeAutoDlSchedule(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useAutoDlSchedule(): AutoDlSchedule {
  return useSyncExternalStore(
    subscribeAutoDlSchedule,
    () => schedule,
    () => schedule,
  );
}
