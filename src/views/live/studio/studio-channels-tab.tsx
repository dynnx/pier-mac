import { useMemo, type RefObject } from "react";
import { Loader2, Play, Star } from "lucide-react";
import { staggerStyle } from "@/components/studio";
import { useT } from "@/lib/i18n";
import { computeTvgIdCounts, epgProgramsForChannel } from "@/lib/iptv/epg-resolver";
import type { EpgIndex, IptvChannel } from "@/lib/iptv/types";
import { useLazyVisible } from "../hooks/use-lazy-visible";
import { ChannelTile } from "./channel-tile";

/** Every channel as a card: logo tile, name, number and what is on now. */
export function StudioChannelsTab({
  channels,
  numbers,
  epg,
  nowMs,
  favoriteIds,
  scrollRootRef,
  resetKey,
  onOpenChannel,
  onPlay,
  onToggleFavorite,
}: {
  channels: IptvChannel[];
  numbers: ReadonlyMap<string, string>;
  epg: EpgIndex | null;
  nowMs: number;
  favoriteIds: ReadonlySet<string>;
  scrollRootRef: RefObject<HTMLElement | null>;
  resetKey: string;
  onOpenChannel: (ch: IptvChannel) => void;
  onPlay: (ch: IptvChannel) => void;
  onToggleFavorite: (ch: IptvChannel) => void;
}) {
  const t = useT();
  const { visible, sentinelRef, hasMore } = useLazyVisible(channels, resetKey, scrollRootRef);
  const counts = useMemo(() => computeTvgIdCounts(channels), [channels]);

  return (
    <div className="pb-16">
      <ul className="studio-stagger grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
        {visible.map((ch, i) => {
          const now =
            (epgProgramsForChannel(ch, epg, counts) ?? []).find(
              (p) => p.startMs <= nowMs && p.endMs > nowMs,
            ) ?? null;
          const fav = favoriteIds.has(ch.id);
          return (
            <li key={ch.id} style={staggerStyle(i)}>
              <div className="group relative flex items-center gap-3 rounded-[var(--studio-radius-lg)] bg-surface p-3 transition-colors duration-150 hover:bg-elevated">
                <button
                  type="button"
                  data-tv-nav-cell=""
                  onClick={() => onOpenChannel(ch)}
                  className="absolute inset-0 rounded-[var(--studio-radius-lg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
                  aria-label={ch.name}
                />
                <ChannelTile channel={ch} size="md" className="pointer-events-none" />
                <span className="pointer-events-none min-w-0 flex-1">
                  <span dir="auto" className="block truncate text-[13.5px] font-medium text-ink">
                    {ch.name}
                  </span>
                  <span dir="auto" className="block truncate text-[12px] text-ink-subtle">
                    <span className="tabular-nums">{numbers.get(ch.id) ?? i + 1}</span>
                    {" · "}
                    {now?.title || t("No program information")}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={fav ? t("Remove from favorites") : t("Add to favorites")}
                  aria-pressed={fav}
                  onClick={() => onToggleFavorite(ch)}
                  className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-full transition-[opacity,background-color] hover:bg-[var(--studio-hover)] focus-visible:opacity-100 ${
                    fav ? "text-ink" : "text-ink-muted opacity-0 group-hover:opacity-100"
                  }`}
                >
                  <Star size={15} fill={fav ? "currentColor" : "none"} strokeWidth={fav ? 0 : 2} />
                </button>
                <button
                  type="button"
                  aria-label={t("Watch")}
                  onClick={() => onPlay(ch)}
                  className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--studio-primary-bg)] text-[var(--studio-primary-ink)] opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <Play size={13} fill="currentColor" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {hasMore && (
        <div ref={sentinelRef} className="flex h-12 items-center gap-2 text-[12px] text-ink-subtle">
          <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />
          {t("Loading more channels ({shown} of {total})", {
            shown: visible.length.toLocaleString(),
            total: channels.length.toLocaleString(),
          })}
        </div>
      )}
    </div>
  );
}
