import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Play } from "lucide-react";
import { useT } from "@/lib/i18n";
import { ProgressBar } from "./feedback";
import { SectionHeader } from "./page";

type CardBase = {
  title: string;
  /** Grey line under the title, for example "2024 · Movie" or "S1 · E3". */
  subtitle?: ReactNode;
  image?: string | null;
  onOpen: () => void;
  onContextMenu?: (e: MouseEvent<HTMLElement>) => void;
  /** Overlay in the top-left corner (badges). */
  topLeft?: ReactNode;
  /** Overlay in the top-right corner (rating, menu). */
  topRight?: ReactNode;
  className?: string;
  /** Passed to the clickable element, so a shared-element open can measure it. */
  mediaRef?: (el: HTMLDivElement | null) => void;
};

function activate(e: KeyboardEvent, fn: () => void) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fn();
  }
}

/** The fallback shown when artwork is missing or fails: the title on a dark tile. */
function Placeholder({ title }: { title: string }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-raised p-3 text-center text-[12.5px] font-medium leading-4 text-ink-muted">
      <span className="line-clamp-3">{title}</span>
    </div>
  );
}

function Art({ src, title }: { src?: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);
  if (!src || failed) return <Placeholder title={title} />;
  return (
    <>
      {!loaded && <div aria-hidden className="studio-skeleton absolute inset-0" />}
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[var(--studio-dur-base)] ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
      />
    </>
  );
}

/**
 * A 2:3 poster with the title and a grey line under it. Lifts and shows a play button on
 * hover. Width comes from the parent (grid cell or `className`).
 */
export function PosterCard({
  title,
  subtitle,
  image,
  onOpen,
  onContextMenu,
  topLeft,
  topRight,
  progress,
  showTitle = true,
  className = "",
  mediaRef,
}: CardBase & {
  /** 0 to 1. Draws the thin line along the bottom of the art. */
  progress?: number;
  showTitle?: boolean;
}) {
  return (
    <div className={`studio-card group min-w-0 ${className}`} data-tv-nav-cell="">
      <div
        ref={mediaRef}
        role="button"
        tabIndex={0}
        aria-label={title}
        onClick={onOpen}
        onKeyDown={(e) => activate(e, onOpen)}
        onContextMenu={onContextMenu}
        className="studio-card-media relative aspect-[2/3] w-full cursor-pointer overflow-hidden rounded-[var(--studio-radius-md)] bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        <Art src={image} title={title} />
        {topLeft && <div className="absolute start-2 top-2 flex gap-1">{topLeft}</div>}
        {topRight && <div className="absolute end-2 top-2 flex gap-1">{topRight}</div>}
        {progress != null && progress > 0 && (
          <ProgressBar value={progress} className="absolute inset-x-0 bottom-0" />
        )}
      </div>
      {showTitle && (
        <div className="mt-2 min-w-0 px-0.5">
          <div className="truncate text-[13px] font-medium leading-5 text-ink">{title}</div>
          {subtitle && (
            <div className="truncate text-[12px] leading-4 text-ink-muted">{subtitle}</div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A 16:9 card for continue watching and episodes: art with a dark "12 min left" pill, a thin
 * progress line, and the title plus a grey line under it.
 */
export function LandscapeCard({
  title,
  subtitle,
  image,
  onOpen,
  onContextMenu,
  topLeft,
  topRight,
  progress,
  timeLeft,
  logo,
  className = "",
  mediaRef,
}: CardBase & {
  /** 0 to 1. */
  progress?: number;
  /** Already formatted, for example t("{n} min left", { n }). */
  timeLeft?: ReactNode;
  /** A title logo drawn over the art instead of nothing. */
  logo?: string | null;
}) {
  const t = useT();
  return (
    <div className={`studio-card group min-w-0 ${className}`} data-tv-nav-cell="">
      <div
        ref={mediaRef}
        role="button"
        tabIndex={0}
        aria-label={title}
        onClick={onOpen}
        onKeyDown={(e) => activate(e, onOpen)}
        onContextMenu={onContextMenu}
        className="studio-card-media relative aspect-video w-full cursor-pointer overflow-hidden rounded-[var(--studio-radius-md)] bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        <Art src={image} title={title} />
        {logo && (
          <img
            src={logo}
            alt=""
            draggable={false}
            className="absolute bottom-3 start-3 max-h-[34%] max-w-[55%] object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]"
          />
        )}
        <span
          aria-hidden
          className="studio-card-play absolute inset-0 grid place-items-center bg-black/25"
        >
          <span className="grid h-10 w-10 place-items-center rounded-full bg-[var(--studio-primary-bg)] text-[var(--studio-primary-ink)] shadow-[var(--studio-shadow-card)]">
            <Play size={16} strokeWidth={0} fill="currentColor" className="ms-0.5" />
          </span>
        </span>
        {topLeft && <div className="absolute start-2 top-2 flex gap-1">{topLeft}</div>}
        {topRight && <div className="absolute end-2 top-2 flex gap-1">{topRight}</div>}
        {timeLeft && (
          <span className="absolute bottom-2.5 end-2.5 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white backdrop-blur-sm">
            {timeLeft}
          </span>
        )}
        {progress != null && progress > 0 && (
          <ProgressBar
            value={progress}
            label={t("Progress")}
            className="absolute inset-x-0 bottom-0"
          />
        )}
      </div>
      <div className="mt-2.5 min-w-0 px-0.5">
        <div className="truncate text-[13.5px] font-medium leading-5 text-ink">{title}</div>
        {subtitle && (
          <div className="truncate text-[12px] leading-4 text-ink-muted">{subtitle}</div>
        )}
      </div>
    </div>
  );
}

/**
 * A titled horizontal row with ‹ › arrows in the header. Children are the cards; give each a
 * fixed width with `itemClassName` (for example "w-[300px]" for landscape cards).
 */
export function MediaRow({
  title,
  subtitle,
  action,
  itemClassName = "w-[160px]",
  className = "",
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  itemClassName?: string;
  className?: string;
  children: ReactNode[];
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const update = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    setEdges({ start: pos > 2, end: pos < max - 2 });
  }, []);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [update, children.length]);
  const page = (dir: -1 | 1) => {
    const el = scroller.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: (rtl ? -dir : dir) * el.clientWidth * 0.85, behavior: "smooth" });
  };
  if (children.length === 0) return null;
  return (
    <section className={`mb-[var(--studio-row-gap)] ${className}`}>
      <div className="px-[var(--studio-page-x)]">
        <SectionHeader
          title={title}
          subtitle={subtitle}
          action={action}
          onPrev={() => page(-1)}
          onNext={() => page(1)}
          canPrev={edges.start}
          canNext={edges.end}
        />
      </div>
      <div
        ref={scroller}
        data-tv-nav-zone=""
        className="flex gap-[var(--studio-card-gap)] overflow-x-auto scroll-smooth px-[var(--studio-page-x)] pb-2 [scrollbar-width:none] motion-reduce:scroll-auto"
        style={{ scrollPaddingInline: "var(--studio-page-x)" }}
      >
        {children.map((child, i) => (
          <div key={i} className={`shrink-0 ${itemClassName}`}>
            {child}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Placeholders shaped like a MediaRow while it loads. */
export function MediaRowSkeleton({
  count = 6,
  landscape = false,
  itemClassName,
}: {
  count?: number;
  landscape?: boolean;
  itemClassName?: string;
}) {
  return (
    <div aria-hidden className="mb-[var(--studio-row-gap)] px-[var(--studio-page-x)]">
      <div className="studio-skeleton mb-4 h-5 w-44 rounded-[var(--studio-radius-sm)]" />
      <div className="flex gap-[var(--studio-card-gap)] overflow-hidden">
        {Array.from({ length: count }, (_, i) => (
          <div
            key={i}
            className={`shrink-0 ${itemClassName ?? (landscape ? "w-[300px]" : "w-[160px]")}`}
          >
            <div
              className={`studio-skeleton rounded-[var(--studio-radius-md)] ${
                landscape ? "aspect-video" : "aspect-[2/3]"
              }`}
              style={{ animationDelay: `${i * 80}ms` }}
            />
            <div className="studio-skeleton mt-2.5 h-3 w-3/4 rounded-[var(--studio-radius-sm)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A responsive poster grid with Studio spacing. */
export function PosterGrid({
  children,
  min = 150,
  className = "",
}: {
  children: ReactNode;
  /** Smallest column width in pixels. */
  min?: number;
  className?: string;
}) {
  return (
    <div
      data-tv-nav-zone=""
      className={`grid gap-x-[var(--studio-card-gap)] gap-y-6 ${className}`}
      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))` }}
    >
      {children}
    </div>
  );
}
