import type { ReactNode } from "react";
import {
  ArrowDownToLine,
  Blocks,
  Book,
  BookOpen,
  CalendarDays,
  Captions,
  Clapperboard,
  Compass,
  Gamepad2,
  Globe,
  House,
  Layers,
  LayoutGrid,
  LibraryBig,
  ListVideo,
  Music,
  Puzzle,
  Radio,
  Settings,
  Smile,
  Trophy,
  Tv,
  createLucideIcon,
  type LucideIcon,
} from "lucide-react";
import type { NavItemId } from "@/chrome/nav-items";

/** A cherry blossom for Anime, the same one both TVs use. Picked by the user. */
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

/** Thin line icons for the rail, one per Harbor menu entry. */
const ICONS: Record<NavItemId, LucideIcon> = {
  home: House,
  discover: Compass,
  catalogs: LayoutGrid,
  plugins: Puzzle,
  movies: Clapperboard,
  shows: Tv,
  music: Music,
  games: Gamepad2,
  kids: Smile,
  anime: CherryBlossom,
  manga: BookOpen,
  ebook: Book,
  subling: Captions,
  "video-sites": Globe,
  live: Radio,
  sports: Trophy,
  vod: ListVideo,
  calendar: CalendarDays,
  library: LibraryBig,
  collections: Layers,
  downloads: ArrowDownToLine,
  addons: Blocks,
  settings: Settings,
};

export const RAIL_ICON_SIZE = 18;
/** One line weight for every icon in the menu; the page on screen gets a slightly stronger one. */
export const RAIL_ICON_WEIGHT = 1.8;

export function railIcon(id: NavItemId, active: boolean, size = RAIL_ICON_SIZE): ReactNode {
  const Icon = ICONS[id];
  if (!Icon) return null;
  return <Icon size={size} strokeWidth={active ? 2.2 : RAIL_ICON_WEIGHT} aria-hidden />;
}
