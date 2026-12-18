import { useMemo } from "react";
import {
  Bell,
  Blocks,
  Book,
  BookOpen,
  CalendarDays,
  Clapperboard,
  Compass,
  Ellipsis,
  Globe,
  Headphones,
  House,
  Layers,
  LayoutGrid,
  LibraryBig,
  Puzzle,
  Radio,
  Search,
  Settings,
  Smartphone,
  Smile,
  Trophy,
  Tv,
  UserRound,
  UsersRound,
  createLucideIcon,
  type LucideIcon,
} from "lucide-react";
import { goBigPictureTab, type BigPictureTabKind } from "@/lib/big-picture";
import type { LockableTab } from "@/lib/parental";
import { useHasBooks } from "./books/bp-books-state";
import { bpMenuOrder, bpMenuPlaces, type BpMenuGroupId, type BpNavKind } from "./bp-studio-places";
import { visibleTabs, type BpTabGate } from "./bp-top-bar";

// What stands in the Studio menu: the same pages in the same order as the Mac
// window, the Apple TV and the Google TV. The panel down the side has every page
// (bp-studio-places.ts); the bar across the top keeps the main ones.

export type { BpNavKind } from "./bp-studio-places";

export type BpNavEntry = { kind: BpNavKind; label: string; icon: LucideIcon };
export type BpNavGroup = { id: "search" | "main" | "manage"; entries: BpNavEntry[] };
export type BpStudioMenu = {
  search: BpNavEntry | null;
  pinned: BpNavEntry[];
  groups: { id: BpMenuGroupId; label: string; icon: LucideIcon; entries: BpNavEntry[] }[];
  /** Every entry top to bottom, for the page keys. */
  kinds: BpNavKind[];
};

const GROUPS: { id: BpNavGroup["id"]; kinds: BigPictureTabKind[] }[] = [
  { id: "search", kinds: ["search"] },
  {
    id: "main",
    kinds: [
      "home",
      "movies",
      "shows",
      "anime",
      "manga",
      "discover",
      "live",
      "sports",
      "library",
      "more",
    ],
  },
  { id: "manage", kinds: ["settings"] },
];

/** A cherry blossom for Anime, picked by the user over the desktop app's face. */
const CherryBlossom = createLucideIcon("cherry-blossom", [
  [
    "path",
    {
      d: "M10.24 9.57Q7.65 6.01 9.52 2.73L12.00 4.00L14.48 2.73Q16.35 6.01 13.76 9.57M13.76 9.57Q16.35 6.01 20.05 6.77L19.61 9.53L21.59 11.50Q19.04 14.29 14.85 12.93M14.85 12.93Q19.04 14.29 19.46 18.04L16.70 18.47L15.44 20.96Q12.00 19.40 12.00 15.00M12.00 15.00Q12.00 19.40 8.56 20.96L7.30 18.47L4.54 18.04Q4.96 14.29 9.15 12.93M9.15 12.93Q4.96 14.29 2.41 11.50L4.39 9.53L3.95 6.77Q7.65 6.01 10.24 9.57",
      key: "petals",
    },
  ],
  ["circle", { cx: "12", cy: "12", r: "1.2", key: "heart" }],
]);

const ICONS: Partial<Record<BpNavKind, LucideIcon>> = {
  home: House,
  anime: CherryBlossom,
  manga: BookOpen,
  search: Search,
  movies: Clapperboard,
  shows: Tv,
  sports: Trophy,
  live: Radio,
  "more-sites": Globe,
  "more-books": Book,
  more: LayoutGrid,
  library: LibraryBig,
  collections: Layers,
  "more-calendar": CalendarDays,
  discover: Compass,
  "more-addons": Blocks,
  settings: Settings,
  "more-notices": Bell,
  "more-kids": Smile,
  "more-extensions": Puzzle,
  "more-audiobooks": Headphones,
  "more-together": UsersRound,
  "more-phone": Smartphone,
  "more-account": UserRound,
};

// Hidden and locked the way the Mac window's page they mirror is. Each stays open
// under More. `adult` ones are not for a kids profile, the same as on the More page.
const ROOMS: {
  kind: BpNavKind;
  label: string;
  navId?: string;
  lock?: LockableTab;
  adult?: boolean;
}[] = [
  { kind: "more-kids", label: "Kids" },
  { kind: "more-sites", label: "Video sites", adult: true },
  { kind: "more-books", label: "Books", navId: "ebook", adult: true },
  { kind: "more-audiobooks", label: "Audiobooks", adult: true },
  { kind: "more-calendar", label: "Calendar", navId: "calendar", lock: "calendar" },
  { kind: "more-addons", label: "Add-ons", navId: "addons", lock: "addons" },
  { kind: "more-extensions", label: "Extensions", adult: true },
  { kind: "more-phone", label: "Phone remote" },
];

/** Opens a menu entry as its own room, so Back leads to the menu and then Home. */
export function openBpNav(kind: BpNavKind): void {
  goBigPictureTab(kind as BigPictureTabKind);
}

export function bpNavIcon(kind: BpNavKind): LucideIcon {
  return ICONS[kind] ?? LayoutGrid;
}

export function useBpNavGroups(gate: BpTabGate): BpNavGroup[] {
  return useMemo(() => {
    const labels = new Map<BpNavKind, string>();
    for (const tab of visibleTabs(gate)) labels.set(tab.kind, tab.label);
    return GROUPS.map((group) => ({
      id: group.id,
      entries: group.kinds
        .filter((kind) => labels.has(kind))
        .map((kind) => ({
          kind,
          label: kind === "shows" ? "TV" : (labels.get(kind) ?? ""),
          icon: bpNavIcon(kind),
        })),
    })).filter((group) => group.entries.length > 0);
  }, [gate]);
}

/** The floating panel down the side, with every page this profile can open. */
export function useBpStudioMenu(gate: BpTabGate): BpStudioMenu {
  const books = useHasBooks();
  return useMemo(() => {
    const labels = new Map<BpNavKind, string>();
    for (const tab of visibleTabs(gate)) labels.set(tab.kind, tab.label);
    for (const room of ROOMS) {
      if (room.kind === "more-books" && !books) continue;
      if (room.adult && gate.kid) continue;
      if (room.navId && gate.navHidden.includes(room.navId)) continue;
      if (gate.locked && room.lock && gate.hiddenTabs[room.lock]) continue;
      labels.set(room.kind, room.label);
    }
    if (labels.has("shows")) labels.set("shows", "TV");
    // The two pages that share their group's name.
    if (labels.has("library")) labels.set("library", "My Library");
    if (labels.has("more")) labels.set("more", "See all");
    const places = bpMenuPlaces([...labels.keys()]);
    const entries = (kinds: BpNavKind[]): BpNavEntry[] =>
      kinds.map((kind) => ({ kind, label: labels.get(kind) ?? "", icon: bpNavIcon(kind) }));
    const groups: BpStudioMenu["groups"] = [
      { id: "library", label: "Library", icon: LibraryBig, entries: entries(places.library) },
      { id: "more", label: "More", icon: Ellipsis, entries: entries(places.more) },
    ];
    return {
      search: entries(places.search)[0] ?? null,
      pinned: entries(places.pinned),
      groups: groups.filter((group) => group.entries.length > 0),
      kinds: bpMenuOrder(places),
    };
  }, [gate, books]);
}
