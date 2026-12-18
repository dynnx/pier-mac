import type { ThemeSettings } from "@/lib/theme";

// Where Big Picture's menu is. Studio floats it over the page on the left, out of
// sight until the ring goes left of the page (bp-studio-rail.tsx). Settings →
// Appearance → Menu can put it across the top instead (bp-studio-bar.tsx). Harbor
// classic keeps its own top bar (bp-top-bar.tsx).
//
// The focus engine asks bpMenuLeft() on every move, so the shell writes the
// current choice here on each render (syncBpMenu) instead of the engine reading
// settings. The choice only changes from Settings, so the root attribute that
// follows it (data-bp-menu) changes once per pick, never per key press.
let menuLeft = true;

export function bpMenuLeft(): boolean {
  return menuLeft;
}

export function syncBpMenu(left: boolean): void {
  menuLeft = left;
}

export function bpMenuIsLeft(menuPosition: ThemeSettings["menuPosition"], studio: boolean): boolean {
  return studio && menuPosition !== "top";
}

// Appended to BP_TOKENS.
export const BP_SIDE_RAIL_TOKENS = `
/* The floating menu (bp-studio-rail.tsx). The page has the whole screen; the panel
   slides in over it. Sizes are in vh, so every window shape shows the same menu. */
[data-bp-root][data-bp-root][data-bp-menu="left"] {
  --bp-gutter: max(clamp(28px, 3.8vw, 72px), calc(var(--bp-safe-x, 0px) + 12px));
  --bp-bar-h: calc(clamp(44px, 6.5vh, 72px) + var(--bp-safe-y, 0px));
  --bp-page-top: calc(var(--bp-bar-h) + clamp(14px, 2.6vh, 34px));
  --bp-panel-w: 40.56vh;
  --bp-panel-gap: max(2.5vh, var(--bp-safe-y, 0px));
  --bp-panel-x: max(2.5vh, var(--bp-safe-x, 0px));
}

/* Top menu on the television. The hero heights in bp-tokens.ts are measured for
   the left menu, whose page starts under a short header. The top bar is taller,
   so the hero gives back exactly the difference and the first row's titles stay
   above the hint bar. */
[data-bp-root][data-bp-tv]:not([data-bp-menu="left"]) {
  --bp-hero-trim: calc(
    var(--bp-page-top) - clamp(44px, 6.5vh, 72px) - clamp(6px, 1vh, 16px) - var(--bp-safe-y, 0px)
  );
}
[data-bp-root][data-bp-tv]:not([data-bp-menu="left"]) [data-bp-hero-mode] [data-bp-hero-box] {
  height: calc(160px - var(--bp-hero-trim));
}
[data-bp-root][data-bp-tv]:not([data-bp-menu="left"]) [data-bp-hero-mode="slim"] [data-bp-hero-box] {
  height: calc(78px - var(--bp-hero-trim));
}
[data-bp-root][data-bp-tv]:not([data-bp-menu="left"]) [data-bp-anime-hero="top"] {
  height: calc(var(--bp-page-top) + 186px - var(--bp-hero-trim));
}
[data-bp-root][data-bp-tv]:not([data-bp-menu="left"]) [data-bp-anime-hero="slim"] {
  height: calc(var(--bp-page-top) + 78px - var(--bp-hero-trim));
}
@media (max-height: 580px) {
  [data-bp-root][data-bp-tv]:not([data-bp-menu="left"]) [data-bp-hero-mode="top"] [data-bp-hero-box] {
    height: calc(92px - var(--bp-hero-trim));
  }
}
@media (min-width: 1200px) {
  [data-bp-root][data-bp-tv]:not([data-bp-menu="left"]) [data-bp-hero-mode="top"] [data-bp-hero-box] {
    height: calc(222px - var(--bp-hero-trim));
  }
  [data-bp-root][data-bp-tv]:not([data-bp-menu="left"]) [data-bp-anime-hero="top"] {
    height: calc(var(--bp-page-top) + 272px - var(--bp-hero-trim));
  }
}

[data-bp-studio-rail] {
  position: absolute;
  inset-block: var(--bp-panel-gap);
  inset-inline-start: var(--bp-panel-x);
  z-index: 32;
  display: flex;
  flex-direction: column;
  width: var(--bp-panel-w);
  padding-block: 1.4vh;
  border-radius: 2.5vh;
  color: var(--color-ink-muted);
  background: color-mix(in srgb, var(--color-elevated) 72%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-ink) 10%, transparent),
    0 2.4vh 7vh -1.6vh rgb(0 0 0 / 0.65);
  contain: layout;
  opacity: 0;
  pointer-events: none;
  translate: calc(-100% - var(--bp-panel-x)) 0;
  transition: translate var(--bp-dur) var(--bp-ease), opacity var(--bp-dur-fast) linear;
}
[dir="rtl"] [data-bp-studio-rail] {
  translate: calc(100% + var(--bp-panel-x)) 0;
}
[data-bp-studio-rail][data-bp-rail-open],
[dir="rtl"] [data-bp-studio-rail][data-bp-rail-open] {
  opacity: 1;
  pointer-events: auto;
  translate: 0 0;
  -webkit-backdrop-filter: blur(34px) saturate(1.7);
  backdrop-filter: blur(34px) saturate(1.7);
}
/* A television's browser pays too much for the blur. */
[data-bp-tv] [data-bp-studio-rail][data-bp-studio-rail][data-bp-studio-rail] {
  background: var(--color-elevated);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
[data-bp-rail-shade] {
  position: absolute;
  inset: 0;
  z-index: 31;
  background: rgb(0 0 0 / 0.5);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--bp-dur) linear;
}
[data-bp-studio-rail][data-bp-rail-open] + [data-bp-rail-shade] {
  opacity: 1;
  pointer-events: auto;
}
/* Harbor's name in the corner, where the panel's own sits. A click opens the menu. */
[data-bp-menu-open] {
  position: absolute;
  top: calc(var(--bp-safe-y, 0px) + 1.9vh);
  inset-inline-start: var(--bp-gutter);
  z-index: 30;
  height: 4.4vh;
  padding: 0;
  cursor: pointer;
}
/* The panel brings its own. */
[data-bp-menu-open][data-bp-rail-open] {
  visibility: hidden;
}
[data-bp-nav-brand] {
  display: flex;
  flex: none;
  align-items: center;
  gap: 1.4vh;
  color: var(--color-ink);
}
[data-bp-studio-rail] > [data-bp-nav-brand] {
  height: 5.6vh;
  margin-bottom: 0.8vh;
  padding-inline-start: 2.6vh;
  gap: 1.6vh;
}
[data-bp-nav-brand] > svg,
[data-bp-nav-brand] > img {
  width: 3.9vh;
  height: 3.9vh;
  flex: none;
  object-fit: contain;
}
[data-bp-nav-brand] > [data-bp-nav-name] {
  font-size: 2.7vh;
  font-weight: 600;
  letter-spacing: -0.025em;
  white-space: nowrap;
}
[data-bp-studio-rail] > nav {
  flex: 1;
  min-height: 0;
  overflow: hidden auto;
  padding: 0 1.4vh;
  scrollbar-width: none;
}
[data-bp-studio-rail] > nav::-webkit-scrollbar {
  display: none;
}
[data-bp-nav-item] {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  border-radius: 1.2vh;
  font-size: 2.15vh;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  color: var(--color-ink-muted);
  transition: transform var(--bp-dur-fast) var(--bp-ease);
}
[data-bp-studio-rail] [data-bp-nav-item] {
  width: 100%;
  height: 5.84vh;
  padding-inline: 1.4vh;
  gap: 1.7vh;
  border-radius: 1.4vh;
  font-size: 2.5vh;
  color: var(--color-ink);
}
[data-bp-studio-rail] [data-bp-nav-item] + [data-bp-nav-item],
[data-bp-studio-rail] [data-bp-nav-item] + [data-bp-nav-pages],
[data-bp-studio-rail] [data-bp-nav-pages] + [data-bp-nav-item] {
  margin-top: 0.28vh;
}
[data-bp-studio-rail] [data-bp-nav-item][data-bp-tab-on="true"] {
  font-weight: 600;
}
[data-bp-studio-rail] [data-bp-nav-item] > [data-bp-nav-name] {
  flex: 1;
  text-align: start;
}
/* Search has a darker plate of its own, so it reads as a field. */
[data-bp-studio-rail] [data-bp-nav-item][data-bp-nav-look="search"] {
  width: auto;
  height: 5.6vh;
  margin: 0 1.4vh 1.4vh;
  color: var(--color-ink-muted);
}
[data-bp-studio-rail]
  [data-bp-nav-look="search"]:not([data-bp-tab-on="true"]):not([data-bp-focus="true"]) {
  background: color-mix(in srgb, var(--color-canvas) 55%, transparent);
}
/* A page inside Library or More. */
[data-bp-studio-rail] [data-bp-nav-item][data-bp-nav-look="page"] {
  height: 5.2vh;
  padding-inline-start: 5.74vh;
  font-size: 2.3vh;
}
[data-bp-studio-rail]
  [data-bp-nav-look="page"]:not([data-bp-tab-on="true"]):not([data-bp-focus="true"]) {
  color: var(--color-ink-muted);
}
[data-bp-nav-pages] {
  animation: bp-nav-pages var(--bp-dur-fast) var(--bp-ease) backwards;
}
@keyframes bp-nav-pages {
  from {
    opacity: 0;
    transform: translateY(-1vh);
  }
}
[data-bp-nav-item] > [data-bp-nav-fold] {
  flex: none;
  width: 2.2vh;
  height: 2.2vh;
  opacity: 0.7;
  transition: transform var(--bp-dur-fast) var(--bp-ease);
}
[dir="rtl"] [data-bp-nav-fold] {
  transform: rotate(180deg);
}
[data-bp-nav-item][aria-expanded="true"] > [data-bp-nav-fold] {
  transform: rotate(90deg);
}
[data-bp-rail-cut="top"] {
  mask-image: linear-gradient(transparent, #000 4vh);
}
[data-bp-rail-cut="bottom"] {
  mask-image: linear-gradient(#000 calc(100% - 4vh), transparent);
}
[data-bp-rail-cut="both"] {
  mask-image: linear-gradient(transparent, #000 4vh, #000 calc(100% - 4vh), transparent);
}
@media (prefers-reduced-motion: reduce) {
  [data-bp-nav-pages] {
    animation: none;
  }
  [data-bp-nav-item] > [data-bp-nav-fold] {
    transition: none;
  }
}
[data-bp-nav-item="icon"] {
  width: 5.2vh;
  height: 5.2vh;
  justify-content: center;
}
[data-bp-nav-icon] {
  display: flex;
  flex: none;
  width: 2.6vh;
  height: 2.6vh;
}
[data-bp-nav-icon] > svg {
  width: 100%;
  height: 100%;
}
[data-bp-nav-item] > [data-bp-nav-name] {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.3;
}
[data-bp-nav-item][data-bp-tab-on="true"] {
  color: var(--color-ink);
}
/* The open room's plate. */
[data-bp-nav-item][data-bp-tab-on="true"]:not([data-bp-focus="true"])::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: color-mix(in srgb, var(--color-ink) 14%, transparent);
}
[data-bp-root] [data-bp-nav-item][data-bp-focus="true"] {
  background: var(--color-ink);
  color: var(--color-canvas);
  transform: scale(1.025);
}
[data-bp-root] [data-bp-studio-rail] [data-bp-nav-item][data-bp-focus="true"]:not([data-bp-press="true"]) {
  transform: none;
}
/* The app's keyboard outline would double the fill; the repeats outrank it. */
[data-bp-root] [data-bp-nav-item][data-bp-nav-item][data-bp-nav-item][data-bp-focus="true"] {
  outline: none !important;
}
[data-bp-root] [data-bp-nav-item="icon"][data-bp-focus="true"],
[data-bp-root] [data-bp-nav-item="name"][data-bp-focus="true"] {
  transform: scale(1.05);
}
[data-bp-root] [data-bp-nav-item][data-bp-focus="true"][data-bp-press="true"] {
  transform: scale(0.98);
}
[data-bp-rail-foot] {
  display: flex;
  flex: none;
  flex-direction: column;
  margin-inline: 1.4vh;
  padding-top: 1vh;
}
[data-bp-nav-count] {
  margin-inline-start: auto;
  font-size: 2.1vh;
  font-variant-numeric: tabular-nums;
}
[data-bp-nav-item] > [data-bp-nav-face] {
  display: grid;
  flex: none;
  place-items: center;
  width: 3.7vh;
  height: 3.7vh;
  margin-inline: -0.45vh;
  overflow: hidden;
  border-radius: 50%;
  font-size: 1.6vh;
  font-weight: 700;
}
[data-bp-nav-face] > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
[data-bp-nav-head] {
  padding: 1vh 1.4vh 1.2vh;
  font-size: 2.1vh;
  line-height: 1.3;
  color: var(--color-ink-muted);
}
/* The profile button has pixel minimums that outgrow a 540 high page. */
[data-bp-studio-bar] button:not([data-bp-nav-item]) {
  width: 6.5vh;
  min-width: 0;
  height: 6.5vh;
  min-height: 0;
}
[data-bp-studio-bar] button:not([data-bp-nav-item]) > span {
  width: 4.7vh;
  height: 4.7vh;
}
[data-bp-nav-clock] {
  font-size: 2.1vh;
  font-weight: 500;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--color-ink-muted);
}

[data-bp-studio-bar] {
  position: absolute;
  top: 0;
  inset-inline: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 2vh;
  padding: var(--bp-safe-y, 0px) var(--bp-gutter) 0;
  background: var(--color-canvas);
  border-bottom: 1px solid var(--color-edge);
}
[data-bp-studio-bar] > nav {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
  gap: 0.6vh;
}
[data-bp-bar-track] {
  position: relative;
  z-index: 0;
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
  gap: 0.2vh;
  overflow: auto hidden;
  padding: 0.8vh 0.6vh;
  scrollbar-width: none;
}
[data-bp-bar-track]::-webkit-scrollbar {
  display: none;
}
[data-bp-nav-item="name"] {
  height: 5.2vh;
  padding-inline: 1.35vh;
}
@media (max-width: 1100px) {
  [data-bp-nav-item="name"] {
    padding-inline: 0.9vh;
  }
}
[data-bp-bar-line] {
  flex: none;
  width: 1px;
  height: 2.6vh;
  margin-inline: 0.9vh;
  background: var(--color-edge);
}
[data-bp-bar-end] {
  display: flex;
  flex: none;
  align-items: center;
  gap: 1.4vh;
  white-space: nowrap;
}
[data-bp-bar-hint] {
  position: absolute;
  top: calc(100% + 1vh);
  transform: translateX(-50%);
  padding: 0.9vh 1.4vh;
  border-radius: 1.1vh;
  background: var(--color-elevated);
  color: var(--color-ink);
  font-size: 2.1vh;
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
  pointer-events: none;
}
@media (prefers-reduced-motion: reduce) {
  [data-bp-nav-item],
  [data-bp-studio-rail],
  [data-bp-rail-shade] {
    transition: none;
  }
  [data-bp-root] [data-bp-nav-item][data-bp-nav-item][data-bp-focus="true"] {
    transform: none;
  }
}
`;
