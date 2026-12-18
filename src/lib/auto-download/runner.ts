import { useEffect, useSyncExternalStore } from "react";
import {
  autoDlList,
  isAutoDownloaded,
  recordGrab,
  updateAutoDownload,
  type AutoDlSeries,
} from "@/lib/auto-download";
import { fillerEpisodes } from "@/lib/anime-fillers";
import { meta as fetchMeta, narrowMediaType, type Meta } from "@/lib/cinemeta";
import { downloadsSnapshot, enqueueDownload } from "@/lib/download/downloads-store";
import { resolveMeta } from "@/lib/meta-resource";
import { kitsuToMal } from "@/lib/providers/anime-mapping";
import { tmdbImdbId } from "@/lib/providers/tmdb/tmdb-imdb-resolve";
import type { PlayEpisode } from "@/lib/view";
import {
  addApproval,
  isAwaitingApproval,
  isDismissedRelease,
  pendingApprovals,
  removeApproval,
  setApprovalBusy,
} from "./approvals";
import { gatherContext, readAuthKey, type AutoDlContext } from "./context";
import { eligibleEpisodes, grabKey, nextUnairedDate } from "./episodes";
import { isAutoDownloadOrigin, recordAutoDownloadOrigin } from "./origins";
import { heightFromText, profilesFor } from "./profiles";
import {
  addReplacement,
  isBeingReplaced,
  replacementList,
  watchReplacements,
} from "./replacements";
import {
  previewDownloadCandidates,
  resolveBestDownload,
  type DownloadPick,
  type RankedCandidate,
} from "./resolve";
import { autoDlSchedule, subscribeAutoDlSchedule } from "./schedule";

const FIRST_DELAY_MS = 30_000;
const RECHECK_DAYS = 14;
const MAX_UPGRADES_PER_RUN = 3;
const RUN_BUDGET_MS = 8 * 60 * 1000;
const ENQUEUE_TIMEOUT_MS = 60_000;
const BETWEEN_SERIES_MS = 500;
const MAX_CONCURRENT = 2;

let running = false;
let runGen = 0;
let nextRunAt: number | null = null;
const checkingIds = new Set<string>();
const claimedKeys = new Set<string>();
const stateListeners = new Set<() => void>();

function notifyState(): void {
  stateListeners.forEach((l) => l());
}

function subscribeState(fn: () => void): () => void {
  stateListeners.add(fn);
  return () => stateListeners.delete(fn);
}

export function useNextRunAt(): number | null {
  return useSyncExternalStore(
    subscribeState,
    () => nextRunAt,
    () => nextRunAt,
  );
}

export function useIsChecking(id: string): boolean {
  return useSyncExternalStore(
    subscribeState,
    () => checkingIds.has(id),
    () => checkingIds.has(id),
  );
}

export function useIsRunning(): boolean {
  return useSyncExternalStore(
    subscribeState,
    () => running,
    () => running,
  );
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function createLimiter(max: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  const next = () => {
    active--;
    queue.shift()?.();
  };
  return function run<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const start = () => {
        active++;
        fn().then(resolve, reject).finally(next);
      };
      if (active < max) start();
      else queue.push(start);
    });
  };
}

type SeriesResolution = { meta: Meta | null; imdbId: string | null };

async function seriesImdbId(series: AutoDlSeries, ctx: AutoDlContext): Promise<string | null> {
  if (series.id.startsWith("tt")) return series.id;
  if (series.imdbId) return series.imdbId;
  if (!ctx.settings.tmdbKey) return null;
  const resolved = await tmdbImdbId(ctx.settings.tmdbKey, series.id).catch(() => null);
  if (resolved) updateAutoDownload(series.id, { imdbId: resolved });
  return resolved;
}

async function seriesMeta(series: AutoDlSeries, ctx: AutoDlContext): Promise<SeriesResolution> {
  if (narrowMediaType(series.type) !== "series") return { meta: null, imdbId: null };
  const imdbId = await seriesImdbId(series, ctx);
  const lookupId = imdbId ?? series.id;
  const direct = await fetchMeta("series", lookupId).catch(() => null);
  if (direct) return { meta: direct, imdbId };
  const viaAddon = await resolveMeta(readAuthKey(), "series", lookupId).catch(() => null);
  return { meta: viaAddon, imdbId };
}

/** The series meta with the rule's release name added to the titles streams are matched by. */
function withReleaseName(m: Meta, series: AutoDlSeries): Meta {
  const name = series.releaseName?.trim();
  if (!name || name.toLowerCase() === m.name.trim().toLowerCase()) return m;
  return { ...m, alternateTitles: [...(m.alternateTitles ?? []), name] };
}

/** Drops filler episodes for anime rules that skip them; other titles are left as they are. */
async function withoutFiller(series: AutoDlSeries, eps: PlayEpisode[]): Promise<PlayEpisode[]> {
  if (!series.skipFiller || eps.length === 0) return eps;
  const kitsuId = /^kitsu:(\d+)/.exec(series.id)?.[1];
  if (!kitsuId) return eps;
  const malId = await kitsuToMal(Number(kitsuId)).catch(() => null);
  const fillers = malId ? await fillerEpisodes(malId).catch(() => new Set<number>()) : null;
  if (!fillers || fillers.size === 0) return eps;
  return eps.filter((ep) => !fillers.has(ep.episode));
}

function pickFor(
  series: AutoDlSeries,
  m: Meta,
  ep: PlayEpisode,
  imdbId: string | null,
  ctx: AutoDlContext,
  signal: AbortSignal,
): Promise<DownloadPick | null> {
  return resolveBestDownload(m, ep, {
    allowP2p: series.allowP2p,
    maxHeight: series.maxHeight,
    imdbId,
    debrids: ctx.debrids,
    addons: ctx.addons,
    signal,
    profiles: profilesFor("automatic", series.profileId),
  });
}

async function enqueueFor(series: AutoDlSeries, m: Meta, ep: PlayEpisode, hit: DownloadPick) {
  const id = await withTimeout(
    enqueueDownload({
      meta: m,
      episode: ep,
      streamLabel: hit.label,
      url: hit.url,
      headers: hit.headers ?? null,
      directory: series.saveTo,
    }),
    ENQUEUE_TIMEOUT_MS,
  );
  recordAutoDownloadOrigin(id);
  return id;
}

/** An episode this rule already replaced (or is replacing) is never upgraded again. */
function alreadyReplaced(ruleId: string, season: number, episode: number): boolean {
  return replacementList().some(
    (r) =>
      r.ruleId === ruleId && r.season === season && r.episode === episode && r.status !== "failed",
  );
}

/** Looks for better releases of this rule's recent finished downloads and starts them. */
async function upgradeExisting(
  series: AutoDlSeries,
  m: Meta,
  imdbId: string | null,
  ctx: AutoDlContext,
  signal: AbortSignal,
  gen: number,
): Promise<void> {
  const since = Date.now() - RECHECK_DAYS * 24 * 60 * 60 * 1000;
  const done = downloadsSnapshot().filter(
    (d) =>
      d.kind !== "ebook" &&
      d.status === "done" &&
      (d.metaId === series.id || d.metaId === m.id) &&
      d.season != null &&
      d.episode != null &&
      d.startedAt >= since &&
      !isBeingReplaced(d.id) &&
      isAutoDownloadOrigin(d.id) &&
      !alreadyReplaced(series.id, d.season, d.episode),
  );
  const ceiling = Math.min(series.maxHeight ?? Infinity, 2160);
  const candidates = done
    .filter((d) => {
      // An unknown quality is never treated as worse than the target.
      const height = heightFromText(d.streamLabel ?? "");
      return height != null && height < ceiling;
    })
    .slice(0, MAX_UPGRADES_PER_RUN);
  for (const old of candidates) {
    if (signal.aborted || gen !== runGen) return;
    const ep: PlayEpisode = { season: old.season!, episode: old.episode! };
    const hit = await pickFor(series, m, ep, imdbId, ctx, signal).catch(() => null);
    if (!hit || signal.aborted || gen !== runGen) continue;
    const oldHeight = heightFromText(old.streamLabel ?? "");
    if (oldHeight == null || (hit.height ?? 0) <= oldHeight) continue;
    try {
      const newId = await enqueueFor(series, m, ep, hit);
      if (newId === old.id) continue;
      addReplacement({
        ruleId: series.id,
        title: old.title,
        poster: old.poster,
        season: ep.season,
        episode: ep.episode,
        oldDownloadId: old.id,
        oldLabel: old.streamLabel,
        oldPath: old.path,
        newDownloadId: newId,
        newLabel: hit.label,
      });
    } catch {
      /* the next run tries again */
    }
  }
}

async function processSeries(
  series: AutoDlSeries,
  ctx: AutoDlContext,
  grabbed: Set<string>,
  limit: ReturnType<typeof createLimiter>,
  signal: AbortSignal,
  gen: number,
): Promise<void> {
  const { meta: loaded, imdbId } = await seriesMeta(series, ctx);
  if (gen !== runGen) return;
  const m = loaded ? withReleaseName(loaded, series) : null;
  updateAutoDownload(series.id, {
    lastCheckedAt: Date.now(),
    nextAirDate: m ? nextUnairedDate(m) : series.nextAirDate,
    lastError: m ? null : "couldn't load episodes",
  });
  if (!m || signal.aborted) return;

  if (series.stop.kind === "count" && series.stop.from == null) {
    updateAutoDownload(series.id, { stop: { ...series.stop, from: series.grabbedCount } });
  }
  for (const k of series.grabbedKeys) grabbed.add(k);

  const fresh = autoDlList().find((s) => s.id === series.id) ?? series;
  const eps = (await withoutFiller(fresh, eligibleEpisodes(fresh, m, grabbed))).filter((ep) => {
    const key = grabKey(series.id, ep.season, ep.episode);
    return !isDismissedRelease(key) && !isAwaitingApproval(key);
  });
  if (fresh.replaceBetter) await upgradeExisting(fresh, m, imdbId, ctx, signal, gen);
  if (eps.length === 0 || signal.aborted || gen !== runGen) return;

  let attempted = 0;
  let found = 0;
  await Promise.all(
    eps.map((ep) =>
      limit(async () => {
        if (signal.aborted || gen !== runGen) return;
        const current = autoDlList().find((s) => s.id === series.id);
        if (!current) return;
        if (
          current.stop.kind === "count" &&
          current.grabbedCount - (current.stop.from ?? current.grabbedCount) >= current.stop.value
        ) {
          return;
        }
        const key = grabKey(series.id, ep.season, ep.episode);
        if (grabbed.has(key) || claimedKeys.has(key)) return;
        attempted += 1;
        const hit = await pickFor(current, m, ep, imdbId, ctx, signal);
        if (hit) found += 1;
        if (!hit || signal.aborted || gen !== runGen) return;
        if (grabbed.has(key) || claimedKeys.has(key)) return;
        grabbed.add(key);
        if (current.askFirst) {
          addApproval({
            key,
            ruleId: series.id,
            title: m.name || series.title,
            poster: m.poster ?? series.poster ?? null,
            season: ep.season,
            episode: ep.episode,
            episodeName: ep.name ?? null,
            release: hit.release || hit.label,
            foundAt: Date.now(),
          });
          return;
        }
        claimedKeys.add(key);
        try {
          await enqueueFor(current, m, ep, hit);
          recordGrab(series.id, key, `S${ep.season}E${ep.episode}`);
        } catch {
          grabbed.delete(key);
        } finally {
          claimedKeys.delete(key);
        }
      }),
    ),
  );
  if (signal.aborted || gen !== runGen) return;
  if (attempted > 0 && found === 0) {
    updateAutoDownload(series.id, { lastError: "no sources found" });
  }
}

async function runSeriesList(
  list: AutoDlSeries[],
  signal: AbortSignal,
  gen: number,
): Promise<void> {
  const ctx = await gatherContext();
  if (signal.aborted || gen !== runGen) return;
  const grabbed = new Set<string>();
  const limit = createLimiter(MAX_CONCURRENT);
  for (const series of list) {
    if (signal.aborted || gen !== runGen) break;
    if (!isAutoDownloaded(series.id)) continue;
    if (gen === runGen) {
      checkingIds.add(series.id);
      notifyState();
    }
    try {
      await processSeries(series, ctx, grabbed, limit, signal, gen);
    } finally {
      if (gen === runGen) {
        checkingIds.delete(series.id);
        notifyState();
      }
    }
    await delay(BETWEEN_SERIES_MS);
  }
}

export async function runAutoDownloadCheck(manual = false): Promise<boolean> {
  if (running) return false;
  const list = autoDlList();
  if (list.length === 0) return false;
  running = true;
  const gen = ++runGen;
  const controller = new AbortController();
  let budget: ReturnType<typeof setTimeout> | undefined;
  try {
    notifyState();
    const deadline = new Promise<void>((resolve) => {
      budget = setTimeout(() => {
        controller.abort();
        resolve();
      }, RUN_BUDGET_MS);
    });
    await Promise.race([runSeriesList(list, controller.signal, gen), deadline]);
  } catch {
    void manual;
  } finally {
    if (budget) clearTimeout(budget);
    running = false;
    if (checkingIds.size > 0) checkingIds.clear();
    notifyState();
  }
  return true;
}

/**
 * Resolves an approved release again with its rule's settings and starts the download.
 * Throws with a short reason when no source is found.
 */
export async function approveRelease(key: string): Promise<void> {
  const entry = pendingApprovals().find((p) => p.key === key);
  if (!entry) return;
  const series = autoDlList().find((s) => s.id === entry.ruleId);
  if (!series) {
    removeApproval(key);
    throw new Error("rule removed");
  }
  setApprovalBusy(key, true);
  claimedKeys.add(key);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), RUN_BUDGET_MS);
  try {
    const ctx = await gatherContext();
    const { meta: found, imdbId } = await seriesMeta(series, ctx);
    if (!found) throw new Error("couldn't load episodes");
    const m = withReleaseName(found, series);
    const video = m.videos?.find(
      (v) => v.season === entry.season && (v.episode ?? v.number) === entry.episode,
    );
    const ep: PlayEpisode = {
      season: entry.season,
      episode: entry.episode,
      videoId: video?.id,
      name: video?.name ?? video?.title ?? entry.episodeName ?? undefined,
    };
    const hit = await pickFor(series, m, ep, imdbId, ctx, controller.signal);
    if (!hit) throw new Error("no sources found");
    await enqueueFor(series, m, ep, hit);
    recordGrab(series.id, key, `S${ep.season}E${ep.episode}`);
    removeApproval(key);
  } finally {
    window.clearTimeout(timer);
    claimedKeys.delete(key);
    setApprovalBusy(key, false);
  }
}

export type RulePreview = {
  episodes: { season: number; episode: number; name: string | null; picks: RankedCandidate[] }[];
  /** True when the title loaded but no episode is due under these settings. */
  nothingDue: boolean;
};

const PREVIEW_EPISODES = 3;

/** What a rule with these settings would download now, without downloading anything. */
export async function previewRule(
  draft: AutoDlSeries,
  signal: AbortSignal,
): Promise<RulePreview | null> {
  const ctx = await gatherContext();
  if (signal.aborted) return null;
  const { meta: found, imdbId } = await seriesMeta(draft, ctx);
  if (!found || signal.aborted) return null;
  const m = withReleaseName(found, draft);
  const grabbed = new Set(draft.grabbedKeys);
  const eps = (await withoutFiller(draft, eligibleEpisodes(draft, m, grabbed))).slice(
    -PREVIEW_EPISODES,
  );
  const episodes: RulePreview["episodes"] = [];
  for (const ep of eps) {
    if (signal.aborted) return null;
    const picks = await previewDownloadCandidates(m, ep, {
      allowP2p: draft.allowP2p,
      maxHeight: draft.maxHeight,
      imdbId,
      debrids: ctx.debrids,
      addons: ctx.addons,
      signal,
      profiles: profilesFor("automatic", draft.profileId),
    }).catch(() => []);
    episodes.push({ season: ep.season, episode: ep.episode, name: ep.name ?? null, picks });
  }
  return { episodes, nothingDue: eps.length === 0 };
}

export function useAutoDownloadRunner(): void {
  useEffect(() => {
    let disposed = false;
    let timer: number | undefined;
    const stopWatching = watchReplacements();
    const arm = (delayMs: number) => {
      window.clearTimeout(timer);
      const { enabled } = autoDlSchedule();
      nextRunAt = enabled ? Date.now() + delayMs : null;
      notifyState();
      if (enabled) timer = window.setTimeout(kick, delayMs);
    };
    const intervalMs = () => autoDlSchedule().intervalMinutes * 60_000;
    function kick() {
      if (disposed) return;
      arm(intervalMs());
      void runAutoDownloadCheck();
    }
    arm(FIRST_DELAY_MS);
    // A changed interval or switch re-arms the next check from now.
    const unsubscribe = subscribeAutoDlSchedule(() => {
      if (!disposed)
        arm(
          Math.min(intervalMs(), Math.max(FIRST_DELAY_MS, (nextRunAt ?? Date.now()) - Date.now())),
        );
    });
    return () => {
      disposed = true;
      nextRunAt = null;
      notifyState();
      window.clearTimeout(timer);
      unsubscribe();
      stopWatching();
    };
  }, []);
}
