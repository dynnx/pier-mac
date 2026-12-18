import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export type TabItem<T extends string = string> = {
  id: T;
  label: ReactNode;
  /** A small grey count after the label. */
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
};

/** Measures the selected child so an indicator can glide to it. */
function useIndicator(value: string, count: number) {
  const listRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    // The stylesheet fades the end that has more tabs behind it.
    const edges = () => {
      const at = Math.abs(list.scrollLeft);
      list.toggleAttribute("data-more-before", at > 2);
      list.toggleAttribute("data-more-after", list.scrollWidth - list.clientWidth - at > 2);
    };
    const measure = () => {
      const el = list.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(value)}"]`);
      setBox(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
      // Keep the open tab, and the next one to click, in sight when they don't all fit.
      if (el && list.scrollWidth > list.clientWidth) {
        list.scrollLeft = el.offsetLeft - (list.clientWidth - el.offsetWidth) / 2;
      }
      edges();
    };
    measure();
    list.addEventListener("scroll", edges, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    return () => {
      ro.disconnect();
      list.removeEventListener("scroll", edges);
    };
  }, [value, count]);
  return { listRef, box };
}

/**
 * Text tabs with a white line under the selected one, over a hairline. The line glides between
 * tabs. Used for Episodes · Details · Cast and Transfers · Rules · Profiles.
 */
export function UnderlineTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  trailing,
  className = "",
}: {
  tabs: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Accessible name of the tab list. */
  label?: string;
  /** Right-aligned content on the same line, for example a filter. */
  trailing?: ReactNode;
  className?: string;
}) {
  const { listRef, box } = useIndicator(value, tabs.length);
  return (
    <div className={`flex items-end gap-4 border-b border-edge ${className}`}>
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        data-tv-nav-zone=""
        className="studio-tabs relative flex min-w-0 flex-1 items-end gap-6 overflow-x-auto [scrollbar-width:none]"
      >
        {tabs.map((tab) => {
          const selected = tab.id === value;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              data-tab-id={tab.id}
              aria-selected={selected}
              disabled={tab.disabled}
              onClick={() => onChange(tab.id)}
              className={`studio-tab flex h-10 shrink-0 items-center gap-1.5 text-[13.5px] font-medium transition-colors duration-150 disabled:opacity-40 ${
                selected ? "text-ink" : "text-ink-muted hover:text-ink"
              }`}
            >
              {tab.icon}
              {tab.label}
              {tab.count != null && tab.count > 0 && (
                <span className="studio-tab-count text-[12px] tabular-nums text-ink-subtle">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
        {box && (
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-0 h-[2px] rounded-full bg-ink transition-[transform,width] duration-[var(--studio-dur-base)] ease-[var(--studio-ease)] motion-reduce:transition-none"
            style={{ width: box.width, transform: `translateX(${box.left}px)`, left: 0 }}
          />
        )}
      </div>
      {trailing && <div className="flex shrink-0 items-center gap-2 pb-1.5">{trailing}</div>}
    </div>
  );
}

/**
 * Pills in a dark track; the selected one is a white pill that glides. Used for Watch / Read /
 * Listen, Personal / Server, Active / Completed / All.
 */
export function SegmentedPills<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
  className = "",
}: {
  options: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const { listRef, box } = useIndicator(value, options.length);
  const h = size === "sm" ? "h-7 px-3 text-[12.5px]" : "h-8 px-3.5 text-[13px]";
  return (
    <div
      ref={listRef}
      role="radiogroup"
      aria-label={label}
      data-tv-nav-zone=""
      className={`relative inline-flex items-center gap-0.5 rounded-full bg-elevated p-0.5 ${className}`}
    >
      {box && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0.5 left-0 rounded-full bg-[var(--studio-primary-bg)] transition-[transform,width] duration-[var(--studio-dur-base)] ease-[var(--studio-ease)] motion-reduce:transition-none"
          style={{ width: box.width, transform: `translateX(${box.left}px)` }}
        />
      )}
      {options.map((opt) => {
        const selected = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            data-tab-id={opt.id}
            aria-checked={selected}
            disabled={opt.disabled}
            data-size={size}
            onClick={() => onChange(opt.id)}
            className={`studio-seg relative z-[1] flex shrink-0 items-center gap-1.5 rounded-full font-medium transition-colors duration-150 disabled:opacity-40 ${h} ${
              selected ? "text-[var(--studio-primary-ink)]" : "text-ink-muted hover:text-ink"
            }`}
          >
            {opt.icon}
            {opt.label}
            {opt.count != null && opt.count > 0 && (
              <span
                className={`text-[11.5px] tabular-nums ${selected ? "opacity-60" : "text-ink-subtle"}`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** One rounded filter chip. `selected` fills it white. `menu` adds a chevron. */
export function Chip({
  label,
  icon,
  selected = false,
  menu = false,
  onClick,
  className = "",
}: {
  label: ReactNode;
  icon?: ReactNode;
  selected?: boolean;
  /** Draw a chevron: the chip opens a menu. */
  menu?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={menu ? undefined : selected}
      aria-haspopup={menu ? "menu" : undefined}
      onClick={onClick}
      className={`studio-chip inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 ${
        selected
          ? "bg-[var(--studio-primary-bg)] text-[var(--studio-primary-ink)]"
          : "bg-elevated text-ink-muted hover:bg-raised hover:text-ink"
      } ${className}`}
    >
      {icon}
      {label}
      {menu && <ChevronDown size={14} strokeWidth={2} aria-hidden className="opacity-70" />}
    </button>
  );
}

/**
 * A row of filter chips. Single choice by default; `multiple` toggles each chip on its own.
 */
export function FilterChips<T extends string>({
  chips,
  value,
  onChange,
  multiple = false,
  label,
  className = "",
}: {
  chips: TabItem<T>[];
  value: T[] | T | null;
  onChange: (next: T[] | T | null) => void;
  multiple?: boolean;
  label?: string;
  className?: string;
}) {
  const selected = new Set<T>(Array.isArray(value) ? value : value == null ? [] : [value]);
  const toggle = (id: T) => {
    if (multiple) {
      const next = new Set(selected);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      onChange([...next]);
    } else {
      onChange(selected.has(id) ? null : id);
    }
  };
  return (
    <div
      role="group"
      aria-label={label}
      data-tv-nav-zone=""
      className={`flex items-center gap-2 overflow-x-auto [scrollbar-width:none] ${className}`}
    >
      {chips.map((chip) => (
        <Chip
          key={chip.id}
          label={chip.label}
          icon={chip.icon}
          selected={selected.has(chip.id)}
          onClick={() => toggle(chip.id)}
        />
      ))}
    </div>
  );
}
