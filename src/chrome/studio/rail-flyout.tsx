import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { surfaceClass } from "@/components/studio/overlay";
import { pushBackHandler } from "@/lib/back-intercept";

/** Space between the rail and the list, and between the list and the window's edge. */
const GAP = 8;

/** One line of a flyout: a plain name, nothing in front of it. */
export const flyoutRowClass =
  "relative flex h-10 w-full shrink-0 items-center gap-3 rounded-[9px] px-3.5 text-start text-[15px] text-ink-muted transition-colors duration-100 hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:bg-[var(--studio-hover)] focus-visible:text-ink focus-visible:outline-none aria-[current=page]:text-ink";

export function FlyoutRow({
  label,
  hint,
  active = false,
  onSelect,
}: {
  label: string;
  hint?: ReactNode;
  active?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={`${flyoutRowClass} ${active ? "text-ink" : ""}`}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint}
    </button>
  );
}

/**
 * The list that opens beside a rail button (above it when Aero turns the rail into a dock). Closes
 * on Escape, Back, a click outside it, and when the window changes size.
 */
export function RailFlyout({
  anchor,
  label,
  focusFirst,
  onClose,
  below = false,
  children,
}: {
  anchor: HTMLElement;
  label: string;
  /** Opened from the keyboard: the first line takes the focus. */
  focusFirst: boolean;
  onClose: () => void;
  /** Opens under a button of the bar at the top instead. */
  below?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    const button = anchor.getBoundingClientRect();
    const rail = (anchor.closest("[data-studio-rail]") ?? anchor).getBoundingClientRect();
    // offset sizes: the layout size, so the opening animation's scale cannot shrink them.
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const within = (value: number, size: number, room: number) =>
      Math.max(GAP, Math.min(value, room - size - GAP));
    const dock = rail.width > rail.height;
    const rtl = document.documentElement.dir === "rtl";
    if (below) {
      const middle = button.left + (button.width - width) / 2;
      // A button that holds only a name starts the list where the name starts.
      const start = rtl ? button.right - width : button.left;
      setPlace({
        left: within(anchor.dataset.list === "start" ? start : middle, width, window.innerWidth),
        top: Math.max(button.bottom, button.top + 38) + GAP,
      });
      return;
    }
    const beside = rtl ? rail.left - GAP - width : rail.right + GAP;
    setPlace({
      left: within(dock ? button.left : beside, width, window.innerWidth),
      top: within(dock ? rail.top - GAP - height : button.top - GAP, height, window.innerHeight),
    });
  }, [anchor, below]);

  useEffect(() => {
    if (place && focusFirst) panel.current?.querySelector("button")?.focus();
  }, [place, focusFirst]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && !panel.current?.contains(target) && !anchor.contains(target)) close.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Only the list closes, not the page under it.
        e.preventDefault();
        e.stopPropagation();
        close.current();
        anchor.focus();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const rows = [...(panel.current?.querySelectorAll("button") ?? [])];
      if (rows.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      const at = rows.indexOf(document.activeElement as HTMLButtonElement);
      const step = e.key === "ArrowDown" ? 1 : -1;
      rows[at < 0 ? (step > 0 ? 0 : rows.length - 1) : (at + step + rows.length) % rows.length]
        .focus();
    };
    const onResize = () => close.current();
    const forgetBack = pushBackHandler(() => {
      close.current();
      return true;
    });
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    return () => {
      forgetBack();
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
    };
  }, [anchor]);

  return createPortal(
    <div
      ref={panel}
      role="menu"
      aria-label={label}
      data-rail-flyout
      data-below={below || undefined}
      className={`studio-anim-pop fixed z-[290] flex max-h-[calc(100vh-16px)] min-w-[200px] max-w-[280px] flex-col overflow-y-auto p-2 ${surfaceClass}`}
      style={{
        left: place?.left ?? 0,
        top: place?.top ?? 0,
        visibility: place ? undefined : "hidden",
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
