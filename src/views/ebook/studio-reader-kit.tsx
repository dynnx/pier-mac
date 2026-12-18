import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, SkipBack, SkipForward, X } from "lucide-react";
import { Tooltip, type TabItem } from "@/components/studio";
import { useT } from "@/lib/i18n";
import "./studio-reader.css";

/**
 * Studio reader chrome, shared by the eBook and manga readers: a thin top bar with back, title
 * and icons over a dark gradient, a bottom bar with a white progress slider, a right-side panel
 * with pill tabs, and the Flow popover of settings rows.
 */

const ICON = 18;

export function StudioReaderIcon({
  label,
  icon,
  onClick,
  active = false,
  disabled = false,
  shortcut,
  pressed,
  buttonRef,
  anchor = false,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  shortcut?: string;
  pressed?: boolean;
  buttonRef?: React.Ref<HTMLButtonElement>;
  /** Marks the button that opens a popover, so a click on it toggles instead of reopening. */
  anchor?: boolean;
}) {
  return (
    <Tooltip label={label} side="bottom" shortcut={shortcut}>
      <button
        ref={buttonRef}
        type="button"
        data-tv-nav-cell
        data-studio-reader-anchor={anchor || undefined}
        aria-label={label}
        aria-pressed={pressed}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.stopPropagation();
          onClick();
        }}
        className={`grid h-9 w-9 place-items-center rounded-full transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-95 disabled:pointer-events-none disabled:opacity-35 ${
          active ? "bg-white/15 text-white" : "text-white/80 hover:bg-white/10 hover:text-white"
        }`}
      >
        {icon}
      </button>
    </Tooltip>
  );
}

export function StudioReaderTopBar({
  visible,
  title,
  subtitle,
  backLabel,
  onBack,
  actions,
  center,
}: {
  visible: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  backLabel: string;
  onBack: () => void;
  actions: ReactNode;
  /** Replaces the plain title, for example the manga chapter menu. */
  center?: ReactNode;
}) {
  return (
    <header
      data-tauri-drag-region
      data-tv-nav-zone="reader-top"
      data-hidden={visible ? undefined : ""}
      aria-hidden={visible ? undefined : true}
      inert={visible ? undefined : true}
      onClick={(event) => event.stopPropagation()}
      className="studio-reader-chrome absolute inset-x-0 top-0 z-30 flex h-[calc(var(--studio-bar-h,44px)+48px)] items-start gap-2 bg-[linear-gradient(to_bottom,rgba(0,0,0,0.72),rgba(0,0,0,0.38)_55%,transparent)] px-3 pt-[var(--studio-bar-h,44px)] text-white"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <StudioReaderIcon label={backLabel} icon={<ArrowLeft size={ICON} />} onClick={onBack} />
        {center ?? (
          <div className="min-w-0" data-tauri-drag-region>
            <div className="truncate text-[13px] font-medium text-white/75" data-tauri-drag-region>
              {title}
            </div>
            {subtitle && (
              <div className="truncate text-[11px] text-white/45" data-tauri-drag-region>
                {subtitle}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">{actions}</div>
    </header>
  );
}

export function StudioReaderSlider({
  value,
  max,
  onChange,
  label,
  dir,
  disabled = false,
  step = 1,
  min = 0,
  onCommit,
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
  dir?: "ltr" | "rtl";
  disabled?: boolean;
  step?: number;
  min?: number;
  /** Runs on release, for sliders that seek only once. */
  onCommit?: (value: number) => void;
}) {
  const span = Math.max(0, max - min);
  const fill = span > 0 ? ((Math.min(max, Math.max(min, value)) - min) / span) * 100 : 0;
  return (
    <input
      type="range"
      dir={dir}
      aria-label={label}
      className="studio-reader-range"
      min={min}
      max={Math.max(min, max)}
      step={step}
      value={Math.min(max, Math.max(min, value))}
      disabled={disabled || span <= 0}
      style={{ "--fill": `${fill}%` } as CSSProperties}
      onChange={(event) => onChange(Number(event.currentTarget.value))}
      onPointerUp={(event) => onCommit?.(Number(event.currentTarget.value))}
      onKeyUp={(event) => onCommit?.(Number(event.currentTarget.value))}
      onClick={(event) => event.stopPropagation()}
    />
  );
}

export function StudioReaderBottomBar({
  visible,
  onPrev,
  onNext,
  prevDisabled,
  nextDisabled,
  prevLabel,
  nextLabel,
  slider,
  label,
  start,
  end,
  panelOpen = false,
}: {
  visible: boolean;
  onPrev: () => void;
  onNext: () => void;
  prevDisabled: boolean;
  nextDisabled: boolean;
  prevLabel: string;
  nextLabel: string;
  slider: ReactNode;
  /** The small centered progress text under the slider, for example "42%". */
  label: ReactNode;
  /** Extra controls after the previous-chapter button. */
  start?: ReactNode;
  /** Extra controls before the next-chapter button. */
  end?: ReactNode;
  /** Moves the controls out from under the side panel while it is open. */
  panelOpen?: boolean;
}) {
  return (
    <footer
      data-tv-nav-zone="reader-bottom"
      data-hidden={visible ? undefined : ""}
      aria-hidden={visible ? undefined : true}
      inert={visible ? undefined : true}
      onClick={(event) => event.stopPropagation()}
      className="studio-reader-chrome absolute inset-x-0 bottom-0 z-30 bg-[linear-gradient(to_top,rgba(0,0,0,0.78),rgba(0,0,0,0.4)_60%,transparent)] px-3 pt-8 text-white"
      // The music bar floats over the reader, so the controls sit above it.
      style={{ paddingBottom: "calc(0.625rem + var(--harbor-music-dock, 0px))" }}
    >
      <div className={`flex items-center gap-2 ${panelOpen ? "min-[900px]:pe-[380px]" : ""}`}>
        <StudioReaderIcon
          label={prevLabel}
          icon={<SkipBack size={ICON} />}
          onClick={onPrev}
          disabled={prevDisabled}
        />
        {start}
        <div className="flex min-w-0 flex-1 flex-col items-stretch px-1">
          {slider}
          <div className="mt-0.5 text-center text-[11px] tabular-nums text-white/60">{label}</div>
        </div>
        {end}
        <StudioReaderIcon
          label={nextLabel}
          icon={<SkipForward size={ICON} />}
          onClick={onNext}
          disabled={nextDisabled}
        />
      </div>
    </footer>
  );
}

/** Escape closes, and a click outside the element closes when `outside` is set. */
function useDismiss(
  open: boolean,
  onClose: () => void,
  ref: React.RefObject<HTMLElement | null>,
  outside: boolean,
) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close.current();
    };
    const onDown = (event: PointerEvent) => {
      const node = ref.current;
      const target = event.target as Node | null;
      if (!node || !target || node.contains(target)) return;
      if ((target as Element).closest?.("[data-studio-reader-anchor]")) return;
      // Dropdown menus render in a portal; a click there belongs to the popover.
      if ((target as Element).closest?.("[role='listbox'], [role='menu'], [role='option']")) return;
      close.current();
    };
    window.addEventListener("keydown", onKey, true);
    if (outside) window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, [open, outside, ref]);
}

export function StudioReaderPanel<T extends string>({
  open,
  onClose,
  title,
  tabs,
  tab,
  onTab,
  children,
  style,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  tabs: TabItem<T>[];
  tab: T;
  onTab: (tab: T) => void;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const t = useT();
  const ref = useRef<HTMLElement>(null);
  useDismiss(open, onClose, ref, false);
  if (!open) return null;
  return (
    <aside
      ref={ref}
      data-tv-nav-zone="reader-panel"
      aria-label={title}
      onClick={(event) => event.stopPropagation()}
      onMouseUp={(event) => event.stopPropagation()}
      style={style}
      className="studio-anim-fade-in absolute inset-y-0 end-0 z-40 flex w-[min(380px,100vw)] flex-col border-s border-edge bg-surface text-ink shadow-[0_0_60px_-20px_rgba(0,0,0,0.8)]"
    >
      <div className="flex items-center justify-between px-5 pb-3 pt-4">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
        <Tooltip label={t("Close panel")} side="bottom">
          <button
            type="button"
            data-tv-nav-cell
            aria-label={t("Close panel")}
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-raised hover:text-ink"
          >
            <X size={17} />
          </button>
        </Tooltip>
      </div>
      <div className="px-5 pb-3">
        <FlowTrack options={tabs} value={tab} onChange={onTab} label={title} />
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3"
        style={{ paddingBottom: "calc(1.5rem + var(--harbor-music-dock, 0px))" }}
      >
        {children}
      </div>
    </aside>
  );
}

/** A row in a panel list: chapter, search result, bookmark or note. */
export function StudioReaderRow({
  active = false,
  onClick,
  children,
  trailing,
  title,
}: {
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
  trailing?: ReactNode;
  title?: string;
}) {
  return (
    <div
      className={`group flex items-center gap-1 rounded-lg transition-colors duration-150 ${
        active ? "bg-raised text-ink" : "text-ink-muted hover:bg-elevated hover:text-ink"
      }`}
    >
      <button
        type="button"
        data-tv-nav-cell
        title={title}
        data-current-chapter={active || undefined}
        aria-current={active ? "true" : undefined}
        onClick={onClick}
        className="min-w-0 flex-1 px-3 py-2 text-start text-[14px] leading-snug"
      >
        {children}
      </button>
      {trailing}
    </div>
  );
}

export function StudioFlowPopover({
  open,
  onClose,
  label,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(open, onClose, ref, true);
  if (!open) return null;
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      data-tv-nav-zone="reader-flow"
      onClick={(event) => event.stopPropagation()}
      onMouseUp={(event) => event.stopPropagation()}
      className="studio-anim-pop studio-reader-popover absolute end-3 top-14 z-50 flex max-h-[calc(100%-8.5rem-var(--harbor-music-dock,0px))] w-[min(352px,calc(100vw-1.5rem))] flex-col rounded-xl border border-edge bg-surface text-ink shadow-[0_24px_70px_-20px_rgba(0,0,0,0.85)]"
    >
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain p-3.5">
        {children}
      </div>
      {footer && <div className="border-t border-edge p-2.5">{footer}</div>}
    </div>
  );
}

/** Equal-width options in a dark track; the selected one is a white pill that glides. */
export function FlowTrack<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const index = Math.max(
    0,
    options.findIndex((option) => option.id === value),
  );
  const selected = options.some((option) => option.id === value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="relative grid rounded-full bg-elevated p-[3px]"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {selected && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-[3px] start-[3px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.3)] transition-transform duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none rtl:[--flow-dir:-1]"
          style={{
            width: `calc((100% - 6px) / ${options.length})`,
            transform: `translateX(calc(${index * 100}% * var(--flow-dir, 1)))`,
          }}
        />
      )}
      {options.map((option) => {
        const on = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={on}
            data-tv-nav-cell
            disabled={option.disabled}
            onClick={() => onChange(option.id)}
            className={`relative z-[1] flex h-7 min-w-0 items-center justify-center gap-1 truncate rounded-full px-2 text-[12.5px] font-medium transition-colors duration-150 disabled:opacity-35 ${
              on ? "text-[#0f0f0f]" : "text-ink-muted hover:text-ink"
            }`}
          >
            {option.icon}
            <span className="truncate">{option.label}</span>
            {option.count != null && (
              <span className={`text-[11px] ${on ? "text-black/50" : "text-ink-subtle"}`}>
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function FlowRow({
  label,
  value,
  children,
}: {
  label: string;
  value?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 px-0.5">
        <span className="text-[13px] text-ink">{label}</span>
        {value != null && <span className="text-[12px] tabular-nums text-ink-muted">{value}</span>}
      </div>
      {children}
    </div>
  );
}

export function FlowSegment<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: TabItem<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <FlowRow label={label}>
      <FlowTrack options={options} value={value} onChange={onChange} label={label} />
    </FlowRow>
  );
}

export function FlowSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <FlowRow label={label} value={display}>
      <div className="px-0.5">
        <StudioReaderSlider
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={onChange}
          label={label}
        />
      </div>
    </FlowRow>
  );
}

export function FlowToggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const t = useT();
  return (
    <FlowSegment
      label={label}
      value={value ? "on" : "off"}
      options={[
        { id: "on", label: t("On") },
        { id: "off", label: t("Off") },
      ]}
      onChange={(next) => onChange(next === "on")}
    />
  );
}

/** A small titled group inside the Flow popover, for the reader's own extras. */
export function FlowSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3.5 border-t border-edge pt-3.5">
      <h3 className="px-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-subtle">
        {title}
      </h3>
      {children}
    </section>
  );
}

export type StudioReaderKey = { keys: string[]; label: string };

export function StudioReaderKeys({ keys }: { keys: StudioReaderKey[] }) {
  return (
    <ul className="space-y-1">
      {keys.map((entry) => (
        <li
          key={entry.label}
          className="flex items-center justify-between gap-3 rounded-md px-1 py-1 text-[13px] text-ink-muted"
        >
          <span>{entry.label}</span>
          <span className="flex shrink-0 gap-1">
            {entry.keys.map((key) => (
              <kbd
                key={key}
                className="min-w-[22px] rounded-md border border-edge bg-elevated px-1.5 py-0.5 text-center font-sans text-[11.5px] text-ink"
              >
                {key}
              </kbd>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A small pill button for the popover footer and panel actions. */
export function StudioReaderPill({
  children,
  onClick,
  active = false,
  icon,
}: {
  children: ReactNode;
  onClick: () => void;
  active?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      data-tv-nav-cell
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors duration-150 ${
        active
          ? "bg-white text-[#0f0f0f]"
          : "bg-elevated text-ink-muted hover:bg-raised hover:text-ink"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

/** The reader's opening screen: black, a back arrow and a small spinner. */
export function StudioReaderLoading({
  onBack,
  backLabel,
  label,
  error,
}: {
  onBack: () => void;
  backLabel: string;
  label: string;
  error?: ReactNode;
}) {
  return (
    <div className="studio-anim-fade-in fixed inset-0 z-[90] bg-black text-white" role="status">
      {/* The top strip stays free for the window controls and dragging, like the reference. */}
      <div
        className="absolute inset-x-0 top-0 h-[var(--studio-bar-h,44px)]"
        data-tauri-drag-region
      />
      <div className="absolute start-3 top-[var(--studio-bar-h,44px)]">
        <StudioReaderIcon label={backLabel} icon={<ArrowLeft size={ICON} />} onClick={onBack} />
      </div>
      <div className="grid h-full place-items-center" data-tauri-drag-region>
        {error ?? (
          <span
            aria-label={label}
            className="h-4 w-4 animate-spin rounded-full border-[1.5px] border-white/15 border-t-white/80 motion-reduce:animate-none"
          />
        )}
      </div>
    </div>
  );
}
