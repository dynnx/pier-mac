/**
 * The Studio rail shows the main pages (PINNED) and Search, then Library and More. This file says which page sits where. The other menus keep the sections of navigation-policy.ts.
 */
export type RailGroupId = "library" | "more";

const GROUP_PAGES: Record<RailGroupId, readonly string[]> = {
  library: ["library", "ebook", "collections", "calendar", "downloads"],
  more: [
    "catalogs",
    "video-sites",
    "vod",
    "music",
    "games",
    "subling",
    "addons",
    "plugins",
  ],
};
export const RAIL_GROUP_IDS = Object.keys(GROUP_PAGES) as RailGroupId[];

/** Pages with a button of their own, in the order the owner asked for (2026-12-18). */
const PINNED: readonly string[] = [
  "home",
  "kids",
  "movies",
  "shows",
  "anime",
  "manga",
  "discover",
  "live",
  "sports",
];

type Entry = { item: { id: string }; section: string };

/** "account" is the menu under the profile picture. A page nobody placed lands in More. */
export function railPlace(id: string): RailGroupId | "pinned" | "account" {
  if (PINNED.includes(id)) return "pinned";
  if (id === "settings") return "account";
  return RAIL_GROUP_IDS.find((group) => GROUP_PAGES[group].includes(id)) ?? "more";
}

/**
 * A group's pages in this file's order. The owner can only reorder pages inside one section of the
 * full menu, so each section keeps its places in the group and fills them in the owner's order.
 */
function inGroupOrder<T extends Entry>(group: RailGroupId, entries: T[]): T[] {
  const rank = (entry: T) => {
    const at = GROUP_PAGES[group].indexOf(entry.item.id);
    return at < 0 ? GROUP_PAGES[group].length : at;
  };
  const waiting = new Map<string, T[]>();
  for (const entry of entries)
    waiting.set(entry.section, [...(waiting.get(entry.section) ?? []), entry]);
  return [...entries]
    .sort((a, b) => rank(a) - rank(b))
    .map((place) => waiting.get(place.section)!.shift()!);
}

/** Splits the pages this profile can see. A group can come back empty. */
export function groupRailEntries<T extends Entry>(entries: T[]) {
  const at = (place: ReturnType<typeof railPlace>) =>
    entries.filter((entry) => railPlace(entry.item.id) === place);
  return {
    pinned: at("pinned").sort((a, b) => PINNED.indexOf(a.item.id) - PINNED.indexOf(b.item.id)),
    groups: RAIL_GROUP_IDS.map((id) => ({ id, entries: inGroupOrder(id, at(id)) })),
    account: at("account"),
  };
}
