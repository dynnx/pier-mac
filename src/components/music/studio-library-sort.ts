import type { MusicCollectionEntry } from "@/lib/music/library-collections";
import type { MusicTrack } from "@/lib/music/types";

/** The Studio library's sort chips. "added" and "az" match the classic sorts. */
export type StudioLibrarySort = "added" | "played" | "most" | "favorites" | "random" | "az";
export const STUDIO_LIBRARY_SORTS: readonly StudioLibrarySort[] = [
  "added",
  "played",
  "most",
  "favorites",
  "random",
  "az",
];

const idKey = (track: Pick<MusicTrack, "id" | "connectorId">) =>
  `${track.connectorId ?? ""}:${track.id}`;
const nameKey = (track: Pick<MusicTrack, "title" | "artist">) =>
  `${track.title.trim().toLocaleLowerCase()}|${track.artist.trim().toLocaleLowerCase()}`;
const lower = (value: string | undefined) => (value ?? "").trim().toLocaleLowerCase();

function belongs(entry: MusicCollectionEntry, track: MusicTrack, liked: Set<string>): boolean {
  if (entry.kind === "liked") return liked.has(idKey(track)) || liked.has(nameKey(track));
  if (entry.kind === "recent") return true;
  if (entry.kind === "playlist")
    return Boolean(
      entry.playlist?.tracks.some(
        (item) => idKey(item) === idKey(track) || nameKey(item) === nameKey(track),
      ),
    );
  if (entry.kind === "album")
    return Boolean(track.album) && lower(track.album) === lower(entry.name);
  return lower(track.artist).includes(lower(entry.name));
}

/** Mulberry32: a small seeded generator so a Random order holds until Random is picked again. */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Orders collections that `arrangeCollections` already filtered and sorted by date added.
 * Recently and Most played read the player's history (the only play record Harbor keeps), so a
 * collection with no plays keeps its date order after the played ones. Favorites keeps only
 * collections that hold at least one saved song.
 */
export function studioArrange(
  arranged: readonly MusicCollectionEntry[],
  sort: StudioLibrarySort,
  recents: readonly MusicTrack[],
  likedTracks: readonly MusicTrack[],
  seed: number,
): MusicCollectionEntry[] {
  if (sort === "added") return [...arranged];
  if (sort === "az")
    return [...arranged].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  if (sort === "random") {
    const random = seeded(seed);
    const out = [...arranged];
    for (let index = out.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(random() * (index + 1));
      [out[index], out[swap]] = [out[swap], out[index]];
    }
    return out;
  }
  const liked = new Set<string>();
  for (const track of likedTracks) {
    liked.add(idKey(track));
    liked.add(nameKey(track));
  }
  if (sort === "favorites")
    return arranged.filter(
      (entry) =>
        entry.kind === "liked" ||
        (entry.kind === "playlist"
          ? Boolean(
              entry.playlist?.tracks.some(
                (track) => liked.has(idKey(track)) || liked.has(nameKey(track)),
              ),
            )
          : entry.kind !== "recent" && likedTracks.some((track) => belongs(entry, track, liked))),
    );
  const score = new Map<string, { last: number; plays: number }>();
  for (const entry of arranged) {
    let last = Number.POSITIVE_INFINITY;
    let plays = 0;
    recents.forEach((track, index) => {
      if (!belongs(entry, track, liked)) return;
      plays += 1;
      if (index < last) last = index;
    });
    score.set(entry.key, { last, plays });
  }
  const order = new Map(arranged.map((entry, index) => [entry.key, index]));
  return [...arranged].sort((a, b) => {
    const left = score.get(a.key)!;
    const right = score.get(b.key)!;
    if (sort === "most" && left.plays !== right.plays) return right.plays - left.plays;
    if (left.last !== right.last) return left.last - right.last;
    return (order.get(a.key) ?? 0) - (order.get(b.key) ?? 0);
  });
}
