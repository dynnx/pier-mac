import { useSyncExternalStore } from "react";
import { durableSetItem } from "@/lib/durable-store";

/**
 * Releases found by rules set to ask first. Only what was found is kept, never a resolved link:
 * approving resolves the episode again, so an expired or account-bound link is never stored.
 */
export type PendingApproval = {
  /** The rule's grab key (`<seriesId>:S<season>E<episode>`), unique per episode. */
  key: string;
  ruleId: string;
  title: string;
  poster: string | null;
  season: number;
  episode: number;
  episodeName: string | null;
  release: string;
  foundAt: number;
};

type ApprovalState = { pending: PendingApproval[]; dismissed: string[] };

const KEY = "harbor.auto-download.v1.approvals";
const MAX_DISMISSED = 2000;

let state: ApprovalState = load();
const busy = new Set<string>();
const listeners = new Set<() => void>();

function normalizeEntry(raw: unknown): PendingApproval | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Partial<PendingApproval>;
  if (typeof e.key !== "string" || typeof e.ruleId !== "string") return null;
  if (typeof e.season !== "number" || typeof e.episode !== "number") return null;
  return {
    key: e.key,
    ruleId: e.ruleId,
    title: typeof e.title === "string" ? e.title : "",
    poster: typeof e.poster === "string" ? e.poster : null,
    season: e.season,
    episode: e.episode,
    episodeName: typeof e.episodeName === "string" ? e.episodeName : null,
    release: typeof e.release === "string" ? e.release : "",
    foundAt: typeof e.foundAt === "number" ? e.foundAt : Date.now(),
  };
}

function load(): ApprovalState {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<ApprovalState>) : null;
    return {
      pending: Array.isArray(parsed?.pending)
        ? parsed.pending.flatMap((e) => normalizeEntry(e) ?? [])
        : [],
      dismissed: Array.isArray(parsed?.dismissed)
        ? parsed.dismissed.filter((k): k is string => typeof k === "string")
        : [],
    };
  } catch {
    return { pending: [], dismissed: [] };
  }
}

function persist(next: ApprovalState): void {
  durableSetItem(KEY, JSON.stringify(next));
  state = next;
  listeners.forEach((l) => l());
}

function notify(): void {
  state = { ...state };
  listeners.forEach((l) => l());
}

export function pendingApprovals(): PendingApproval[] {
  return state.pending;
}

export function isAwaitingApproval(key: string): boolean {
  return state.pending.some((p) => p.key === key);
}

export function isDismissedRelease(key: string): boolean {
  return state.dismissed.includes(key);
}

export function addApproval(entry: PendingApproval): void {
  if (isAwaitingApproval(entry.key) || isDismissedRelease(entry.key)) return;
  persist({ ...state, pending: [entry, ...state.pending] });
}

export function removeApproval(key: string): void {
  persist({ ...state, pending: state.pending.filter((p) => p.key !== key) });
}

/** Drops the release and keeps the rule from offering that episode again. */
export function dismissApproval(key: string): void {
  persist({
    pending: state.pending.filter((p) => p.key !== key),
    dismissed: [...state.dismissed.filter((k) => k !== key), key].slice(-MAX_DISMISSED),
  });
}

/** Removes the pending releases of a rule that no longer exists. */
export function dropApprovalsForRule(ruleId: string): void {
  if (!state.pending.some((p) => p.ruleId === ruleId)) return;
  persist({ ...state, pending: state.pending.filter((p) => p.ruleId !== ruleId) });
}

export function setApprovalBusy(key: string, on: boolean): void {
  if (on) busy.add(key);
  else busy.delete(key);
  notify();
}

export function isApprovalBusy(key: string): boolean {
  return busy.has(key);
}

export function subscribeApprovals(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useApprovals(): PendingApproval[] {
  return useSyncExternalStore(
    subscribeApprovals,
    () => state.pending,
    () => state.pending,
  );
}

export function useApprovalBusy(key: string): boolean {
  return useSyncExternalStore(
    subscribeApprovals,
    () => busy.has(key),
    () => busy.has(key),
  );
}
