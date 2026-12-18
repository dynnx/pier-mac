import { useEffect, useRef } from "react";
import {
  downloadsSnapshot,
  subscribeDownloads,
  type DownloadItem,
} from "@/lib/download/downloads-store";
import { listActiveMangaDownloadGroups, subscribeMangaDownloads } from "@/lib/manga-downloads";
import { getSyncStatus, subscribeSyncStatus } from "@/lib/profile-sync/status";
import type { SyncPhase } from "@/lib/profile-sync/types";
import { useIsRunning } from "@/lib/auto-download/runner";
import { useUpdate } from "@/lib/updater/use-update";
import { t } from "@/lib/i18n";
import { recordNotice } from "./notice-store";
import { finishTask, removeTask, upsertTask } from "./task-store";

/**
 * Feeds the notice and task stores from Harbor's own background work. Mount once, beside the bell.
 * Only changes seen while mounted count: items that were already finished at start raise nothing.
 */
export function useNoticeCollectors(): void {
  useEffect(() => watchDownloads(), []);
  useEffect(() => watchManga(), []);
  useEffect(() => watchSync(), []);
  useAutoDownloadTask();
  useUpdateTask();
}

const LIVE: ReadonlySet<DownloadItem["status"]> = new Set(["downloading", "paused"]);

function watchDownloads(): () => void {
  const seen = new Map<string, DownloadItem["status"]>();
  let first = true;
  const sync = () => {
    const items = downloadsSnapshot();
    const present = new Set<string>();
    for (const item of items) {
      present.add(item.id);
      const before = seen.get(item.id);
      seen.set(item.id, item.status);
      const id = `download:${item.id}`;
      const kind = item.kind === "ebook" ? "ebook" : "download";
      const name = item.subtitle ? `${item.title} · ${item.subtitle}` : item.title;
      if (LIVE.has(item.status)) {
        upsertTask({
          id,
          kind,
          name,
          image: item.poster,
          status: item.status === "paused" ? "paused" : "running",
          progress: item.totalBytes ? Math.round(item.ratio * 100) / 100 : null,
        });
        continue;
      }
      if (first || before === undefined || !LIVE.has(before)) continue;
      if (item.status === "done") {
        upsertTask({ id, kind, name, image: item.poster, status: "done", progress: null });
        recordNotice({
          kind: "download",
          title: t("Download finished"),
          body: name,
          image: item.poster ?? undefined,
          action: "downloads",
        });
      } else if (item.status === "error" || item.status === "interrupted") {
        upsertTask({ id, kind, name, image: item.poster, status: "failed", progress: null });
        recordNotice({
          kind: "download-failed",
          title: t("Download failed"),
          body: name,
          image: item.poster ?? undefined,
          action: "downloads",
        });
      } else {
        removeTask(id);
      }
    }
    for (const [key, status] of seen) {
      if (present.has(key)) continue;
      seen.delete(key);
      if (LIVE.has(status)) removeTask(`download:${key}`);
    }
    first = false;
  };
  sync();
  return subscribeDownloads(sync);
}

function watchManga(): () => void {
  const live = new Map<string, boolean>();
  const sync = () => {
    const groups = listActiveMangaDownloadGroups();
    const present = new Set<string>();
    for (const group of groups) {
      let done = 0;
      let total = 0;
      let running = false;
      let failed = false;
      for (const chapter of group.chapters) {
        const rec = chapter.rec;
        if (!rec) continue;
        done += rec.done;
        total += rec.total;
        if (rec.status === "downloading") running = true;
        if (rec.status === "error") failed = true;
      }
      const id = `manga:${group.key}`;
      if (running) {
        present.add(group.key);
        live.set(group.key, true);
        upsertTask({
          id,
          kind: "manga",
          name: group.title,
          image: group.cover ?? null,
          status: "running",
          progress: total ? Math.round((done / total) * 100) / 100 : null,
        });
      } else if (live.has(group.key) && failed) {
        live.delete(group.key);
        finishTask(id, "failed");
      }
    }
    for (const key of live.keys()) {
      if (present.has(key)) continue;
      live.delete(key);
      finishTask(`manga:${key}`, "done");
    }
  };
  sync();
  return subscribeMangaDownloads(() => sync());
}

const SYNCING: ReadonlySet<SyncPhase> = new Set(["first-pull", "pulling", "pushing"]);

function watchSync(): () => void {
  let busy = false;
  const sync = () => {
    const phase = getSyncStatus().phase;
    if (SYNCING.has(phase)) {
      if (!busy)
        upsertTask({ id: "sync", kind: "sync", name: "", status: "running", progress: null });
      busy = true;
      return;
    }
    if (!busy) return;
    busy = false;
    finishTask("sync", phase === "first-pull-failed" ? "failed" : "done");
  };
  sync();
  return subscribeSyncStatus(sync);
}

function useAutoDownloadTask(): void {
  const running = useIsRunning();
  const was = useRef(false);
  useEffect(() => {
    if (running) upsertTask({ id: "auto-download", kind: "auto-download", status: "running" });
    else if (was.current) finishTask("auto-download", "done");
    was.current = running;
  }, [running]);
}

function useUpdateTask(): void {
  const update = useUpdate();
  const last = useRef(update.status);
  useEffect(() => {
    const before = last.current;
    last.current = update.status;
    const version = update.version ?? "";
    if (update.status === "downloading") {
      upsertTask({
        id: "update",
        kind: "update",
        name: version,
        status: "running",
        progress: update.totalBytes ? Math.round(update.progress * 100) / 100 : null,
      });
      return;
    }
    if (before === update.status) return;
    if (update.status === "downloaded" && before === "downloading") {
      finishTask("update", "done");
      recordNotice({
        kind: "update",
        title: t("Harbor {version} is ready to install", { version }),
        action: "update",
      });
    } else if (update.status === "error" && before === "downloading") {
      finishTask("update", "failed");
    } else if (
      update.status === "available" &&
      version &&
      update.dismissed !== version &&
      firstTimeFor(version)
    ) {
      recordNotice({
        kind: "update",
        title: t("Harbor {version} is available", { version }),
        body: update.notes
          ?.split("\n")
          .find((line) => line.trim())
          ?.slice(0, 200),
        action: "update",
      });
    }
  }, [
    update.status,
    update.progress,
    update.totalBytes,
    update.version,
    update.dismissed,
    update.notes,
  ]);
}

const TOLD_UPDATE_KEY = "harbor.notices.update-told.v1";

/** True only the first time a version is announced, so repeated checks raise one notice. */
function firstTimeFor(version: string): boolean {
  try {
    if (localStorage.getItem(TOLD_UPDATE_KEY) === version) return false;
    localStorage.setItem(TOLD_UPDATE_KEY, version);
  } catch {
    /* Without storage the 60 second fold in the notice store still limits repeats. */
  }
  return true;
}
