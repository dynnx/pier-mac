import { useSyncExternalStore } from "react";
import type { Frame } from "@/lib/view";
import type { Meta } from "@/lib/cinemeta";

/**
 * Session state of the Studio title panel: the open title tabs, whether the panel is minimized
 * into the rail, and the page the panel floats over.
 *
 * The view stack still owns navigation. Every tab is a `meta` frame, and the frames that sit on
 * top of the stack in one unbroken run are the panel's history. This store only remembers which
 * titles the user keeps as tabs, so they survive the DetailView remount that each title causes
 * (App keys it by id).
 */

export type MetaFrame = Extract<Frame, { kind: "meta" }>;

export type TitleTab = {
  id: string;
  meta: Meta;
  liveContext?: boolean;
  episodeHint?: { season: number; episode: number };
};

type State = {
  tabs: TitleTab[];
  activeId: string | null;
  minimized: boolean;
};

let state: State = { tabs: [], activeId: null, minimized: false };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTitleTabs(): State {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}

export function titleTabsState(): State {
  return state;
}

/** Records the title that is on screen, adding it as a tab after the current one. */
export function showTitleTab(tab: TitleTab) {
  const existing = state.tabs.findIndex((t) => t.id === tab.id);
  if (existing >= 0) {
    const tabs = state.tabs.slice();
    tabs[existing] = { ...tabs[existing], ...tab };
    set({ tabs, activeId: tab.id, minimized: false });
    return;
  }
  const at = state.tabs.findIndex((t) => t.id === state.activeId);
  const tabs = state.tabs.slice();
  tabs.splice(at < 0 ? tabs.length : at + 1, 0, tab);
  set({ tabs, activeId: tab.id, minimized: false });
}

export function removeTitleTabs(ids: Set<string>) {
  set({ tabs: state.tabs.filter((t) => !ids.has(t.id)) });
}

export function setTitleTabsMinimized(minimized: boolean) {
  set({ minimized });
}

export function clearTitleTabs() {
  set({ tabs: [], activeId: null, minimized: false });
}

export function frameForTab(tab: TitleTab): MetaFrame {
  return {
    kind: "meta",
    meta: tab.meta,
    ...(tab.liveContext ? { liveContext: true } : {}),
    ...(tab.episodeHint ? { episodeHint: tab.episodeHint } : {}),
  };
}

/** Index where the run of `meta` frames on top of the stack begins. */
export function metaRunStart(stack: Frame[]): number {
  let i = stack.length;
  while (i > 0 && stack[i - 1].kind === "meta") i--;
  return i;
}

/**
 * The stack with the panel showing `tabId`: a frame already in the top run is returned to (later
 * frames go), otherwise the tab's frame is pushed. Frames for `drop` leave the run first.
 */
export function stackShowingTab(stack: Frame[], tab: TitleTab, drop: Set<string>): Frame[] {
  const start = metaRunStart(stack);
  const run = stack
    .slice(start)
    .filter((f) => f.kind === "meta" && !drop.has(f.meta.id)) as MetaFrame[];
  const at = run.findIndex((f) => f.meta.id === tab.id);
  const nextRun = at >= 0 ? run.slice(0, at + 1) : [...run, frameForTab(tab)];
  return [...stack.slice(0, start), ...nextRun];
}

/** The stack with the whole panel closed: every meta frame of the top run goes. */
export function stackWithoutPanel(stack: Frame[]): Frame[] {
  return stack.slice(0, metaRunStart(stack));
}

type NavStack = (updater: (s: Frame[]) => Frame[]) => void;

/** Puts a tab's title on screen, from the panel or from its row in the menu. */
export function openTitleTab(id: string, setNavStack: NavStack) {
  const tab = state.tabs.find((t) => t.id === id);
  if (!tab) return;
  set({ minimized: false });
  setNavStack((stack) => {
    const top = stack[stack.length - 1];
    if (top?.kind === "meta" && top.meta.id === id) return stack;
    return stackShowingTab(stack, tab, new Set());
  });
}

/**
 * Closes one tab for good. When its title is on screen the neighbouring tab takes its place, or
 * the page underneath comes back after the last one. A title that is not on screen only leaves
 * the history, so Back never returns to it.
 */
export function closeTitleTab(id: string, setNavStack: NavStack) {
  const index = state.tabs.findIndex((t) => t.id === id);
  if (index < 0) return;
  const wasMinimized = state.minimized;
  const rest = state.tabs.filter((t) => t.id !== id);
  if (rest.length === 0) clearTitleTabs();
  else removeTitleTabs(new Set([id]));
  if (wasMinimized) return;
  const next = rest[Math.min(index, rest.length - 1)];
  setNavStack((stack) => stackAfterClosing(stack, id, next));
}

export function stackAfterClosing(stack: Frame[], id: string, next?: TitleTab): Frame[] {
  const top = stack[stack.length - 1];
  if (top?.kind !== "meta" || top.meta.id !== id) {
    const kept = stack.filter((f) => f.kind !== "meta" || f.meta.id !== id);
    return kept.length === stack.length ? stack : kept;
  }
  if (next) return stackShowingTab(stack, next, new Set([id]));
  const under = stackWithoutPanel(stack);
  return under.length > 0 ? under : [{ kind: "home" }];
}

/** Closes every tab, and the panel when it is up. */
export function closeAllTitleTabs(setNavStack: NavStack) {
  const wasMinimized = state.minimized;
  clearTitleTabs();
  if (wasMinimized) return;
  setNavStack((stack) => {
    const under = stackWithoutPanel(stack);
    if (under.length === stack.length) return stack;
    return under.length > 0 ? under : [{ kind: "home" }];
  });
}

// ---------------------------------------------------------------------------------------------
// The page under the panel.
//
// App hides every inactive layer (`hidden`, or the parked Home layer's `invisible`). The panel
// floats over the page it was opened from, so while it is up that layer is shown again, still
// `inert`, and put back the moment the panel goes. The layer is the one that was active when the
// click (or key press) that opened the title happened.
// ---------------------------------------------------------------------------------------------

const PANEL_SELECTOR = "[data-studio-title-root]";
let underlayCandidate: HTMLElement | null = null;
let lastPressRect: { rect: DOMRect; at: number } | null = null;
let tracking = false;

function activeLayerOutsidePanel(): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(".harbor-layer-active")) {
    if (el.querySelector(PANEL_SELECTOR)) continue;
    return el;
  }
  return null;
}

function notePress(e: Event) {
  const layer = activeLayerOutsidePanel();
  if (layer) underlayCandidate = layer;
  const target = e.target instanceof Element ? e.target : null;
  if (!target || target.closest(PANEL_SELECTOR)) return;
  const cell = target.closest<HTMLElement>("[data-tv-nav-cell], a, button, [role='button']");
  if (!cell) return;
  const art = cell.querySelector("img") ?? cell;
  const rect = art.getBoundingClientRect();
  if (rect.width > 8 && rect.height > 8) lastPressRect = { rect, at: performance.now() };
}

/** Starts listening for the presses that open titles. Safe to call more than once. */
export function trackTitleOpeners() {
  if (tracking || typeof document === "undefined") return;
  tracking = true;
  document.addEventListener("pointerdown", notePress, true);
  document.addEventListener("keydown", notePress, true);
}

/** Where the title was opened from, when that press was recent enough to be the opener. */
export function takeOpenerRect(): DOMRect | null {
  const press = lastPressRect;
  lastPressRect = null;
  if (!press || performance.now() - press.at > 1500) return null;
  return press.rect;
}

const INACTIVE_PARKED = ["invisible", "pointer-events-none", "[content-visibility:hidden]"];
let revealed: { el: HTMLElement; original: string; shown: string } | null = null;

/** Shows the page the panel opened over. Returns false when there is none to show. */
export function revealUnderlay(): boolean {
  if (revealed && revealed.el.isConnected && revealed.el.className === revealed.shown) return true;
  const el = underlayCandidate;
  if (!el || !el.isConnected || !el.hasAttribute("data-layer-inactive")) return false;
  if (el.querySelector(PANEL_SELECTOR)) return false;
  const original = el.className;
  const classes = original.split(/\s+/).filter(Boolean);
  let shown: string;
  if (classes.includes("hidden")) {
    shown = classes.map((c) => (c === "hidden" ? "contents" : c)).join(" ");
  } else if (classes.includes("invisible")) {
    shown = classes.filter((c) => !INACTIVE_PARKED.includes(c)).join(" ");
  } else {
    return false;
  }
  el.className = shown;
  el.setAttribute("data-studio-underlay", "");
  revealed = { el, original, shown };
  return true;
}

/** Hides the page again. React owns the class from here, so only an untouched override is undone. */
export function concealUnderlay() {
  const r = revealed;
  revealed = null;
  if (!r) return;
  r.el.removeAttribute("data-studio-underlay");
  if (r.el.className === r.shown) r.el.className = r.original;
}

const PAGE_KEY = "harbor.studio.titlePanel.page";

export function prefersTitlePage(): boolean {
  try {
    return localStorage.getItem(PAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setPrefersTitlePage(page: boolean) {
  try {
    if (page) localStorage.setItem(PAGE_KEY, "1");
    else localStorage.removeItem(PAGE_KEY);
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for this session only.
  }
  set({});
}
