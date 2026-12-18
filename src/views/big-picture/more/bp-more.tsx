import type { ReactNode } from "react";
import {
  Blocks,
  BookOpen,
  Headphones,
  LogOut,
  Puzzle,
  Smartphone,
  Smile,
  TvMinimalPlay,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { NavGlyph } from "@/components/icons/nav-glyph";
import { exitBigPicture, pushBigPicture, type BigPictureRoute } from "@/lib/big-picture";
import { useActiveKid } from "@/lib/profiles";
import { SFX } from "@/lib/sfx";
import { useHasBooks } from "../books/bp-books-state";
import { useBpT } from "../bp-i18n";
import { bpTvShell } from "../bp-logic";
import { bpNavIcon, type BpNavKind } from "../bp-studio-nav";
import { bpTabKinds, useBpTabGate } from "../bp-top-bar";
import { BpsPageHeader, bpsFocus, useBpStudio } from "../studio";

const GLYPH = "h-[clamp(34px,5vh,58px)] w-[clamp(34px,5vh,58px)]";

type Room = { route: BigPictureRoute; name: string; about: string; icon: ReactNode };

const ROOMS: Room[] = [
  {
    route: { kind: "more-kids" },
    name: "Kids",
    about: "Family picks by age, and worlds to explore",
    icon: <Smile className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-calendar" },
    name: "Calendar",
    about: "When the next episodes of your shows come out",
    icon: <NavGlyph name="calendar" className={GLYPH} />,
  },
  {
    route: { kind: "more-together" },
    name: "Watch together",
    about: "Start a room and keep in step with friends",
    icon: <UsersRound className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-addons" },
    name: "Add-ons",
    about: "Add, remove and reorder where streams come from",
    icon: <NavGlyph name="addons" className={GLYPH} />,
  },
  {
    route: { kind: "more-extensions" },
    name: "Extensions",
    about: "Find more streams, manga and books with extensions you add",
    icon: <Blocks className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-sites" },
    name: "Video sites",
    about: "Browse and watch other sites with Grayjay plugins",
    icon: <TvMinimalPlay className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-audiobooks" },
    name: "Audiobooks",
    about: "Books and podcasts from your Audiobookshelf server",
    icon: <Headphones className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-books" },
    name: "Books",
    about: "Read from your own server or the book lists you added",
    icon: <BookOpen className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-phone" },
    name: "Phone remote",
    about: "Control this TV and type from your phone",
    icon: <Smartphone className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-account" },
    name: "Account",
    about: "Sign in with GitHub to keep all your devices alike",
    icon: <UserRound className={GLYPH} strokeWidth={1.8} />,
  },
];

/** An account is the grown-up's, and nothing rates what the others carry. */
const NOT_FOR_KIDS = new Set([
  "more-account",
  "more-extensions",
  "more-sites",
  "more-audiobooks",
  "more-books",
]);

const STUDIO_ICONS: Partial<Record<BigPictureRoute["kind"], LucideIcon>> = {
  "more-kids": Smile,
  "more-together": UsersRound,
  "more-extensions": Puzzle,
  "more-audiobooks": Headphones,
  "more-phone": Smartphone,
  "more-account": UserRound,
};

type StudioRoom = { key: string; name: string; icon: LucideIcon; open: () => void };

/** Every page without a row of its own in the menu, and the way out. */
function BpMoreStudio({ rooms, collections }: { rooms: Room[]; collections: boolean }) {
  const t = useBpT();
  const tiles: StudioRoom[] = [
    ...(collections ? [{ route: { kind: "collections" } as BigPictureRoute, name: "Collections" }] : []),
    ...rooms,
    { route: { kind: "settings" } as BigPictureRoute, name: "Settings" },
  ].map(({ route, name }) => ({
    key: route.kind,
    name,
    // The same icon as in the menu for the rooms that are in both.
    icon: STUDIO_ICONS[route.kind] ?? bpNavIcon(route.kind as BpNavKind),
    open: () => pushBigPicture(route),
  }));
  if (!bpTvShell()) {
    tiles.push({ key: "leave", name: "Leave Big Picture", icon: LogOut, open: exitBigPicture });
  }
  return (
    <div
      data-bp-scroll-y
      className="h-full overflow-y-auto px-[var(--bp-gutter)] pb-[var(--bp-hint-h)] pt-[var(--bp-page-top)]"
    >
      <BpsPageHeader title={t("More")} />
      <div
        data-bp-grid
        className="mt-[clamp(18px,3vh,36px)] grid grid-cols-4 gap-[clamp(12px,1.2vw,24px)]"
      >
        {tiles.map(({ key, name, icon: Icon, open }, i) => (
          <button
            key={key}
            {...bpsFocus({ onSelect: open, autofocus: i === 0, restoreKey: key })}
            data-bp-tile="wide"
            className="flex h-[clamp(84px,15vh,180px)] flex-col justify-between bg-elevated p-[clamp(14px,2.2vh,28px)] text-start text-ink"
          >
            <Icon
              aria-hidden
              strokeWidth={1.8}
              className="h-[clamp(22px,3.5vh,40px)] w-[clamp(22px,3.5vh,40px)]"
            />
            <span className="max-w-full truncate text-[clamp(16px,2.5vh,28px)] font-semibold leading-[1.3]">
              {t(name)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function BpMore() {
  const t = useBpT();
  const studio = useBpStudio();
  const kid = useActiveKid() !== null;
  const books = useHasBooks();
  const gate = useBpTabGate();
  const rooms = ROOMS.filter(
    (room) =>
      (!kid || !NOT_FOR_KIDS.has(room.route.kind)) && (books || room.route.kind !== "more-books"),
  );
  if (studio) return <BpMoreStudio rooms={rooms} collections={bpTabKinds(gate).includes("collections")} />;
  return (
    <div className="flex h-full flex-col justify-center px-[var(--bp-gutter)] pb-[var(--bp-hint-h)] pt-[var(--bp-page-top)]">
      <div
        data-bp-grid
        className={`grid gap-[clamp(14px,1.6vw,30px)] ${rooms.length > 9 ? "grid-cols-4" : "grid-cols-3"}`}
      >
        {rooms.map((room, i) => (
          <button
            key={room.route.kind}
            type="button"
            data-bp-focusable
            data-bp-tile="wide"
            data-bp-autofocus={i === 0 ? "true" : undefined}
            data-bp-restore-key={room.route.kind}
            onClick={() => {
              SFX.click();
              pushBigPicture(room.route);
            }}
            className="group flex min-h-[clamp(120px,21vh,250px)] flex-col justify-between rounded-[var(--bp-r-md)] bg-[var(--bp-panel)] p-[clamp(16px,2.2vh,32px)] text-start text-ink"
          >
            {room.icon}
            <span className="flex flex-col gap-[4px]">
              <span className="text-[clamp(19px,2.9vh,34px)] font-semibold">{t(room.name)}</span>
              <span className="text-[clamp(13px,1.75vh,20px)] leading-[1.35] text-ink-subtle group-data-[bp-focus=true]:text-ink">
                {t(room.about)}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
