import { useSyncExternalStore } from "react";
import { durableSetItem } from "@/lib/durable-store";
import { downloadById, removeDownload, subscribeDownloads } from "@/lib/download/downloads-store";
import { randomId } from "./profiles";

/** A finished download a rule is replacing with a better release. */
export type Replacement = {
  id: string;
  ruleId: string;
  title: string;
  poster: string | null;
  season: number;
  episode: number;
  oldDownloadId: string;
  oldLabel: string | null;
  oldPath: string;
  newDownloadId: string;
  newLabel: string;
  at: number;
  status: "downloading" | "replaced" | "failed";
  oldDeleted: boolean;
};

type ReplacementState = { deleteReplaced: boolean; items: Replacement[] };

const KEY = "harbor.auto-download.v1.replacements";
const MAX_ITEMS = 200;

let state: ReplacementState = load();
const listeners = new Set<() => void>();

function normalizeEntry(raw: unknown): Replacement | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Partial<Replacement>;
  if (typeof e.id !== "string" || typeof e.oldDownloadId !== "string") return null;
  if (typeof e.newDownloadId !== "string") return null;
  const status =
    e.status === "replaced" || e.status === "failed" || e.status === "downloading"
      ? e.status
      : "failed";
  return {
    id: e.id,
    ruleId: typeof e.ruleId === "string" ? e.ruleId : "",
    title: typeof e.title === "string" ? e.title : "",
    poster: typeof e.poster === "string" ? e.poster : null,
    season: typeof e.season === "number" ? e.season : 0,
    episode: typeof e.episode === "number" ? e.episode : 0,
    oldDownloadId: e.oldDownloadId,
    oldLabel: typeof e.oldLabel === "string" ? e.oldLabel : null,
    oldPath: typeof e.oldPath === "string" ? e.oldPath : "",
    newDownloadId: e.newDownloadId,
    newLabel: typeof e.newLabel === "string" ? e.newLabel : "",
    at: typeof e.at === "number" ? e.at : Date.now(),
    status,
    oldDeleted: e.oldDeleted === true,
  };
}

function load(): ReplacementState {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<ReplacementState>) : null;
    return {
      deleteReplaced: parsed?.deleteReplaced === true,
      items: Array.isArray(parsed?.items)
        ? parsed.items.flatMap((e) => normalizeEntry(e) ?? [])
        : [],
    };
  } catch {
    return { deleteReplaced: false, items: [] };
  }
}

function persist(next: ReplacementState): void {
  durableSetItem(KEY, JSON.stringify(next));
  state = next;
  listeners.forEach((l) => l());
}

function patchItem(id: string, patch: Partial<Replacement>): void {
  persist({ ...state, items: state.items.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
}

export function replacementList(): Replacement[] {
  return state.items;
}

export function isBeingReplaced(oldDownloadId: string): boolean {
  return state.items.some((r) => r.oldDownloadId === oldDownloadId && r.status === "downloading");
}

export function addReplacement(entry: Omit<Replacement, "id" | "at" | "status" | "oldDeleted">) {
  const item: Replacement = {
    ...entry,
    id: randomId(),
    at: Date.now(),
    status: "downloading",
    oldDeleted: false,
  };
  persist({ ...state, items: [item, ...state.items].slice(0, MAX_ITEMS) });
}

export function setDeleteReplaced(on: boolean): void {
  persist({ ...state, deleteReplaced: on });
  if (on) settleReplacements();
}

export function clearReplacement(id: string): void {
  persist({ ...state, items: state.items.filter((r) => r.id !== id) });
}

/** Deletes the old file of a finished replacement. Throws when the store refuses. */
export async function deleteReplacedFile(id: string): Promise<void> {
  const entry = state.items.find((r) => r.id === id);
  if (!entry || entry.status !== "replaced" || entry.oldDeleted) return;
  if (downloadById(entry.oldDownloadId)) await removeDownload(entry.oldDownloadId);
  patchItem(id, { oldDeleted: true });
}

const deleting = new Set<string>();

/** Moves replacements on as their new downloads finish or fail. */
export function settleReplacements(): void {
  for (const entry of state.items) {
    if (entry.status === "downloading") {
      const next = downloadById(entry.newDownloadId);
      if (!next || next.status === "error" || next.status === "canceled") {
        patchItem(entry.id, { status: "failed" });
      } else if (next.status === "done") {
        patchItem(entry.id, { status: "replaced" });
      }
    }
  }
  if (!state.deleteReplaced) return;
  for (const entry of state.items) {
    if (entry.status !== "replaced" || entry.oldDeleted || deleting.has(entry.id)) continue;
    deleting.add(entry.id);
    void deleteReplacedFile(entry.id)
      .catch(() => {})
      .finally(() => deleting.delete(entry.id));
  }
}

let watching: (() => void) | null = null;

export function watchReplacements(): () => void {
  if (!watching) {
    const unsubscribe = subscribeDownloads(settleReplacements);
    settleReplacements();
    watching = () => {
      unsubscribe();
      watching = null;
    };
  }
  return watching;
}

export function subscribeReplacements(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useReplacements(): ReplacementState {
  return useSyncExternalStore(
    subscribeReplacements,
    () => state,
    () => state,
  );
}
