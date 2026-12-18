import type { Meta } from "@/lib/cinemeta";
import type { LibraryItem } from "@/lib/stremio";

const MAX_SEEDS = 4;

const watchedAt = (item: LibraryItem) =>
  Date.parse(item.state?.lastWatched ?? "") || Date.parse(item._mtime) || 0;

const started = (item: LibraryItem) =>
  (item.state?.timeOffset ?? 0) > 0 ||
  (item.state?.timesWatched ?? 0) > 0 ||
  (item.state?.flaggedWatched ?? 0) > 0 ||
  !!item.state?.lastWatched;

/**
 * The titles watched last, newest first. `cwItems` is what Continue Watching shows, `library` adds
 * what was finished; anything dismissed from Continue Watching must be left out of it already.
 */
export function watchedSeeds(cwItems: LibraryItem[], library: LibraryItem[]): Meta[] {
  const seen = new Set<string>();
  return [...cwItems, ...library.filter((item) => started(item) && (!item.removed || item.temp))]
    .filter((item) => !!item.name && (item.type === "movie" || item.type === "series"))
    .sort((a, b) => watchedAt(b) - watchedAt(a))
    .filter((item) => !seen.has(item._id) && seen.add(item._id))
    .slice(0, MAX_SEEDS)
    .map((item) => ({
      id: item._id,
      type: item.type as "movie" | "series",
      name: item.name,
      poster: item.poster,
    }));
}
