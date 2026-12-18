import type { MouseEvent, Ref } from "react";
import { Check, X } from "lucide-react";
import { Play } from "@/components/icons/play-filled";
import { useT } from "@/lib/i18n";
import { MIX_LINE, ProgressLine, TitleFace } from "../mixed/wide-card";
import "./studio-home.css";

/** "S2 E3" becomes "S02E03", the way the Studio cards write it. Anything else is kept. */
export function studioEpisodeCode(sub: string): string {
  const m = /^S(\d+) E(\d+)$/.exec(sub);
  if (!m) return sub;
  return `S${m[1].padStart(2, "0")}E${m[2].padStart(2, "0")}`;
}

export type StudioContinueCardViewProps = {
  cardRef: Ref<HTMLButtonElement>;
  src?: string;
  onImageError: () => void;
  title: string;
  logo?: string;
  /** "S02E03", "Ep 12" or empty. */
  code: string;
  episodeTitle: string | null;
  /** Time left, countdown, "Up Next" … after the episode. Empty hides it. */
  pill: string;
  pillTone: "plain" | "waiting" | "accent";
  externalLogo?: string;
  externalLabel?: string;
  progress: number;
  waiting: boolean;
  watched: boolean;
  newEpisodes: number;
  newEpisodesLabel: string;
  watcher?: { name: string; color: string; avatar?: string | null } | null;
  disabled: boolean;
  dismissDisabled: boolean;
  onChoose: (event: MouseEvent) => void;
  onPlay: (event: MouseEvent) => void;
  onOpenDetails: () => void;
  onDismiss?: (event: MouseEvent) => void;
  onContextMenu: (event: MouseEvent) => void;
};

/**
 * The Continue watching card of the Studio look: 16:9 art with the title's logo on it, a thin
 * progress line along its foot, and one small line below for the episode and the time left.
 * Only the look lives here; ContinueCard keeps every action and its logic.
 */
export function StudioContinueCardView(p: StudioContinueCardViewProps) {
  const t = useT();
  const pillClass =
    p.pillTone === "waiting"
      ? "text-amber-300"
      : p.pillTone === "accent"
        ? "text-accent"
        : "";
  const at = /^S(\d+)E(\d+)$/.exec(p.code);
  const episode = at
    ? t("studioHome.seasonEpisode", { season: Number(at[1]), episode: Number(at[2]) })
    : p.code;
  return (
    <div className="shm-card group relative w-full min-w-0" onContextMenu={p.onContextMenu}>
      <button
        ref={p.cardRef}
        type="button"
        data-continue-card-trigger
        onClick={p.onChoose}
        disabled={p.disabled}
        aria-label={`${t("Choose another source")}: ${p.title}`}
        title={t("Choose another source")}
        className="block w-full min-w-0 rounded-[var(--poster-radius,10px)] text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      >
        <div className="relative aspect-video overflow-hidden rounded-[var(--poster-radius,10px)] bg-elevated">
          <div className="shm-card-media absolute inset-0">
            {p.src ? (
              <img
                key={p.src}
                src={p.src}
                alt=""
                decoding="async"
                draggable={false}
                onError={p.onImageError}
                className="mix-picture absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-raised to-elevated" />
            )}
          </div>
          <TitleFace name={p.title} logo={p.logo} />
          {(p.watched || p.newEpisodes > 0) && (
            <div className="absolute start-2 top-2 flex items-center gap-1.5">
              {p.watched && (
                <span
                  className="grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white backdrop-blur-sm"
                  title={t("Watched on Trakt")}
                >
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
              {p.newEpisodes > 0 && (
                <span
                  className="flex h-6 items-center rounded-full bg-black/60 px-2 text-[11px] font-semibold text-white backdrop-blur-sm"
                  title={p.newEpisodesLabel}
                >
                  +{p.newEpisodes}
                </span>
              )}
            </div>
          )}
          {p.watcher && (
            <span
              className="absolute bottom-3 end-2.5 grid h-6 w-6 place-items-center overflow-hidden rounded-full bg-elevated text-[10.5px] font-bold text-white"
              style={{ boxShadow: `0 0 0 2px ${p.watcher.color}` }}
              title={t("Watched by {name}", { name: p.watcher.name })}
            >
              {p.watcher.avatar ? (
                <img
                  src={p.watcher.avatar}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover"
                />
              ) : (
                (p.watcher.name.trim()[0]?.toUpperCase() ?? "?")
              )}
            </span>
          )}
          {(p.progress > 0 || p.waiting) && (
            <ProgressLine value={p.progress} waiting={p.waiting} />
          )}
        </div>
      </button>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex aspect-video items-center justify-center">
        <button
          type="button"
          tabIndex={-1}
          data-tv-skip="true"
          onClick={p.onPlay}
          disabled={p.disabled}
          aria-label={t("Play {name}", { name: p.title })}
          title={t("Play")}
          className="shm-card-play pointer-events-auto grid h-11 w-11 place-items-center rounded-full bg-black/45 text-white ring-1 ring-white/20 backdrop-blur-md hover:bg-black/60 focus-visible:outline-none"
        >
          <Play size={18} fill="currentColor" className="ms-0.5" />
        </button>
      </div>
      {p.onDismiss && (
        <button
          type="button"
          tabIndex={-1}
          data-tv-skip="true"
          onClick={p.onDismiss}
          disabled={p.dismissDisabled}
          aria-label={t("Remove from Continue Watching")}
          title={t("Remove from Continue Watching")}
          className="shm-card-dismiss absolute end-2 top-2 z-10 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white/85 backdrop-blur-sm hover:bg-black/80 hover:text-white"
        >
          <X size={14} strokeWidth={2.4} />
        </button>
      )}
      <button
        type="button"
        tabIndex={-1}
        data-tv-skip="true"
        onClick={p.onOpenDetails}
        aria-label={`${t("Open details")}: ${p.title}`}
        className="mt-[9px] flex min-h-5 w-full min-w-0 items-center gap-1.5 rounded-sm text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/70"
      >
        {p.externalLogo && (
          <img
            src={p.externalLogo}
            alt=""
            title={p.externalLabel}
            className="h-4 w-4 shrink-0 rounded-sm"
          />
        )}
        <span className={`min-w-0 ${MIX_LINE}`} title={p.episodeTitle ?? undefined}>
          {episode}
          {episode && p.pill && " · "}
          {p.pill && <span className={pillClass}>{p.pill}</span>}
        </span>
      </button>
    </div>
  );
}
