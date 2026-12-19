/**
 * What sits on Studio's bar at the top and what opens under More. Pure, so tests can check that
 * every page this profile can open has a place in one of the two.
 */

/** Rooms with a place on the bar, in the order the owner asked for (2026-12-18). */
export const BAR_ROOMS: readonly string[] = [
  "home",
  "movies",
  "shows",
  "anime",
  "manga",
  "sports",
  "live",
  "library",
];

/** The order under More. A page nobody placed goes to its end. */
const MORE_PAGES: readonly string[] = [
  "discover",
  "ebook",
  "collections",
  "calendar",
  "downloads",
  "catalogs",
  "video-sites",
  "vod",
  "music",
  "games",
  "subling",
  "kids",
  "addons",
  "plugins",
  "settings",
];

type Entry = { item: { id: string }; section: string };

/**
 * Entries in the order of `places`. The owner can only move pages inside one section of the menu,
 * so a section they changed keeps its places here and fills them in the owner's order.
 */
function inPlaces<T extends Entry>(
  places: readonly string[],
  entries: T[],
  builtIn: readonly string[],
): T[] {
  const at = (list: readonly string[], entry: T) => {
    const index = list.indexOf(entry.item.id);
    return index < 0 ? list.length : index;
  };
  const sorted = [...entries].sort((a, b) => at(places, a) - at(places, b));
  const waiting = new Map<string, T[]>();
  for (const section of new Set(entries.map((entry) => entry.section))) {
    const own = entries.filter((entry) => entry.section === section);
    const moved = own.some((entry, i) => i > 0 && at(builtIn, own[i - 1]) > at(builtIn, entry));
    if (moved) waiting.set(section, own);
  }
  return sorted.map((place) => waiting.get(place.section)?.shift() ?? place);
}

/** Splits the pages this profile can see, which come in the owner's order, section by section. */
export function splitTopBar<T extends Entry>(entries: T[], builtIn: readonly string[]) {
  const onBar = (entry: T) => BAR_ROOMS.includes(entry.item.id);
  return {
    rooms: inPlaces(BAR_ROOMS, entries.filter(onBar), builtIn),
    more: inPlaces(
      MORE_PAGES,
      entries.filter((entry) => !onBar(entry)),
      builtIn,
    ),
  };
}

/** How many of these widths fit, from the first one on. The rest moves under More. */
export function fitCount(widths: readonly number[], room: number): number {
  let used = 0;
  for (let i = 0; i < widths.length; i++) {
    used += widths[i];
    if (used > room) return i;
  }
  return widths.length;
}
