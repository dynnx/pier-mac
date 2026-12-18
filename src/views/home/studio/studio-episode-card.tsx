import { memo, useMemo } from "react";
import { X } from "lucide-react";
import { Play } from "@/components/icons/play-filled";
import { useT, useUiLanguage } from "@/lib/i18n";
import type { NewEpisode } from "@/lib/new-episodes";
import { useView } from "@/lib/view";
import { useEpisodeArt } from "../hooks/use-episode-art";
import { relativeDay } from "./relative-time";
import { MIX_LINE, MIX_NAME } from "../mixed/wide-card";
import "./studio-home.css";

/** A new episode in the Studio look: art, then the show, then the episode and the day it aired. */
export const StudioEpisodeCard = memo(function StudioEpisodeCard({
  ep,
  onDismiss,
}: {
  ep: NewEpisode;
  /** Left out for episodes that are not out yet. */
  onDismiss?: (key: string) => void;
}) {
  const t = useT();
  const lang = useUiLanguage();
  const { openMeta } = useView();
  const { art, onError } = useEpisodeArt(ep);
  const released = useMemo(
    () => (Number.isFinite(ep.released) ? relativeDay(ep.released, lang) : null),
    [ep.released, lang],
  );
  const open = () =>
    openMeta(
      { id: ep.seriesId, type: "series", name: ep.seriesName, poster: ep.poster ?? undefined },
      { episodeHint: { season: ep.season, episode: ep.episode } },
    );
  return (
    <div className="shm-card group relative w-full min-w-0">
      <button
        type="button"
        onClick={open}
        className="block w-full min-w-0 rounded-[var(--poster-radius,10px)] text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      >
        <span className="relative block aspect-video w-full overflow-hidden rounded-[var(--poster-radius,10px)] bg-elevated">
          {art ? (
            <img
              src={art}
              alt=""
              draggable={false}
              loading="lazy"
              onError={onError}
              className="shm-card-media mix-picture h-full w-full select-none object-cover"
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center px-4 text-center text-[14px] font-semibold text-ink-muted">
              {ep.seriesName}
            </span>
          )}
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="shm-card-play grid h-11 w-11 place-items-center rounded-full bg-black/45 text-white ring-1 ring-white/20 backdrop-blur-md">
              <Play size={18} className="ms-0.5" />
            </span>
          </span>
        </span>
        <span className={`mt-[9px] ${MIX_NAME}`}>{ep.seriesName}</span>
        <span className={MIX_LINE} title={ep.title || undefined}>
          {[
            ep.season > 1
              ? t("studioHome.seasonEpisode", { season: ep.season, episode: ep.episode })
              : t("Episode {n}", { n: ep.episode }),
            released,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </button>
      {onDismiss && (
        <button
          type="button"
          data-tv-skip
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            onDismiss(ep.key);
          }}
          aria-label={t("Dismiss")}
          title={t("Dismiss")}
          className="shm-card-dismiss absolute end-2 top-2 z-10 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white backdrop-blur-md hover:bg-black/80"
        >
          <X size={14} strokeWidth={2.4} />
        </button>
      )}
    </div>
  );
});
