import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Bell, ChevronRight, LogOut, Settings, User, UserRound, UsersRound, type LucideIcon } from "lucide-react";
import { HarborMark } from "@/components/icons/harbor-mark";
import { exitBigPicture } from "@/lib/big-picture";
import { useHarborLogo } from "@/lib/harbor-logo";
import { profileInitials, useActiveKid, useProfiles } from "@/lib/profiles";
import { getUnreadCount, subscribeUnread } from "@/lib/social/unread-bridge";
import { pushBpBack } from "./bp-back";
import { setBpFocus } from "./bp-focus-core";
import { useBpT } from "./bp-i18n";
import { bpTvShell } from "./bp-logic";
import { BpStatus } from "./bp-status";
import { openBpNav, type BpNavEntry, type BpStudioMenu } from "./bp-studio-nav";
import { BP_ACCOUNT_ROOMS, type BpMenuGroupId, type BpNavKind } from "./bp-studio-places";
import { useClock } from "./bp-top-bar";
import { openBpWho } from "./bp-who-is-watching-layer";

// The floating Studio menu, the same panel as in the Mac window and on both
// televisions. It is always in the page and always laid out, only slid away and
// see-through, so the ring can step onto it and opening moves one layer. Open
// follows real focus, set straight on the panel so a key press never re-renders
// the rows. Sizes and states are in bp-menu-side.ts.

function Row({
  kind,
  icon: Icon,
  face,
  label,
  name,
  count,
  on,
  look,
  unfolded,
  onSelect,
}: {
  kind: string;
  icon?: LucideIcon;
  /** In place of the icon. */
  face?: ReactNode;
  label: string;
  /** Read out instead of the label. */
  name?: string;
  count?: number;
  on?: boolean;
  look?: "search" | "page";
  /** Only for a group: whether its pages are showing. */
  unfolded?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      data-bp-focusable
      data-bp-nav-item
      data-bp-nav-look={look}
      data-bp-tab={kind}
      data-bp-tab-on={on ? "true" : undefined}
      onClick={onSelect}
      aria-label={name}
      aria-current={on && unfolded === undefined ? "page" : undefined}
      aria-expanded={unfolded}
    >
      {face ??
        (Icon && (
          <span data-bp-nav-icon>
            <Icon strokeWidth={on ? 2.2 : 1.8} aria-hidden />
          </span>
        ))}
      <span data-bp-nav-name>{label}</span>
      {unfolded !== undefined && <ChevronRight data-bp-nav-fold strokeWidth={2} aria-hidden />}
      {count ? <span data-bp-nav-count>{count > 99 ? "99+" : count}</span> : null}
    </button>
  );
}

function ProfileFace() {
  const { activeProfile } = useProfiles();
  const [broken, setBroken] = useState<string | null>(null);
  const avatar = activeProfile?.avatar ?? null;
  const name = activeProfile?.name ?? "";
  if (avatar && broken !== avatar) {
    return (
      <span data-bp-nav-face>
        <img src={avatar} alt="" draggable={false} onError={() => setBroken(avatar)} />
      </span>
    );
  }
  return (
    <span
      data-bp-nav-face
      className="bg-raised text-ink"
      style={activeProfile?.color ? { background: activeProfile.color, color: "#fff" } : undefined}
    >
      {name ? profileInitials(name) : <User strokeWidth={1.9} className="h-[58%] w-[58%]" />}
    </span>
  );
}

function useUnread(): number {
  const [count, setCount] = useState(getUnreadCount);
  useEffect(() => subscribeUnread(setCount), []);
  return count;
}

/** Scrolls the list just far enough to show a row, with the next one peeking in. */
function showRow(list: HTMLElement, row: Element): void {
  const a = list.getBoundingClientRect();
  const b = row.getBoundingClientRect();
  const more = b.height * 0.8;
  if (b.top - more < a.top) list.scrollTop += b.top - more - a.top;
  else if (b.bottom + more > a.bottom) list.scrollTop += b.bottom + more - a.bottom;
}

/** Fades the end of the list that has more rows behind it. */
function markCut(list: HTMLElement | null): void {
  if (!list) return;
  const top = list.scrollTop > 2;
  const bottom = list.scrollTop + list.clientHeight < list.scrollHeight - 2;
  const cut = top && bottom ? "both" : top ? "top" : bottom ? "bottom" : "";
  if ((list.getAttribute("data-bp-rail-cut") ?? "") === cut) return;
  if (cut) list.setAttribute("data-bp-rail-cut", cut);
  else list.removeAttribute("data-bp-rail-cut");
}

export function BpStudioRail({
  menu,
  active,
  onOpen,
  onClose,
}: {
  menu: BpStudioMenu;
  active: BpNavKind;
  onOpen: () => void;
  onClose: () => void;
}) {
  const t = useBpT();
  const clock = useClock();
  const { mark } = useHarborLogo();
  const { activeProfile } = useProfiles();
  const kid = useActiveKid() !== null;
  const unread = useUnread();
  const ref = useRef<HTMLElement | null>(null);
  const cornerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLElement | null>(null);
  const [account, setAccount] = useState(false);
  const profileName = activeProfile?.name || t("Profile");

  // The menu opens on the page's own row, so the group it is in has to be unfolded
  // before the ring looks for it.
  const home = menu.groups.find((g) => g.entries.some((e) => e.kind === active))?.id ?? null;
  const [unfolded, setUnfolded] = useState<BpMenuGroupId | null>(home);
  useEffect(() => setUnfolded(home), [home]);
  useLayoutEffect(() => {
    const list = listRef.current;
    const pages = list?.querySelector("[data-bp-nav-pages]");
    const group = pages?.previousElementSibling;
    if (list && pages?.lastElementChild && group) {
      showRow(list, pages.lastElementChild);
      showRow(list, group);
    }
    markCut(list);
  }, [unfolded, account]);

  const setOpen = useCallback((open: boolean) => {
    ref.current?.toggleAttribute("data-bp-rail-open", open);
    cornerRef.current?.toggleAttribute("data-bp-rail-open", open);
  }, []);

  // The ring starts on the first of the person's rows, and Back from there goes to
  // the picture it came from.
  useLayoutEffect(() => {
    if (!account) return;
    const first = listRef.current?.querySelector<HTMLElement>("[data-bp-focusable]");
    if (first) setBpFocus(first);
    return pushBpBack(() => {
      setAccount(false);
      if (!ref.current?.contains(document.activeElement)) return false;
      const face = ref.current?.querySelector<HTMLElement>("[data-bp-tab='profile']");
      if (face) setBpFocus(face);
      return true;
    });
  }, [account]);

  const row = (entry: BpNavEntry, look?: "search" | "page") => (
    <Row
      key={entry.kind}
      kind={entry.kind}
      icon={look === "page" ? undefined : entry.icon}
      look={look}
      label={t(entry.label)}
      on={entry.kind === active}
      onSelect={() => openBpNav(entry.kind)}
    />
  );

  const brand = (
    <>
      {mark ? <img src={mark} alt="" draggable={false} /> : <HarborMark />}
      <span data-bp-nav-name>Harbor</span>
    </>
  );

  return (
    <>
      <button
        type="button"
        ref={cornerRef}
        tabIndex={-1}
        data-bp-menu-open
        data-bp-nav-brand
        aria-label={t("Menu")}
        onClick={onOpen}
      >
        {brand}
      </button>
      <div
        data-bp-page-status
        className="pointer-events-none absolute end-[var(--bp-gutter)] top-[calc(var(--bp-safe-y,0px)+2.4vh)] z-30 flex items-center gap-[clamp(9px,0.9vw,17px)] whitespace-nowrap"
      >
        <BpStatus />
        <span data-bp-clock data-bp-nav-clock>
          {clock}
        </span>
      </div>
      <header
        ref={ref}
        data-bp-top-bar
        data-bp-studio-rail
        onFocus={(e) => {
          setOpen(true);
          const list = listRef.current;
          if (list?.contains(e.target)) showRow(list, e.target);
        }}
        onBlur={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setOpen(false);
          // Not while a press swaps the rows: the old row leaves before the new one has the ring.
          if (!e.relatedTarget) return;
          setAccount(false);
          setUnfolded(home);
        }}
      >
        <div data-bp-nav-brand>{brand}</div>
        {menu.search && !account && row(menu.search, "search")}
        <nav
          ref={listRef}
          data-bp-scroll-y
          onScroll={() => markCut(listRef.current)}
          aria-label={account ? profileName : t("Menu")}>
          {account ? (
            <>
              <div data-bp-nav-head>{profileName}</div>
              <Row
                kind="settings"
                icon={Settings}
                label={t("Settings")}
                on={active === "settings"}
                onSelect={() => openBpNav("settings")}
              />
              <Row kind="who" icon={UsersRound} label={t("Switch profile")} onSelect={openBpWho} />
              <Row
                kind="more-account"
                icon={UserRound}
                label={t("Account")}
                on={active === "more-account"}
                onSelect={() => openBpNav("more-account")}
              />
              <Row
                kind="more-together"
                icon={UsersRound}
                label={t("Watch together")}
                on={active === "more-together"}
                onSelect={() => openBpNav("more-together")}
              />
              {/* On a television there is nothing behind Big Picture to go back to. */}
              {!bpTvShell() && (
                <Row
                  kind="leave"
                  icon={LogOut}
                  label={t("Leave Big Picture")}
                  onSelect={exitBigPicture}
                />
              )}
            </>
          ) : (
            <>
              {menu.pinned.map((entry) => row(entry))}
              {menu.groups.map(({ id, label, icon, entries }) => {
                const open = unfolded === id;
                return (
                  <Fragment key={id}>
                    <Row
                      kind={`group-${id}`}
                      icon={icon}
                      label={t(label)}
                      on={!open && home === id}
                      unfolded={open}
                      onSelect={() => setUnfolded(open ? null : id)}
                    />
                    {open && (
                      <div data-bp-nav-pages role="group" aria-label={t(label)}>
                        {entries.map((entry) => row(entry, "page"))}
                      </div>
                    )}
                  </Fragment>
                );
              })}
            </>
          )}
        </nav>
        <div data-bp-rail-foot>
          {!kid && (
            <Row
              kind="more-notices"
              icon={Bell}
              label={t("Notifications")}
              count={unread}
              on={active === "more-notices"}
              onSelect={() => openBpNav("more-notices")}
            />
          )}
          <Row
            kind="profile"
            face={<ProfileFace />}
            label={profileName}
            on={!account && BP_ACCOUNT_ROOMS.includes(active)}
            onSelect={kid ? openBpWho : () => setAccount((open) => !open)}
          />
        </div>
      </header>
      <div
        aria-hidden
        data-bp-rail-shade
        // Before the click takes the ring off the menu.
        onMouseDown={(e) => {
          e.preventDefault();
          onClose();
        }}
      />
    </>
  );
}
