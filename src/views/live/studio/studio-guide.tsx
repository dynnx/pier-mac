import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { History, Loader2 } from "lucide-react";
import { useT, useUiLanguage } from "@/lib/i18n";
import { computeTvgIdCounts, epgProgramsForChannel } from "@/lib/iptv/epg-resolver";
import { useEpgMapVersion } from "@/lib/iptv/epg-map";
import { channelHasCatchup } from "@/lib/iptv/catchup";
import type { EpgIndex, EpgProgram, IptvChannel } from "@/lib/iptv/types";
import { useLazyVisible } from "../hooks/use-lazy-visible";
import { ChannelTile } from "./channel-tile";

const COL_PX = 232;
const ROW_PX = 64;
const RULER_PX = 40;
const SLOT_MS = 30 * 60_000;

/** The first moment of the day `ms` falls in, local time. */
export function dayStart(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function dayLabel(
  ms: number,
  nowMs: number,
  locale: string,
  t: (key: string) => string,
): string {
  const diff = Math.round((dayStart(ms) - dayStart(nowMs)) / 86_400_000);
  if (diff === 0) return t("Today");
  if (diff === 1) return t("Tomorrow");
  if (diff === -1) return t("Yesterday");
  return new Intl.DateTimeFormat(locale, { weekday: "long" }).format(new Date(ms));
}

/**
 * The Studio TV guide: a time ruler that stays under the top bar, a white line at the current
 * time, and one row per channel with its logo tile, name, number and program blocks. The window
 * is paged with the time picker instead of scrolled sideways, so the page scrolls as one.
 */
export function StudioGuide({
  channels,
  numbers,
  epg,
  epgLoading,
  epgConfigured,
  epgError,
  nowMs,
  windowStart,
  spanMinutes,
  scrollRootRef,
  resetKey,
  currentChannelId,
  onOpenChannel,
  onPlay,
  onPlayCatchup,
}: {
  channels: IptvChannel[];
  numbers: ReadonlyMap<string, string>;
  epg: EpgIndex | null;
  epgLoading: boolean;
  epgConfigured: boolean;
  epgError: string | null;
  nowMs: number;
  windowStart: number;
  spanMinutes: number;
  scrollRootRef: RefObject<HTMLElement | null>;
  resetKey: string;
  currentChannelId?: string | null;
  onOpenChannel: (ch: IptvChannel) => void;
  onPlay: (ch: IptvChannel) => void;
  onPlayCatchup: (ch: IptvChannel, program: EpgProgram) => void;
}) {
  const t = useT();
  const locale = useUiLanguage();
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { visible, sentinelRef, hasMore } = useLazyVisible(channels, resetKey, scrollRootRef);
  const tvgIdCounts = useMemo(() => computeTvgIdCounts(channels), [channels]);
  const epgMapVersion = useEpgMapVersion();
  const programsByChannel = useMemo(() => {
    const m = new Map<string, EpgProgram[]>();
    for (const ch of visible) m.set(ch.id, epgProgramsForChannel(ch, epg, tvgIdCounts) ?? []);
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, epg, tvgIdCounts, epgMapVersion]);

  const spanMs = spanMinutes * 60_000;
  const windowEnd = windowStart + spanMs;
  const trackPx = Math.max(0, width - COL_PX);
  const pxPerMs = trackPx / spanMs;
  const timeFmt = useMemo(
    () => new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }),
    [locale],
  );

  const ticks = useMemo(() => {
    const out: number[] = [];
    const first = Math.ceil(windowStart / SLOT_MS) * SLOT_MS;
    for (let ms = first; ms < windowEnd; ms += SLOT_MS) out.push(ms);
    return out;
  }, [windowStart, windowEnd]);

  const showNow = nowMs >= windowStart && nowMs < windowEnd && trackPx > 0;
  const nowX = (nowMs - windowStart) * pxPerMs;
  const guideMissing = !epg;

  return (
    <div ref={boxRef} dir="ltr" className="relative" role="grid" aria-label={t("Guide")}>
      <div
        className="sticky z-20 flex bg-canvas"
        style={{ top: "var(--studio-bar-h)", height: RULER_PX }}
      >
        <div
          className="flex shrink-0 items-center text-[13px] font-medium text-ink"
          style={{ width: COL_PX }}
        >
          {dayLabel(windowStart, nowMs, locale, t)}
        </div>
        <div className="relative min-w-0 flex-1 overflow-hidden border-b border-edge">
          {ticks.map((ms) => {
            const hour = new Date(ms).getMinutes() === 0;
            const x = (ms - windowStart) * pxPerMs;
            return (
              <span
                key={ms}
                className={`absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[12px] tabular-nums ${
                  hour ? "font-semibold text-ink" : "text-ink-muted"
                }`}
                style={{ left: x + 6 }}
              >
                {timeFmt.format(new Date(ms))}
              </span>
            );
          })}
          {showNow && (
            <span
              aria-hidden
              className="absolute top-1/2 z-[2] -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-canvas"
              style={{ left: nowX }}
            >
              {timeFmt.format(new Date(nowMs))}
            </span>
          )}
        </div>
      </div>

      <div className="studio-stagger relative">
        {showNow && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 z-10 w-px bg-ink/90"
            style={{ left: COL_PX + nowX }}
          />
        )}
        {visible.map((ch, i) => {
          const programs = programsByChannel.get(ch.id) ?? [];
          const inWindow = programs.filter((p) => p.endMs > windowStart && p.startMs < windowEnd);
          const catchup = channelHasCatchup(ch);
          return (
            <div
              key={ch.id}
              role="row"
              data-scroll-anchor={`channel-${ch.id}`}
              className="flex border-b border-edge/60"
              style={{
                height: ROW_PX,
                contentVisibility: "auto",
                containIntrinsicSize: `${ROW_PX}px`,
              }}
            >
              <button
                type="button"
                role="rowheader"
                data-tv-nav-cell=""
                onClick={() => onOpenChannel(ch)}
                className={`group flex shrink-0 items-center gap-3 rounded-[var(--studio-radius-md)] pe-3 text-start transition-colors duration-150 hover:bg-[var(--studio-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 ${
                  ch.id === currentChannelId ? "bg-[var(--studio-hover)]" : ""
                }`}
                style={{ width: COL_PX }}
              >
                <ChannelTile channel={ch} size="sm" />
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate text-[13px] font-medium text-ink">
                    {ch.name}
                  </span>
                  <span className="block text-[11.5px] tabular-nums text-ink-subtle">
                    {numbers.get(ch.id) ?? String(i + 1)}
                  </span>
                </span>
              </button>
              <div className="relative min-w-0 flex-1 overflow-hidden">
                {inWindow.length === 0 ? (
                  epgLoading && !epg ? (
                    <div className="studio-skeleton absolute inset-x-1 inset-y-[7px] rounded-[var(--studio-radius-sm)]" />
                  ) : (
                    <button
                      type="button"
                      data-tv-nav-cell=""
                      onClick={() => onPlay(ch)}
                      className="absolute inset-x-1 inset-y-[7px] flex items-center rounded-[var(--studio-radius-sm)] bg-surface px-3 text-start text-[12.5px] text-ink-subtle transition-colors duration-150 hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
                    >
                      {t("No program information")}
                    </button>
                  )
                ) : (
                  inWindow.map((p) => {
                    const from = Math.max(p.startMs, windowStart);
                    const to = Math.min(p.endMs, windowEnd);
                    const x = (from - windowStart) * pxPerMs;
                    const w = (to - from) * pxPerMs;
                    if (w < 6) return null;
                    const past = p.endMs <= nowMs;
                    const onAir = p.startMs <= nowMs && p.endMs > nowMs;
                    const replay = past && catchup;
                    const range = `${timeFmt.format(new Date(p.startMs))} – ${timeFmt.format(new Date(p.endMs))}`;
                    return (
                      <button
                        key={`${p.startMs}-${p.endMs}-${p.title}`}
                        type="button"
                        data-tv-nav-cell=""
                        title={`${p.title}\n${range}`}
                        onClick={() => (replay ? onPlayCatchup(ch, p) : onPlay(ch))}
                        className={`absolute inset-y-[7px] flex min-w-0 flex-col justify-center overflow-hidden rounded-[var(--studio-radius-sm)] px-3 text-start transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 ${
                          onAir ? "bg-elevated hover:bg-raised" : "bg-surface hover:bg-elevated"
                        } ${past && !replay ? "opacity-55" : ""}`}
                        style={{ left: x + 2, width: Math.max(0, w - 4) }}
                      >
                        <span
                          dir="auto"
                          className={`flex items-center gap-1.5 truncate text-[12.5px] font-medium ${
                            onAir ? "text-ink" : "text-ink-muted"
                          }`}
                        >
                          {replay && <History size={12} aria-hidden className="shrink-0" />}
                          <span className="truncate">{p.title || t("No program information")}</span>
                        </span>
                        {w > 90 && (
                          <span className="truncate text-[11px] tabular-nums text-ink-subtle">
                            {range}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {hasMore && (
        <div ref={sentinelRef} className="flex h-12 items-center gap-2 text-[12px] text-ink-subtle">
          <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />
          {t("Loading more channels ({shown} of {total})", {
            shown: visible.length.toLocaleString(),
            total: channels.length.toLocaleString(),
          })}
        </div>
      )}
      {guideMissing && channels.length > 0 && (
        <p className="py-3 text-[12.5px] text-ink-subtle">
          {epgError
            ? t("Guide unavailable. Check the EPG source or refresh the playlist.")
            : epgConfigured
              ? t("Loading program listings… channels are ready to play in the meantime.")
              : t("No guide source for this playlist. Add an EPG URL to see program listings.")}
        </p>
      )}
    </div>
  );
}
