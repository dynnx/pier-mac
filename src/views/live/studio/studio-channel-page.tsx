import { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarX2,
  Copy,
  Eye,
  EyeOff,
  History,
  Info,
  Link2,
  MoreHorizontal,
  Play,
  Star,
  Tv,
} from "lucide-react";
import {
  Button,
  EmptyState,
  IconButton,
  MenuItem,
  MenuSeparator,
  Popover,
  ProgressBar,
  staggerStyle,
} from "@/components/studio";
import { useT, useUiLanguage } from "@/lib/i18n";
import { epgProgramsForChannel } from "@/lib/iptv/epg-resolver";
import { useEpgMapVersion } from "@/lib/iptv/epg-map";
import { channelHasCatchup } from "@/lib/iptv/catchup";
import type { EpgIndex, EpgProgram, IptvChannel } from "@/lib/iptv/types";
import { EpgMatchModal } from "../guide/epg-match-modal";
import { ChannelTile } from "./channel-tile";
import { dayStart } from "./studio-guide";

export type ChannelSourceOption = {
  channel: IptvChannel;
  sourceName: string;
};

const QUALITY = /\b(4K|UHD|2160p|FHD|1080[pi]?|HD|720p|SD|480p|HEVC|H\.?265)\b/i;

function qualityOf(name: string): string | null {
  const m = name.match(QUALITY);
  return m ? m[1].toUpperCase() : null;
}

/**
 * One channel: big logo tile, name, number, what is on, Watch / Favorite / Hide / ⋯, today's
 * listings on the left and every list that carries the channel on the right.
 */
export function StudioChannelPage({
  channel,
  number,
  epg,
  tvgIdCounts,
  nowMs,
  favorite,
  hidden,
  sources,
  onBack,
  onWatch,
  onPlayCatchup,
  onToggleFavorite,
  onToggleHidden,
  onDetails,
}: {
  channel: IptvChannel;
  number: string;
  epg: EpgIndex | null;
  tvgIdCounts: ReadonlyMap<string, number>;
  nowMs: number;
  favorite: boolean;
  hidden: boolean;
  sources: ChannelSourceOption[];
  onBack: () => void;
  onWatch: (ch: IptvChannel) => void;
  onPlayCatchup: (ch: IptvChannel, program: EpgProgram) => void;
  onToggleFavorite: () => void;
  onToggleHidden: () => void;
  onDetails: () => void;
}) {
  const t = useT();
  const locale = useUiLanguage();
  const epgMapVersion = useEpgMapVersion();
  const programs = useMemo(
    () => epgProgramsForChannel(channel, epg, tvgIdCounts) ?? [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [channel, epg, tvgIdCounts, epgMapVersion],
  );
  const today = useMemo(() => {
    const from = dayStart(nowMs);
    const to = from + 86_400_000;
    return programs.filter((p) => p.endMs > from && p.startMs < to);
  }, [programs, nowMs]);
  const current = today.find((p) => p.startMs <= nowMs && p.endMs > nowMs) ?? null;
  const catchup = channelHasCatchup(channel);
  const timeFmt = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });

  const moreRef = useRef<HTMLButtonElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [matching, setMatching] = useState(false);

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(channel.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {}
  };

  return (
    <div className="studio-stagger flex flex-col gap-8 pb-16">
      <button
        type="button"
        onClick={onBack}
        style={staggerStyle(0)}
        className="studio-anim-fade-up inline-flex w-fit items-center gap-1.5 text-[13px] text-ink-muted transition-colors hover:text-ink"
      >
        <ArrowLeft size={15} aria-hidden className="dir-icon" />
        {t("Live TV")}
      </button>

      <header
        style={staggerStyle(1)}
        className="studio-anim-fade-up flex flex-wrap items-end gap-6"
      >
        <ChannelTile channel={channel} size="xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h1
            dir="auto"
            className="truncate text-[40px] font-bold leading-[1.1] tracking-[-0.02em] text-ink"
          >
            {channel.name}
          </h1>
          <p className="text-[14px] text-ink-muted">{t("Channel {n}", { n: number })}</p>
          <p dir="auto" className="truncate text-[14px] text-ink-subtle">
            {current?.title || t("No program information")}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              icon={<Play size={15} fill="currentColor" />}
              onClick={() => onWatch(channel)}
            >
              {t("Watch")}
            </Button>
            <Button
              variant="secondary"
              aria-pressed={favorite}
              icon={
                <Star
                  size={15}
                  fill={favorite ? "currentColor" : "none"}
                  strokeWidth={favorite ? 0 : 2}
                />
              }
              onClick={onToggleFavorite}
            >
              {favorite ? t("Favorited") : t("Favorite")}
            </Button>
            <Button
              variant="secondary"
              icon={hidden ? <Eye size={15} /> : <EyeOff size={15} />}
              onClick={onToggleHidden}
            >
              {hidden ? t("Unhide") : t("Hide")}
            </Button>
            <IconButton
              ref={moreRef}
              label={t("More options")}
              variant="secondary"
              icon={<MoreHorizontal size={16} />}
              onClick={() => setMoreOpen((v) => !v)}
            />
            <Popover
              anchorRef={moreRef}
              open={moreOpen}
              onClose={() => setMoreOpen(false)}
              width={240}
            >
              <MenuItem
                icon={<Info size={14} />}
                label={t("Details")}
                onSelect={() => {
                  setMoreOpen(false);
                  onDetails();
                }}
              />
              {catchup && current && (
                <MenuItem
                  icon={<History size={14} />}
                  label={t("Watch from the start")}
                  onSelect={() => {
                    setMoreOpen(false);
                    onPlayCatchup(channel, current);
                  }}
                />
              )}
              {epg && (
                <MenuItem
                  icon={<Link2 size={14} />}
                  label={t("Match guide listings")}
                  onSelect={() => {
                    setMoreOpen(false);
                    setMatching(true);
                  }}
                />
              )}
              <MenuSeparator />
              <MenuItem
                icon={<Copy size={14} />}
                label={copied ? t("Copied to clipboard") : t("Copy URL")}
                onSelect={() => void copyUrl()}
              />
            </Popover>
          </div>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section
          style={staggerStyle(2)}
          className="studio-anim-fade-up min-w-0"
          aria-label={t("Schedule")}
        >
          {today.length === 0 ? (
            <EmptyState
              icon={<CalendarX2 size={20} />}
              title={t("No program information")}
              className="rounded-[var(--studio-radius-lg)] bg-surface"
            />
          ) : (
            <ol className="flex flex-col gap-1.5">
              {today.map((p) => {
                const onAir = p === current;
                const past = p.endMs <= nowMs;
                const replay = past && catchup;
                const progress = onAir ? (nowMs - p.startMs) / (p.endMs - p.startMs) : 0;
                return (
                  <li key={`${p.startMs}-${p.title}`}>
                    <button
                      type="button"
                      data-tv-nav-cell=""
                      disabled={past && !replay}
                      onClick={() => (replay ? onPlayCatchup(channel, p) : onWatch(channel))}
                      className={`flex w-full items-center gap-4 rounded-[var(--studio-radius-md)] px-4 py-3 text-start transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 disabled:cursor-default ${
                        onAir
                          ? "bg-elevated"
                          : "hover:bg-[var(--studio-hover)] disabled:hover:bg-transparent"
                      } ${past && !replay ? "opacity-50" : ""}`}
                    >
                      <span className="w-[72px] shrink-0 text-[12.5px] tabular-nums text-ink-muted">
                        {timeFmt.format(new Date(p.startMs))}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          dir="auto"
                          className="block truncate text-[14px] font-medium text-ink"
                        >
                          {p.title || t("No program information")}
                        </span>
                        {p.description && (
                          <span
                            dir="auto"
                            className="mt-0.5 line-clamp-1 text-[12.5px] text-ink-subtle"
                          >
                            {p.description}
                          </span>
                        )}
                        {onAir && <ProgressBar value={progress} className="mt-2 max-w-[260px]" />}
                      </span>
                      {onAir && (
                        <span className="shrink-0 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-danger">
                          {t("Live")}
                        </span>
                      )}
                      {replay && (
                        <History
                          size={14}
                          aria-label={t("Catch up")}
                          className="shrink-0 text-ink-muted"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <aside style={staggerStyle(3)} className="studio-anim-fade-up" aria-label={t("Sources")}>
          <h2 className="mb-3 text-[length:var(--studio-text-section)] font-semibold text-ink">
            {t("Sources")}
          </h2>
          <ul className="flex flex-col gap-1">
            {sources.map((s) => {
              const quality = qualityOf(s.channel.name);
              return (
                <li
                  key={s.channel.id}
                  className="flex items-center gap-3 rounded-[var(--studio-radius-md)] px-2 py-2 transition-colors hover:bg-[var(--studio-hover)]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--studio-radius-md)] bg-raised text-ink-muted">
                    <Tv size={16} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-ink">
                      {s.sourceName}
                    </span>
                    <span dir="auto" className="block truncate text-[12px] text-ink-subtle">
                      {quality
                        ? `${quality} · ${s.channel.name}`
                        : s.channel.group || s.channel.name}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12px] text-ink-subtle">{t("Available")}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Play size={12} fill="currentColor" />}
                    onClick={() => onWatch(s.channel)}
                  >
                    {t("Watch")}
                  </Button>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
      {matching && epg && (
        <EpgMatchModal channel={channel} epg={epg} onClose={() => setMatching(false)} />
      )}
    </div>
  );
}
