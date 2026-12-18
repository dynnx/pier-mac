import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { watchOutsideMouseDown } from "@/lib/player/overlay-dismiss";
import { useReducedMotion } from "@/components/studio";

const EXIT_MS = 100;

/**
 * Open state for a Studio player menu: closes on Escape and on a click outside `refs`, and keeps
 * the panel mounted for its short fade-out. `onOpenChange` keeps the player chrome awake.
 */
export function useStudioMenu(
  refs: RefObject<HTMLElement | null>[],
  onOpenChange?: (open: boolean) => void,
) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const reduced = useReducedMotion();
  const timer = useRef<number | null>(null);
  const refsRef = useRef(refs);
  refsRef.current = refs;

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);
  // A menu removed while open (narrow window, stream ends) must not keep the chrome awake.
  useEffect(() => () => onOpenChange?.(false), [onOpenChange]);

  useEffect(() => {
    if (timer.current != null) window.clearTimeout(timer.current);
    if (open) {
      setMounted(true);
      return;
    }
    if (reduced) {
      setMounted(false);
      return;
    }
    timer.current = window.setTimeout(() => setMounted(false), EXIT_MS);
    return () => {
      if (timer.current != null) window.clearTimeout(timer.current);
    };
  }, [open, reduced]);

  useEffect(() => {
    if (!open) return;
    const stop = watchOutsideMouseDown((e) => {
      const target = e.target as Node;
      if (refsRef.current.some((r) => r.current?.contains(target))) return;
      setOpen(false);
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      stop();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const toggle = useCallback(() => setOpen((v) => !v), []);
  const close = useCallback(() => setOpen(false), []);
  return { open, mounted, toggle, close, setOpen };
}

/** The dark card a Studio player menu sits on, anchored over the bottom bar's right side. */
export function MenuPanel({
  panelRef,
  open,
  width = 280,
  label,
  children,
}: {
  panelRef: RefObject<HTMLDivElement | null>;
  open: boolean;
  width?: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      ref={panelRef}
      role="menu"
      aria-label={label}
      style={{ width }}
      className={`absolute bottom-[calc(100%+10px)] end-0 z-40 flex max-h-[calc(100vh-140px)] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[var(--studio-radius-lg,12px)] border border-white/[0.08] bg-[#181818]/[0.97] p-1 text-[#f2f2f2] shadow-[0_18px_48px_-16px_rgba(0,0,0,0.85)] backdrop-blur-xl ${
        open
          ? "studio-player-menu-in"
          : "studio-player-menu-out pointer-events-none"
      }`}
    >
      {children}
    </div>
  );
}

/** A menu row: icon, label, grey value and an optional chevron for rows that open a page. */
export function MenuRow({
  icon,
  label,
  value,
  chevron = false,
  checked,
  disabled = false,
  onSelect,
}: {
  icon?: ReactNode;
  label: ReactNode;
  value?: ReactNode;
  chevron?: boolean;
  checked?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role={checked === undefined ? "menuitem" : "menuitemradio"}
      aria-checked={checked}
      disabled={disabled}
      onClick={onSelect}
      className="flex h-[34px] w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-start text-[13px] text-[#f2f2f2] transition-colors duration-100 hover:bg-white/[0.07] focus-visible:bg-white/[0.07] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
    >
      {checked !== undefined ? (
        <span className="grid w-4 shrink-0 place-items-center">
          {checked && <Check size={14} strokeWidth={2.2} aria-hidden />}
        </span>
      ) : (
        icon && (
          <span className="grid w-4 shrink-0 place-items-center text-[#d4d4d4] [&>svg]:h-4 [&>svg]:w-4">
            {icon}
          </span>
        )
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {value != null && value !== "" && (
        <span className="max-w-[45%] shrink-0 truncate text-[12px] tabular-nums text-[#a1a1a1]">
          {value}
        </span>
      )}
      {chevron && (
        <ChevronRight
          size={14}
          className="shrink-0 text-[#a1a1a1]"
          aria-hidden
        />
      )}
    </button>
  );
}

/** The "← Title" row at the top of a sub page. */
export function PageHeader({
  title,
  onBack,
}: {
  title: ReactNode;
  onBack: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="flex h-[34px] w-full shrink-0 items-center gap-2 rounded-lg px-2 text-start text-[13px] font-medium text-[#f2f2f2] transition-colors hover:bg-white/[0.07] focus-visible:bg-white/[0.07] focus-visible:outline-none"
    >
      <ChevronLeft size={16} className="rtl:rotate-180" aria-hidden />
      <span className="truncate">{title}</span>
    </button>
  );
}

/** A big centered value with − and + buttons, for delays and steps. */
export function Stepper({
  value,
  onMinus,
  onPlus,
  minusLabel,
  plusLabel,
}: {
  value: ReactNode;
  onMinus: () => void;
  onPlus: () => void;
  minusLabel: string;
  plusLabel: string;
}) {
  const btn =
    "grid h-8 w-8 place-items-center rounded-full bg-white/[0.08] text-[15px] text-[#f2f2f2] transition-colors hover:bg-white/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50";
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
      <button
        type="button"
        aria-label={minusLabel}
        onClick={onMinus}
        className={btn}
      >
        −
      </button>
      <span className="text-[17px] font-semibold tabular-nums">{value}</span>
      <button
        type="button"
        aria-label={plusLabel}
        onClick={onPlus}
        className={btn}
      >
        +
      </button>
    </div>
  );
}

/** Key and value lines, as in the stats page. */
export function InfoRow({
  label,
  value,
}: {
  label: ReactNode;
  value: ReactNode;
}) {
  return (
    <div className="flex h-[26px] items-center justify-between gap-4 px-2.5 text-[12.5px]">
      <span className="shrink-0 text-[#a1a1a1]">{label}</span>
      <span className="min-w-0 truncate text-end tabular-nums text-[#f2f2f2]">
        {value}
      </span>
    </div>
  );
}

/** The round icon button used across the Studio bar. */
export function BarButton({
  label,
  onClick,
  active = false,
  buttonRef,
  children,
  expanded,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  buttonRef?: RefObject<HTMLButtonElement | null>;
  expanded?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      onClick={onClick}
      className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-lg transition-[background-color,color,transform] duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 motion-reduce:active:scale-100 [&>svg]:h-[19px] [&>svg]:w-[19px] ${
        active
          ? "bg-white/[0.14] text-white"
          : "text-white/90 hover:bg-white/[0.1] hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}
