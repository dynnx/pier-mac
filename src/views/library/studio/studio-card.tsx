import { Bookmark, Check, MoreVertical, Play, Trash2 } from "lucide-react";
import { useState, type MutableRefObject } from "react";
import { Poster } from "@/components/poster";
import { RatingBadge } from "@/components/studio";
import type { Meta } from "@/lib/cinemeta";
import { useContextMenuActions, type ContextMenuTarget } from "@/lib/context-menu";
import { useT } from "@/lib/i18n";
import { isMovieWatchedLocal, useMovieWatchedIds } from "@/lib/movie-watched";
import { isWatchedFlagged, useWatchedFlagIds } from "@/lib/watched-flag";

/** Hover controls on a poster tile fade in together. */
const HOVER_REVEAL =
  "opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none";

/** "2022, Show": the year and kind under a Studio poster, as in the reference grid. */
export function useMetaLine() {
  const t = useT();
  return (meta: Meta): string => {
    const year = /\d{4}/.exec(meta.releaseInfo ?? "")?.[0];
    const kind = meta.type === "movie" ? t("Movie") : meta.type === "series" ? t("Show") : "";
    return [year, kind].filter(Boolean).join(", ");
  };
}

export function ratingOf(meta: Meta): number | null {
  const value = Number.parseFloat(String(meta.imdbRating ?? ""));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * The Studio look of a library card. The caller keeps every behaviour (hydration, context menu,
 * remove); this only draws the poster tile or the compact list row.
 */
export function StudioWatchlistCardBody({
  layout,
  display,
  fallbackName,
  posterSrc,
  onPosterError,
  inList,
  open,
  cardRef,
  contextRef,
  titleContextRef,
  onRemove,
  removeLabel,
  removeOpensDialog,
  menuTarget,
}: {
  layout: "grid" | "row";
  display: Meta;
  fallbackName: string;
  posterSrc: string | undefined;
  onPosterError: () => void;
  inList: boolean;
  open: () => void;
  cardRef: MutableRefObject<HTMLDivElement | null>;
  contextRef: (node: HTMLDivElement | null) => void;
  titleContextRef: (node: HTMLButtonElement | null) => void;
  onRemove?: () => void;
  removeLabel?: string;
  removeOpensDialog?: boolean;
  /** The card's context menu, opened from the ⋮ button on a poster tile. */
  menuTarget?: () => ContextMenuTarget;
}) {
  const t = useT();
  const metaLine = useMetaLine();
  const menu = useContextMenuActions();
  // Subscribed so the mark follows watched changes made anywhere.
  useMovieWatchedIds();
  useWatchedFlagIds();
  const watched =
    display.type === "movie" ? isMovieWatchedLocal(display.id) : isWatchedFlagged(display.id);
  const [confirm, setConfirm] = useState(false);
  const name = display.name || fallbackName;
  const line = metaLine(display);
  const rating = ratingOf(display);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open();
    }
  };
  const remove = onRemove && (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (confirm || removeOpensDialog) {
          onRemove();
          setConfirm(false);
        } else {
          setConfirm(true);
        }
      }}
      aria-label={
        removeLabel ?? (confirm ? t("Confirm remove from library") : t("Remove from library"))
      }
      className={`flex h-7 shrink-0 items-center justify-center gap-1 rounded-full text-white transition-[opacity,background-color] duration-150 ${
        confirm
          ? "bg-danger px-2.5 text-[11px] font-semibold opacity-100"
          : "w-7 bg-black/60 opacity-0 backdrop-blur-sm hover:bg-black/80 focus-visible:opacity-100 group-hover:opacity-100"
      }`}
    >
      <Trash2 size={12} strokeWidth={2.2} aria-hidden />
      {confirm && t("Remove")}
    </button>
  );

  if (layout === "row") {
    return (
      <div
        ref={(element) => {
          cardRef.current = element;
        }}
        data-tv-nav-cell=""
        onMouseLeave={() => setConfirm(false)}
        className="group flex h-16 items-center gap-3.5 rounded-[var(--studio-radius-md)] px-2 transition-colors duration-150 hover:bg-[var(--studio-hover)]"
      >
        <div
          ref={contextRef}
          role="button"
          tabIndex={0}
          aria-label={name}
          onClick={open}
          onKeyDown={onKey}
          className="relative h-12 w-8 shrink-0 cursor-pointer overflow-hidden rounded-[var(--studio-radius-xs)] bg-elevated outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <Poster
            src={posterSrc}
            seed={display.id}
            className="h-full w-full !rounded-none"
            onError={onPosterError}
          />
        </div>
        <button
          ref={titleContextRef}
          type="button"
          onClick={open}
          className="flex min-w-0 flex-1 flex-col items-start text-start"
        >
          <span className="w-full truncate text-[13.5px] font-medium leading-5 text-ink">
            {name}
          </span>
          {line && (
            <span className="w-full truncate text-[12px] leading-4 text-ink-muted">{line}</span>
          )}
        </button>
        {inList && (
          <Bookmark
            size={13}
            strokeWidth={2.4}
            fill="currentColor"
            aria-label={t("In your watchlist")}
            className="shrink-0 text-ink-muted"
          />
        )}
        {rating != null && (
          <span className="w-12 shrink-0 text-end text-[12px] tabular-nums text-ink-muted">
            ★ {rating.toFixed(1)}
          </span>
        )}
        {remove}
      </div>
    );
  }

  return (
    <div
      ref={(element) => {
        cardRef.current = element;
      }}
      data-tv-nav-cell=""
      onMouseLeave={() => setConfirm(false)}
      className="studio-card group relative min-w-0 text-start"
    >
      <div
        ref={contextRef}
        role="button"
        tabIndex={0}
        aria-label={name}
        onClick={open}
        onKeyDown={onKey}
        className="studio-card-media relative aspect-[2/3] w-full cursor-pointer overflow-hidden rounded-[var(--studio-radius-md)] bg-elevated outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        <Poster
          src={posterSrc}
          seed={display.id}
          className="h-full w-full !rounded-none"
          onError={onPosterError}
        />
        <span
          aria-hidden
          className="studio-card-play pointer-events-none absolute inset-0 grid place-items-center bg-black/15"
        >
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--studio-primary-bg)] text-[var(--studio-primary-ink)] shadow-[var(--studio-shadow-card)]">
            <Play size={17} strokeWidth={0} fill="currentColor" className="ms-0.5" />
          </span>
        </span>
        <span
          role={watched ? "img" : undefined}
          aria-label={watched ? t("Watched") : undefined}
          aria-hidden={watched ? undefined : true}
          title={watched ? t("Watched") : undefined}
          className={`pointer-events-none absolute start-2 top-2 grid h-5 w-5 place-items-center rounded-full ${
            watched
              ? "bg-white text-black"
              : `border-[1.5px] border-white/85 bg-black/20 backdrop-blur-sm ${HOVER_REVEAL}`
          }`}
        >
          {watched && <Check size={11} strokeWidth={3} aria-hidden />}
        </span>
        {inList && (
          <span
            title={t("In your watchlist")}
            className="absolute bottom-2 start-2 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white backdrop-blur-sm"
          >
            <Bookmark size={11} strokeWidth={2.6} fill="currentColor" aria-hidden />
          </span>
        )}
        {(remove || menuTarget) && (
          <div className="absolute end-2 top-2 flex items-center gap-1.5">
            {remove}
            {menuTarget && (
              <button
                type="button"
                aria-label={t("More options")}
                aria-haspopup="menu"
                onClick={(e) => {
                  e.stopPropagation();
                  const r = e.currentTarget.getBoundingClientRect();
                  menu.openAt({ x: r.left, y: r.bottom + 4 }, menuTarget());
                }}
                onKeyDown={(e) => e.stopPropagation()}
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-full bg-black/60 text-white backdrop-blur-sm hover:bg-black/80 ${HOVER_REVEAL}`}
              >
                <MoreVertical size={14} strokeWidth={2.2} aria-hidden />
              </button>
            )}
          </div>
        )}
        {rating != null && <RatingBadge value={rating} className="absolute bottom-2 end-2" />}
      </div>
      <button
        ref={titleContextRef}
        type="button"
        onClick={open}
        className="mt-2.5 block w-full min-w-0 px-0.5 text-start"
      >
        <span className="block truncate text-[13px] font-medium leading-5 text-ink">{name}</span>
        {line && (
          <span className="block truncate text-[12px] leading-4 text-ink-muted">{line}</span>
        )}
      </button>
    </div>
  );
}
