import { useSyncExternalStore, type CSSProperties, type ElementType, type ReactNode } from "react";

/** Durations in milliseconds, the same values as the `--studio-dur-*` tokens. */
export const STUDIO_DURATION = {
  instant: 90,
  fast: 150,
  base: 220,
  slow: 320,
  page: 260,
} as const;

/** Easings, the same values as the `--studio-ease*` tokens. */
export const STUDIO_EASE = {
  out: "cubic-bezier(0.16, 1, 0.3, 1)",
  inOut: "cubic-bezier(0.65, 0, 0.35, 1)",
  spring: "cubic-bezier(0.34, 1.36, 0.64, 1)",
} as const;

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(fn: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.(QUERY).matches;
}

/** True while the system asks for less motion. Re-renders when that changes. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

export type EnterVariant = "fade" | "up" | "pop" | "panel" | "drawer" | "drawer-end";

const ENTER_CLASS: Record<EnterVariant, string> = {
  fade: "studio-anim-fade-in",
  up: "studio-anim-fade-up",
  pop: "studio-anim-pop",
  panel: "studio-anim-panel",
  drawer: "studio-anim-drawer",
  "drawer-end": "studio-anim-drawer-end",
};

/** The class that plays an entrance. Already silent under reduced motion. */
export function enterClass(variant: EnterVariant = "fade"): string {
  return ENTER_CLASS[variant];
}

/**
 * Plays an entrance once when mounted. Remount it (a new `key`) to play it again, for example
 * when a skeleton is replaced by content.
 */
export function Enter({
  as: Tag = "div",
  variant = "fade",
  delay = 0,
  className = "",
  style,
  children,
}: {
  as?: ElementType;
  variant?: EnterVariant;
  /** Milliseconds. */
  delay?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  return (
    <Tag
      className={`${ENTER_CLASS[variant]} ${className}`}
      style={delay ? { animationDelay: `${delay}ms`, ...style } : style}
    >
      {children}
    </Tag>
  );
}

/**
 * Style for the `i`-th child of a `.studio-stagger` parent, so children rise one after another.
 * Capped at 12 steps so long grids do not wait.
 */
export function staggerStyle(i: number): CSSProperties {
  return { "--i": i } as CSSProperties;
}

/**
 * Shared-element move: makes `el` appear to grow out of `from` (a rect captured before the
 * change, for example the poster the user clicked) into its own place. Does nothing under
 * reduced motion. Returns the animation so callers can await `finished`.
 */
export function flipFrom(
  el: HTMLElement,
  from: DOMRect,
  { duration = STUDIO_DURATION.page, easing = STUDIO_EASE.out } = {},
): Animation | null {
  if (prefersReducedMotion() || typeof el.animate !== "function") return null;
  const to = el.getBoundingClientRect();
  if (!to.width || !to.height || !from.width || !from.height) return null;
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  const sx = from.width / to.width;
  const sy = from.height / to.height;
  return el.animate(
    [
      { transformOrigin: "top left", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
      { transformOrigin: "top left", transform: "none" },
    ],
    { duration, easing },
  );
}
