import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { ChevronDown, Maximize2, Minimize2, Minus, Star, X } from "lucide-react";
import {
  IconButton,
  MenuItem,
  MenuSeparator,
  Popover,
  STUDIO_DURATION,
  STUDIO_EASE,
  Tooltip,
  buttonClass,
  prefersReducedMotion,
} from "@/components/studio";
import { useHybridTitleBar } from "@/chrome/use-hybrid-title-bar";
import { useT } from "@/lib/i18n";
import { useIsFavorite, useMediaFavorites } from "@/lib/media-favorites";
import type { Meta } from "@/lib/cinemeta";
import { useView, type Frame } from "@/lib/view";
import {
  clearTitleTabs,
  closeTitleTab,
  concealUnderlay,
  prefersTitlePage,
  removeTitleTabs,
  revealUnderlay,
  setPrefersTitlePage,
  setTitleTabsMinimized,
  showTitleTab,
  stackShowingTab,
  stackWithoutPanel,
  takeOpenerRect,
  titleTabsState,
  trackTitleOpeners,
  useTitleTabs,
  type TitleTab,
} from "./title-panel-store";
import "./studio-detail.css";

let mountedShells = 0;
let lastShellExit = 0;

/** The title panel opening from a poster: the reveal and the poster's flight share this. */
const PANEL_OPEN_MS = 300;

/**
 * Flies a copy of the panel's hero poster from the pressed poster's rect into its slot, with a
 * translate and one uniform scale, while the real poster stays hidden. Returns the animations so
 * the caller can cancel them, or null when there is no visible poster slot to fly to.
 */
function flyPoster(frame: HTMLElement, opener: DOMRect): Animation[] | null {
  const target = frame.querySelector<HTMLElement>("[data-studio-title-poster]");
  if (!target) return null;
  const to = target.getBoundingClientRect();
  if (to.width < 8 || to.height < 8 || opener.width < 8) return null;
  const clone = target.cloneNode(true) as HTMLElement;
  clone.removeAttribute("data-studio-title-poster");
  clone.setAttribute("aria-hidden", "true");
  Object.assign(clone.style, {
    position: "fixed",
    left: `${to.left}px`,
    top: `${to.top}px`,
    width: `${to.width}px`,
    height: `${to.height}px`,
    margin: "0",
    zIndex: "58",
    pointerEvents: "none",
    transformOrigin: "top left",
  });
  document.body.appendChild(clone);
  const scale = opener.width / to.width;
  const fly = clone.animate(
    [
      {
        transform: `translate(${opener.left - to.left}px, ${opener.top - to.top}px) scale(${scale})`,
      },
      { transform: "none" },
    ],
    { duration: PANEL_OPEN_MS, easing: STUDIO_EASE.out, fill: "forwards" },
  );
  const hide = target.animate([{ opacity: 0 }, { opacity: 0 }], { duration: PANEL_OPEN_MS });
  const drop = () => clone.remove();
  fly.finished.then(drop, drop);
  return [fly, hide];
}

function hasPageUnderPanel(kinds: Frame["kind"][]): boolean {
  let i = kinds.length;
  while (i > 0 && kinds[i - 1] === "meta") i--;
  return i > 0;
}

/** Whether the title shows as a full page: asked for, or there is no page under it to float over. */
export function useStudioTitlePage(): boolean {
  const { stackKinds } = useView();
  useTitleTabs();
  return !hasPageUnderPanel(stackKinds) || prefersTitlePage();
}

/**
 * Studio's title surface: a rounded panel with browser-like title tabs that floats over the page
 * the title was opened from, or the same layout as a full page ("Open page"). `children` is the
 * page's own scrolling `<main>`, so every detail feature renders inside it unchanged.
 */
export function StudioTitleShell({
  meta,
  liveContext,
  episodeHint,
  active,
  children,
}: {
  meta: Meta;
  liveContext?: boolean;
  episodeHint?: { season: number; episode: number };
  active: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const { stackKinds, setNavStack } = useView();
  const tabsState = useTitleTabs();
  const hybridBar = useHybridTitleBar();
  const frameRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // The tab strip floats over the backdrop; it turns solid once the body scrolls.
  const [barSolid, setBarSolid] = useState(false);
  const leaving = useRef(false);
  const opened = useRef(false);
  const canFloat = hasPageUnderPanel(stackKinds);
  const page = !canFloat || prefersTitlePage();

  useLayoutEffect(() => {
    trackTitleOpeners();
    mountedShells++;
    return () => {
      mountedShells--;
      lastShellExit = performance.now();
      window.setTimeout(() => {
        const { minimized } = titleTabsState();
        if (mountedShells === 0 && !minimized) clearTitleTabs();
      }, 0);
    };
  }, []);

  useLayoutEffect(() => {
    if (!active) return;
    showTitleTab({ id: meta.id, meta, liveContext, episodeHint });
    // `meta` changes identity on every fetch; the tab only needs recording once per title.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, meta.id]);

  useLayoutEffect(() => {
    if (!active || page) return;
    revealUnderlay();
    return concealUnderlay;
  }, [active, page]);

  // Open: the panel grows out of the poster that was pressed, then its contents and the dimmed
  // page fade in. Switching tabs only cross-fades the contents.
  useLayoutEffect(() => {
    if (!active) return;
    const frame = frameRef.current;
    const body = bodyRef.current;
    const opener = takeOpenerRect();
    // Coming back from the player or settings shows the panel as it was, without replaying.
    if (opened.current) return;
    opened.current = true;
    if (prefersReducedMotion() || !frame || !body) return;
    const switching = performance.now() - lastShellExit < 80;
    const animations: Animation[] = [];
    if (switching) {
      animations.push(
        body.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: STUDIO_DURATION.fast,
          easing: STUDIO_EASE.out,
        }),
      );
      return () => animations.forEach((a) => a.cancel());
    }
    if (page) {
      animations.push(
        frame.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: STUDIO_DURATION.base,
          easing: STUDIO_EASE.out,
        }),
      );
      return () => animations.forEach((a) => a.cancel());
    }
    const to = frame.getBoundingClientRect();
    if (opener && to.width > 0 && to.height > 0) {
      // Never scale the frame itself (a 2:3 poster rect would squash the panel). The panel is
      // revealed outward from the poster with a clip, and the poster flies on its own.
      const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
      const top = clamp(opener.top - to.top, to.height);
      const left = clamp(opener.left - to.left, to.width);
      const bottom = clamp(to.bottom - opener.bottom, to.height - top);
      const right = clamp(to.right - opener.right, to.width - left);
      animations.push(
        frame.animate(
          [
            {
              clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px round 8px)`,
              opacity: 0.4,
            },
            { clipPath: "inset(0px 0px 0px 0px round 12px)", opacity: 1 },
          ],
          { duration: PANEL_OPEN_MS, easing: STUDIO_EASE.out },
        ),
      );
      const flight = flyPoster(frame, opener);
      if (flight) animations.push(...flight);
    } else {
      animations.push(
        frame.animate(
          [
            { opacity: 0, transform: "translateY(10px) scale(0.975)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: STUDIO_DURATION.page, easing: STUDIO_EASE.out },
        ),
      );
    }
    animations.push(
      body.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: STUDIO_DURATION.base,
        delay: 90,
        easing: STUDIO_EASE.out,
        fill: "backwards",
      }),
    );
    if (scrimRef.current) {
      animations.push(
        scrimRef.current.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: STUDIO_DURATION.slow,
          easing: STUDIO_EASE.out,
        }),
      );
    }
    return () => animations.forEach((a) => a.cancel());
    // Runs when the title becomes visible; later renders of the same title must not replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, meta.id]);

  /** Plays an exit, then navigates. Reduced motion navigates at once. */
  const exitWith = useCallback((frames: Keyframe[], duration: number, then: () => void) => {
    if (leaving.current) return;
    const frame = frameRef.current;
    if (prefersReducedMotion() || !frame) {
      then();
      return;
    }
    leaving.current = true;
    const out = frame.animate(frames, { duration, easing: STUDIO_EASE.inOut, fill: "forwards" });
    const fade = scrimRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration,
      easing: STUDIO_EASE.inOut,
      fill: "forwards",
    });
    const done = () => {
      leaving.current = false;
      then();
      // The navigation normally unmounts the panel. Should it stay, never leave it invisible;
      // waiting past the commit keeps the closed panel from flashing back for a frame.
      window.setTimeout(() => {
        out.cancel();
        fade?.cancel();
      }, 400);
    };
    out.finished.then(done, done);
  }, []);

  const closePanel = useCallback(() => {
    exitWith(
      [
        { opacity: 1, transform: "none" },
        { opacity: 0, transform: "translateY(10px) scale(0.975)" },
      ],
      STUDIO_DURATION.fast,
      () => {
        clearTitleTabs();
        setNavStack(stackWithoutPanel);
      },
    );
  }, [exitWith, setNavStack]);

  const minimize = useCallback(() => {
    exitWith(
      [
        { transformOrigin: "bottom left", opacity: 1, transform: "none" },
        {
          transformOrigin: "bottom left",
          opacity: 0,
          transform: "translate(-48px, 24px) scale(0.18)",
        },
      ],
      170,
      () => {
        setTitleTabsMinimized(true);
        setNavStack(stackWithoutPanel);
      },
    );
  }, [exitWith, setNavStack]);

  const showTab = useCallback(
    (tab: TitleTab) => {
      if (tab.id === meta.id) return;
      setNavStack((stack) => stackShowingTab(stack, tab, new Set()));
    },
    [meta.id, setNavStack],
  );

  const closeTab = useCallback(
    (tab: TitleTab) => {
      // The last one plays the panel's own exit.
      if (titleTabsState().tabs.every((x) => x.id === tab.id)) closePanel();
      else closeTitleTab(tab.id, setNavStack);
    },
    [closePanel, setNavStack],
  );

  const closeOthers = useCallback(() => {
    const { tabs } = titleTabsState();
    const drop = new Set(tabs.filter((x) => x.id !== meta.id).map((x) => x.id));
    removeTitleTabs(drop);
    setNavStack((stack) => stackShowingTab(stack, { id: meta.id, meta }, drop));
  }, [meta, setNavStack]);

  const tabs = tabsState.tabs.length > 0 ? tabsState.tabs : [{ id: meta.id, meta }];

  if (page) {
    return (
      <div data-studio-title-root="page" className="studio-title-page absolute inset-0 z-30">
        <div ref={frameRef} className="absolute inset-0">
          <div ref={bodyRef} className="absolute inset-0">
            {children}
          </div>
          {canFloat && (
            <div className="absolute end-6 top-[calc(var(--studio-bar-h)+12px)] z-20">
              <Tooltip label={t("Open as panel")}>
                <IconButton
                  label={t("Open as panel")}
                  icon={<Minimize2 size={16} strokeWidth={2} />}
                  variant="secondary"
                  size="md"
                  onClick={() => setPrefersTitlePage(false)}
                />
              </Tooltip>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div data-studio-title-root="panel" className="contents">
      <div
        ref={scrimRef}
        aria-hidden
        onClick={closePanel}
        className="studio-title-scrim fixed inset-0 z-[50]"
      />
      <div
        ref={frameRef}
        data-hybrid-bar={hybridBar ? "" : undefined}
        role="dialog"
        aria-modal="false"
        aria-label={meta.name}
        className="studio-title-panel fixed z-[57] flex flex-col overflow-hidden"
      >
        <div
          data-tauri-drag-region
          data-solid={barSolid ? "" : undefined}
          className="studio-title-panel-bar absolute inset-x-0 top-0 z-30 flex h-12 items-center gap-1 ps-2 pe-2"
        >
          <div
            role="tablist"
            aria-label={t("Title tabs")}
            data-tv-nav-zone=""
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]"
          >
            {tabs.map((tab) => (
              <TitleTabChip
                key={tab.id}
                tab={tab}
                selected={tab.id === meta.id}
                onSelect={() => showTab(tab)}
                onClose={() => closeTab(tab)}
              />
            ))}
          </div>
          <PanelControls
            onOpenPage={() => setPrefersTitlePage(true)}
            onCloseOthers={closeOthers}
            onCloseAll={closePanel}
            onMinimize={minimize}
            onClose={closePanel}
            many={tabs.length > 1}
          />
        </div>
        <div
          ref={bodyRef}
          className="relative min-h-0 flex-1"
          onScrollCapture={(e) => {
            const solid = (e.target as HTMLElement).scrollTop > 24;
            if (solid !== barSolid) setBarSolid(solid);
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function TitleTabChip({
  tab,
  selected,
  onSelect,
  onClose,
}: {
  tab: TitleTab;
  selected: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const isFav = useIsFavorite(tab.id);
  const { toggle } = useMediaFavorites();
  return (
    <div
      data-selected={selected ? "" : undefined}
      onAuxClick={(e) => {
        if (e.button === 1) {
          e.preventDefault();
          onClose();
        }
      }}
      className="studio-title-tab group flex h-8 max-w-[240px] shrink-0 items-center gap-2 rounded-[8px] ps-1.5 pe-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={selected}
        data-tv-nav-cell=""
        onClick={onSelect}
        className="flex min-w-0 items-center gap-2 focus-visible:outline-none"
      >
        {tab.meta.poster ? (
          <img
            src={tab.meta.poster}
            alt=""
            draggable={false}
            className="h-[22px] w-[15px] shrink-0 rounded-[3px] object-cover"
          />
        ) : (
          <span className="h-[22px] w-[15px] shrink-0 rounded-[3px] bg-raised" />
        )}
        <span className="truncate text-[13px] font-medium italic">{tab.meta.name}</span>
      </button>
      <button
        type="button"
        aria-label={isFav ? t("Remove from favorites") : t("Add to favorites")}
        aria-pressed={isFav}
        onClick={() =>
          toggle({ id: tab.id, type: tab.meta.type, name: tab.meta.name, poster: tab.meta.poster })
        }
        className={`studio-title-tab-icon grid h-6 w-6 shrink-0 place-items-center rounded-[6px] ${
          isFav ? "text-ink" : ""
        }`}
      >
        <Star size={13} strokeWidth={2} fill={isFav ? "currentColor" : "none"} />
      </button>
      <button
        type="button"
        aria-label={t("Close tab")}
        onClick={onClose}
        className="studio-title-tab-icon grid h-6 w-6 shrink-0 place-items-center rounded-[6px]"
      >
        <X size={14} strokeWidth={2} />
      </button>
    </div>
  );
}

function PanelControls({
  onOpenPage,
  onCloseOthers,
  onCloseAll,
  onMinimize,
  onClose,
  many,
}: {
  onOpenPage: () => void;
  onCloseOthers: () => void;
  onCloseAll: () => void;
  onMinimize: () => void;
  onClose: () => void;
  many: boolean;
}) {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button
        type="button"
        onClick={onOpenPage}
        className={`${buttonClass("ghost", "sm")} gap-1.5`}
      >
        <Maximize2 size={14} strokeWidth={2} aria-hidden />
        {t("Open page")}
      </button>
      <PanelIcon
        refEl={menuRef}
        label={t("More options")}
        onClick={() => setMenuOpen((v) => !v)}
        expanded={menuOpen}
      >
        <ChevronDown size={15} strokeWidth={2} />
      </PanelIcon>
      <Popover anchorRef={menuRef} open={menuOpen} onClose={() => setMenuOpen(false)} width={250}>
        <MenuItem
          label={t("Always open titles as a page")}
          checked={prefersTitlePage()}
          onSelect={() => {
            setMenuOpen(false);
            setPrefersTitlePage(!prefersTitlePage());
          }}
        />
        <MenuSeparator />
        <MenuItem
          label={t("Close other tabs")}
          disabled={!many}
          onSelect={() => {
            setMenuOpen(false);
            onCloseOthers();
          }}
        />
        <MenuItem
          label={t("Close all tabs")}
          onSelect={() => {
            setMenuOpen(false);
            onCloseAll();
          }}
        />
      </Popover>
      <PanelIcon label={t("Minimize")} onClick={onMinimize}>
        <Minus size={16} strokeWidth={2} />
      </PanelIcon>
      <PanelIcon label={t("Close")} onClick={onClose}>
        <X size={16} strokeWidth={2} />
      </PanelIcon>
    </div>
  );
}

function PanelIcon({
  label,
  onClick,
  children,
  refEl,
  expanded,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  refEl?: RefObject<HTMLButtonElement | null>;
  expanded?: boolean;
}) {
  return (
    <Tooltip label={label}>
      <button
        ref={refEl}
        type="button"
        aria-label={label}
        aria-expanded={expanded}
        onClick={onClick}
        className="grid h-8 w-8 place-items-center rounded-[8px] text-ink-muted transition-colors duration-150 hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/50"
      >
        {children}
      </button>
    </Tooltip>
  );
}
