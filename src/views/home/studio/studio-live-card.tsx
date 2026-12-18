import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { Play } from "@/components/icons/play-filled";
import { useT, useUiLanguage } from "@/lib/i18n";
import {
  dismissRecentChannel,
  type ChannelStat,
} from "@/lib/iptv/channel-stats";
import { useView } from "@/lib/view";
import { channelInitials, playLiveStat } from "./live-channels";
import { relativeAgo } from "./relative-time";
import "./studio-home.css";

/** A live channel in Continue watching: a dark tile with the channel's mark and a live dot. */
export function StudioLiveCard({ stat }: { stat: ChannelStat }) {
  const t = useT();
  const lang = useUiLanguage();
  const { openPlayer } = useView();
  const [broken, setBroken] = useState(false);
  const ago = useMemo(
    () => relativeAgo(stat.lastAt, lang),
    [stat.lastAt, lang],
  );
  const play = () => playLiveStat(stat, openPlayer);
  return (
    <div className="shm-card group relative w-full min-w-0">
      <button
        type="button"
        data-continue-card-trigger
        onClick={play}
        aria-label={`${t("Watch live")}: ${stat.name}`}
        className="block w-full min-w-0 rounded-[var(--studio-radius-md)] text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      >
        <div className="relative aspect-video overflow-hidden rounded-[var(--studio-radius-md)] bg-elevated">
          <div className="shm-card-media absolute inset-0 bg-gradient-to-br from-raised via-elevated to-surface" />
          <div className="absolute start-3 top-3 grid h-9 min-w-9 place-items-center overflow-hidden rounded-[var(--studio-radius-sm)] px-1 text-[15px] font-semibold text-ink">
            {stat.logo && !broken ? (
              <img
                src={stat.logo}
                alt=""
                draggable={false}
                onError={() => setBroken(true)}
                className="h-9 max-w-[88px] object-contain"
              />
            ) : (
              channelInitials(stat.name)
            )}
          </div>
          <span className="absolute bottom-2.5 start-3 flex items-center gap-1.5 text-[12px] font-medium text-ink">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden />
            {t("Live")}
          </span>
        </div>
      </button>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex aspect-video items-center justify-center">
        <span className="shm-card-play grid h-11 w-11 place-items-center rounded-full bg-black/45 text-white ring-1 ring-white/20 backdrop-blur-md">
          <Play size={18} className="ms-0.5" />
        </span>
      </div>
      <button
        type="button"
        tabIndex={-1}
        data-tv-skip="true"
        onClick={() => dismissRecentChannel(stat.id)}
        aria-label={t("Remove from Continue Watching")}
        title={t("Remove from Continue Watching")}
        className="shm-card-dismiss absolute end-2 top-2 z-10 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white/85 backdrop-blur-sm hover:bg-black/80 hover:text-white"
      >
        <X size={14} strokeWidth={2.4} />
      </button>
      <div className="mt-3 min-w-0">
        <span className="block truncate text-[13px] font-medium leading-5 text-ink">
          {stat.name}
        </span>
        <span className="block truncate text-[12.5px] leading-5 text-ink-muted">
          {t("studioHome.liveWatched", { ago })}
        </span>
      </div>
    </div>
  );
}
