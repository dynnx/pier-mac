import { useSyncExternalStore } from "react";

/**
 * Background work shown in the bell's Tasks tab: downloads, syncing, update downloads, automatic
 * download checks. Running tasks live in memory; finished ones are kept for a while (and across
 * restarts) so "Done 4 minutes ago" still shows after the work is over.
 */

export type TaskKind = "download" | "ebook" | "manga" | "auto-download" | "sync" | "update";
export type TaskStatus = "running" | "paused" | "done" | "failed";

export type NoticeTask = {
  id: string;
  kind: TaskKind;
  /** The title the work is about, for example the movie being downloaded. Empty when none. */
  name: string;
  status: TaskStatus;
  /** 0 to 1 when known. */
  progress?: number | null;
  image?: string | null;
  startedAt: number;
  finishedAt?: number;
};

const KEY = "harbor.tasks.v1";
const KEEP_FINISHED = 30;
const KEEP_MS = 3 * 24 * 60 * 60 * 1000;

const listeners = new Set<() => void>();
let tasks: NoticeTask[] = load();

function load(): NoticeTask[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const now = Date.now();
    return raw
      .filter(
        (one): one is NoticeTask =>
          !!one &&
          typeof one === "object" &&
          typeof (one as NoticeTask).id === "string" &&
          ((one as NoticeTask).status === "done" || (one as NoticeTask).status === "failed") &&
          now - ((one as NoticeTask).finishedAt ?? 0) < KEEP_MS,
      )
      .slice(0, KEEP_FINISHED);
  } catch {
    return [];
  }
}

function order(list: NoticeTask[]): NoticeTask[] {
  const live = (one: NoticeTask) => one.status === "running" || one.status === "paused";
  return [...list].sort((a, b) => {
    if (live(a) !== live(b)) return live(a) ? -1 : 1;
    return (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt);
  });
}

function commit(next: NoticeTask[], persist: boolean): void {
  const sorted = order(next);
  const finished = sorted.filter((one) => one.status === "done" || one.status === "failed");
  const extra = new Set(finished.slice(KEEP_FINISHED).map((one) => one.id));
  tasks = extra.size ? sorted.filter((one) => !extra.has(one.id)) : sorted;
  if (persist) {
    try {
      localStorage.setItem(KEY, JSON.stringify(finished.slice(0, KEEP_FINISHED)));
    } catch {
      /* Finished tasks just will not survive a restart. */
    }
  }
  for (const listener of listeners) listener();
}

/** Starts or updates a task. Progress-only changes skip writing to storage. */
export function upsertTask(
  task: Pick<NoticeTask, "id" | "kind"> & Partial<Omit<NoticeTask, "id" | "kind">>,
): void {
  const hit = tasks.find((one) => one.id === task.id);
  const status = task.status ?? hit?.status ?? "running";
  const finished = status === "done" || status === "failed";
  const next: NoticeTask = {
    name: "",
    startedAt: Date.now(),
    ...hit,
    ...task,
    status,
    finishedAt: finished ? (task.finishedAt ?? hit?.finishedAt ?? Date.now()) : undefined,
  };
  if (
    hit &&
    hit.status === next.status &&
    hit.name === next.name &&
    hit.progress === next.progress &&
    hit.image === next.image
  )
    return;
  if (hit && !finished && (hit.status === "done" || hit.status === "failed"))
    next.startedAt = Date.now();
  commit(
    hit ? tasks.map((one) => (one.id === task.id ? next : one)) : [next, ...tasks],
    finished || hit?.status !== next.status,
  );
}

export function finishTask(id: string, status: "done" | "failed" = "done"): void {
  const hit = tasks.find((one) => one.id === id);
  if (!hit || hit.status === status) return;
  commit(
    tasks.map((one) =>
      one.id === id ? { ...one, status, progress: null, finishedAt: Date.now() } : one,
    ),
    true,
  );
}

export function removeTask(id: string): void {
  if (!tasks.some((one) => one.id === id)) return;
  commit(
    tasks.filter((one) => one.id !== id),
    true,
  );
}

export function clearFinishedTasks(): void {
  if (!tasks.some((one) => one.status === "done" || one.status === "failed")) return;
  commit(
    tasks.filter((one) => one.status === "running" || one.status === "paused"),
    true,
  );
}

export function taskSnapshot(): NoticeTask[] {
  return tasks;
}

export function subscribeTasks(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTasks(): NoticeTask[] {
  return useSyncExternalStore(subscribeTasks, taskSnapshot, taskSnapshot);
}
