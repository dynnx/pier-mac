import { durableSetItem } from "@/lib/durable-store";

/**
 * Ids of the downloads the auto-download runner started itself, so "replace with a better
 * release" never touches a download the user started by hand.
 */
const KEY = "harbor.auto-download.v1.origins";
const MAX_IDS = 1000;

let ids: string[] | null = null;

function load(): string[] {
  if (ids) return ids;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    ids = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    ids = [];
  }
  return ids;
}

export function recordAutoDownloadOrigin(downloadId: string): void {
  const current = load();
  if (current.includes(downloadId)) return;
  ids = [...current, downloadId].slice(-MAX_IDS);
  durableSetItem(KEY, JSON.stringify(ids));
}

export function isAutoDownloadOrigin(downloadId: string): boolean {
  return load().includes(downloadId);
}
