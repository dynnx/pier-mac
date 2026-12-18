import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export type TooltipSide = "right" | "bottom" | "top";

/** Once one tooltip has shown, the next one within this window shows at once, without the entry animation. */
const WARM_MS = 300;
let openTooltips = 0;
let lastClosedAt = 0;
/** How close a bubble may come to the window's side. */
const EDGE_GAP = 8;
const isWarm = () => openTooltips > 0 || performance.now() - lastClosedAt < WARM_MS;

/**
 * Studio's tooltip: a small white pill with an arrow toward its anchor. It shows after a short
 * hover or on keyboard focus, and never steals focus or clicks. Moving from one anchor to the
 * next switches the bubble at once.
 */
export function Tooltip({
  label,
  side = "right",
  delay = 100,
  disabled = false,
  shortcut,
  className = "inline-flex",
  children,
}: {
  label: string;
  side?: TooltipSide;
  /** Milliseconds before it appears on hover. Focus shows it at once. */
  delay?: number;
  disabled?: boolean;
  /** Shown dimmed after the label, for example a hotkey. */
  shortcut?: string;
  /** Classes of the wrapper around the anchor. */
  className?: string;
  children: ReactNode;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [instant, setInstant] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const show = (now = false) => {
    if (disabled) return;
    window.clearTimeout(timer.current);
    const warm = isWarm();
    setInstant(warm);
    if (now || warm) setOpen(true);
    else timer.current = window.setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    setOpen(false);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    openTooltips += 1;
    return () => {
      openTooltips -= 1;
      lastClosedAt = performance.now();
    };
  }, [open]);
  useEffect(() => {
    if (disabled) hide();
  }, [disabled]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const r = anchor.current?.getBoundingClientRect();
    if (!r) return;
    const rtl = document.documentElement.dir === "rtl";
    if (side === "right") setPos({ x: rtl ? r.left - 10 : r.right + 10, y: r.top + r.height / 2 });
    else if (side === "bottom") setPos({ x: r.left + r.width / 2, y: r.bottom + 8 });
    else setPos({ x: r.left + r.width / 2, y: r.top - 8 });
  }, [open, side]);

  // A centered bubble near the window's edge moves back inside; its arrow stays on the anchor.
  useLayoutEffect(() => {
    const el = bubble.current;
    if (!el || !pos || side === "right") return;
    const half = el.offsetWidth / 2;
    const shift =
      Math.max(0, EDGE_GAP - (pos.x - half)) ||
      Math.min(0, window.innerWidth - EDGE_GAP - (pos.x + half));
    if (!shift) return;
    el.style.left = `${shift}px`;
    el.style.setProperty("--studio-tip-shift", `${-shift}px`);
  }, [pos, side]);

  const rtl = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  const transform =
    side === "right"
      ? rtl
        ? "translate(-100%, -50%)"
        : "translateY(-50%)"
      : side === "bottom"
        ? "translateX(-50%)"
        : "translate(-50%, -100%)";

  return (
    <span
      ref={anchor}
      className={className}
      onPointerEnter={() => show()}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={(e) => {
        if ((e.target as HTMLElement).matches?.(":focus-visible")) show(true);
      }}
      onBlur={hide}
    >
      {children}
      {open &&
        pos &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[400]"
            style={{ left: pos.x, top: pos.y, transform }}
          >
            <div
              ref={bubble}
              role="tooltip"
              data-side={side}
              style={instant ? { animation: "none" } : undefined}
              className="studio-tooltip relative flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-[5px] text-[12.5px] font-medium leading-4 shadow-[0_6px_20px_-6px_rgba(0,0,0,0.55)]"
            >
              <span className="relative">{label}</span>
              {shortcut && <span className="relative opacity-50">{shortcut}</span>}
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}
