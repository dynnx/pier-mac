export type NavigationCustomization = {
  order: string[];
  hidden: string[];
  renamed: Record<string, string>;
};

export type NavigationItem = {
  id: string;
  view: string;
  label: string;
  hideKey?: "anime" | "liveTv" | "manga" | "sports";
  parentalKey?: string;
  pinGated?: boolean;
};

export type NavigationPolicy = {
  kid: boolean;
  showPlaylistsTab: boolean;
  hideContent: Partial<Record<"anime" | "liveTv" | "manga" | "sports", boolean>>;
  locked: boolean;
  hiddenTabs: Record<string, boolean>;
};

/**
 * The menu's sections, top to bottom. "main" is what people open most and has no heading;
 * "manage" (Addons, Settings) sits last under a thin line. Order inside a section is the user's.
 * The sections keep the order the owner asked for: Sports, Live TV, Games, Subling, Calendar,
 * Catalogs (tests/sidebar-order.test.ts), with Discover moved down next to Catalogs.
 */
export type NavSection = "main" | "watch" | "more" | "library" | "explore" | "manage";
export const NAV_SECTIONS: readonly NavSection[] = [
  "main",
  "watch",
  "more",
  "library",
  "explore",
  "manage",
];
const SECTION_OF: Record<string, NavSection> = {
  home: "main",
  anime: "main",
  manga: "main",
  kids: "main",
  movies: "watch",
  shows: "watch",
  sports: "watch",
  live: "watch",
  vod: "watch",
  "video-sites": "watch",
  games: "more",
  subling: "more",
  ebook: "more",
  music: "more",
  library: "library",
  collections: "library",
  calendar: "library",
  downloads: "library",
  catalogs: "explore",
  discover: "explore",
  plugins: "explore",
  addons: "manage",
  settings: "manage",
};
/** Translation keys of the section headings. Sections without one get a line instead. */
export const NAV_SECTION_LABELS: Partial<Record<NavSection, string>> = {
  watch: "chrome.sectionWatch",
  explore: "chrome.sectionExplore",
  library: "chrome.sectionLibrary",
  more: "common.more",
};
export function navSection(id: string): NavSection {
  return SECTION_OF[id] ?? "more";
}

/** The first block of menus that only split in two (the other themes): main and watch. */
export const PRIMARY_NAV_IDS: ReadonlySet<string> = new Set(
  Object.keys(SECTION_OF).filter((id) => SECTION_OF[id] === "main" || SECTION_OF[id] === "watch"),
);

export function customizeNavigation<T extends NavigationItem>(
  items: T[],
  config: NavigationCustomization,
): T[] {
  const shown = items
    .filter((item) => !config.hidden.includes(item.id))
    .map((item) => (config.renamed[item.id] ? { ...item, label: config.renamed[item.id] } : item));
  if (!config.order.length) return shown;
  const byId = new Map(shown.map((item) => [item.id, item]));
  const ordered = config.order.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  const inOrder = new Set(config.order);
  return ordered.concat(shown.filter((item) => !inOrder.has(item.id)));
}

export function visibleNavigation<T extends NavigationItem>(
  items: T[],
  policy: NavigationPolicy,
): T[] {
  return items.filter((item) => {
    if (policy.kid) return item.view === "kids";
    if (item.view === "kids") return false;
    if (item.view === "vod" && !policy.showPlaylistsTab) return false;
    if (item.hideKey && policy.hideContent[item.hideKey]) return false;
    if (policy.locked && item.parentalKey && policy.hiddenTabs[item.parentalKey]) return false;
    return true;
  });
}

export function resolveSidebarNavigation<T extends NavigationItem>(
  items: T[],
  config: NavigationCustomization,
  policy: NavigationPolicy,
) {
  const visible = visibleNavigation(customizeNavigation(items, config), policy);
  return NAV_SECTIONS.flatMap((section) =>
    visible
      .filter((item) => navSection(item.id) === section)
      .map((item) => ({
        item,
        section,
        primary: PRIMARY_NAV_IDS.has(item.id),
        gated: !!item.pinGated && policy.locked,
      })),
  );
}

/** Custom chrome chooses shortcuts; access and explicit visibility still come from navigation policy. */
export function resolveContextNavigation<T extends NavigationItem>(
  items: T[],
  config: NavigationCustomization,
  policy: NavigationPolicy,
  chrome?: { items: readonly string[]; labels?: Record<string, string | undefined> },
) {
  const available = resolveSidebarNavigation(items, config, policy);
  if (!chrome) return available;
  const byId = new Map(available.map((entry) => [entry.item.id, entry]));
  const order = [...new Set([...chrome.items, ...available.map((entry) => entry.item.id)])];
  return order.flatMap((id) => {
    const entry = byId.get(id);
    if (!entry) return [];
    const label = chrome.labels?.[id]?.trim();
    return [{ ...entry, item: label ? { ...entry.item, label } : entry.item }];
  });
}
