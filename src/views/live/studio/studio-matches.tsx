import { useMemo, useRef, useState } from "react";
import { MoreHorizontal, RefreshCw, SlidersHorizontal, Trophy } from "lucide-react";
import {
  Badge,
  Chip,
  IconButton,
  MenuItem,
  Popover,
  Skeleton,
  Toggle,
  staggerStyle,
} from "@/components/studio";
import { useT, useUiLanguage } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import type { IptvChannel } from "@/lib/iptv/types";
import {
  DEFAULT_SPORTS_LEAGUES,
  LEAGUES,
  getLeagueLabel,
  type SportsGame,
} from "@/lib/sports/espn";
import { shownSportsLeagues } from "@/lib/sports/personalization";
import { useCoveredScores } from "@/lib/sports/hide-scores";
import { bestChannelForGame, buildSportsChannelIndex } from "@/lib/sports/iptv-match";
import { SportsCustomizeModal } from "../live-home/sports/sports-customize-modal";
import { useStudioSports } from "./use-studio-sports";

const LEAGUE_KEY = "harbor.sports.league";
const MAX_CARDS = 24;

function readLeague(): string {
  try {
    return localStorage.getItem(LEAGUE_KEY) || "all";
  } catch {
    return "all";
  }
}

function isToday(ms: number, now: number): boolean {
  const a = new Date(ms);
  const b = new Date(now);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function leagueLabelForTag(tag: string): string {
  const def = LEAGUES.find((l) => l.tag === tag || l.key === tag);
  return def ? getLeagueLabel(def) : tag;
}

/**
 * "Today's matches" above the guide: league chips, a spoiler-free switch, Refresh, then one card
 * per game with the channel in the user's lists that carries it.
 */
export function StudioMatches({
  channels,
  nowMs,
  onWatch,
}: {
  channels: IptvChannel[];
  nowMs: number;
  onWatch: (channel: IptvChannel) => void;
}) {
  const t = useT();
  const locale = useUiLanguage();
  const { openMatchDetail, setView } = useView();
  const { settings, update } = useSettings();
  const userLeagues = settings.sportsLeagues?.length
    ? settings.sportsLeagues
    : DEFAULT_SPORTS_LEAGUES;
  const shownLeagues = useMemo(
    () => shownSportsLeagues(userLeagues, settings.sportsMainSports),
    [userLeagues, settings.sportsMainSports],
  );
  const [league, setLeague] = useState<string>(readLeague);
  const pickLeague = (k: string) => {
    setLeague(k);
    try {
      localStorage.setItem(LEAGUE_KEY, k);
    } catch {}
  };
  const leagues = useMemo(
    () => (league === "all" ? shownLeagues : [league]),
    [league, shownLeagues],
  );
  const { games: raw, loading, refreshing, refresh } = useStudioSports({ enabled: true, leagues });
  const covered = useCoveredScores(raw);
  const games = useMemo(
    () =>
      covered
        .filter((g) => g.state === "in" || isToday(g.startMs, nowMs))
        .sort((a, b) => {
          const rank = (g: SportsGame) => (g.state === "in" ? 0 : g.state === "pre" ? 1 : 2);
          return rank(a) - rank(b) || a.startMs - b.startMs;
        })
        .slice(0, MAX_CARDS),
    [covered, nowMs],
  );

  const index = useMemo(
    () => (channels.length > 0 ? buildSportsChannelIndex(channels) : null),
    [channels],
  );
  const matched = useMemo(() => {
    const m = new Map<string, IptvChannel>();
    if (!index) return m;
    for (const g of games) {
      const best = bestChannelForGame(g, index, { broadcastNames: g.broadcasts });
      if (best && best.tier !== "possible") m.set(g.id, best.channel);
    }
    return m;
  }, [games, index]);

  const moreRef = useRef<HTMLButtonElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [customize, setCustomize] = useState(false);

  const chips = [
    { key: "all", label: t("All") },
    ...shownLeagues.map((k) => {
      const def = LEAGUES.find((l) => l.key === k);
      return { key: k, label: def ? getLeagueLabel(def) : k };
    }),
  ];

  const timeFmt = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });

  return (
    <section aria-label={t("Today's matches")} className="studio-anim-fade-in">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-[length:var(--studio-text-section)] font-semibold leading-6 text-ink">
          {t("Today's matches")}
        </h2>
        <IconButton
          ref={moreRef}
          label={t("More options")}
          variant="ghost"
          size="sm"
          icon={<MoreHorizontal size={16} />}
          onClick={() => setMoreOpen((v) => !v)}
        />
        <Popover anchorRef={moreRef} open={moreOpen} onClose={() => setMoreOpen(false)} width={220}>
          <MenuItem
            icon={<SlidersHorizontal size={14} />}
            label={t("Choose leagues")}
            onSelect={() => {
              setMoreOpen(false);
              setCustomize(true);
            }}
          />
          <MenuItem
            icon={<Trophy size={14} />}
            label={t("Open Sports")}
            onSelect={() => {
              setMoreOpen(false);
              setView("sports");
            }}
          />
        </Popover>
      </div>
      <div className="mb-3 flex items-center gap-3">
        <div
          role="group"
          aria-label={t("Leagues")}
          data-tv-nav-zone=""
          className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto [scrollbar-width:none]"
        >
          {chips.map((c) => (
            <Chip
              key={c.key}
              label={c.label}
              selected={league === c.key}
              onClick={() => pickLeague(c.key)}
            />
          ))}
        </div>
        <label className="flex shrink-0 items-center gap-2 text-[13px] text-ink-muted">
          <Toggle
            checked={settings.sportsHideScores}
            onChange={(v) => update({ sportsHideScores: v })}
            label={t("Spoiler free")}
          />
          <span aria-hidden>{t("Spoiler free")}</span>
        </label>
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink disabled:opacity-60"
        >
          <RefreshCw
            size={14}
            aria-hidden
            className={refreshing ? "animate-spin motion-reduce:animate-none" : ""}
          />
          {t("Refresh")}
        </button>
      </div>
      <div
        data-tv-nav-zone=""
        className="studio-live-hscroll studio-stagger flex gap-3 overflow-x-auto pb-2"
      >
        {loading && games.length === 0
          ? Array.from({ length: 4 }, (_, i) => (
              <Skeleton
                key={i}
                className="h-[146px] w-[320px] shrink-0 rounded-[var(--studio-radius-lg)]"
              />
            ))
          : games.map((g, i) => {
              const channel = matched.get(g.id) ?? null;
              const live = g.state === "in";
              const score =
                g.state === "pre"
                  ? `${g.away.name} – ${g.home.name}`
                  : `${g.away.name} ${g.away.score || "0"}–${g.home.score || "0"} ${g.home.name}`;
              const status = live
                ? g.detail
                : g.state === "pre"
                  ? g.dateOnly
                    ? t("Today")
                    : timeFmt.format(new Date(g.startMs))
                  : t("Final");
              return (
                <button
                  key={g.id}
                  type="button"
                  data-tv-nav-cell=""
                  style={staggerStyle(i)}
                  onClick={() => (channel ? onWatch(channel) : openMatchDetail(g, raw))}
                  className="studio-card flex h-[146px] w-[320px] shrink-0 flex-col rounded-[var(--studio-radius-lg)] bg-surface p-3.5 text-start transition-colors duration-150 hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
                >
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 max-w-[200px] items-center truncate rounded-full bg-elevated px-2.5 text-[11.5px] font-medium text-ink-muted">
                      {g.context?.name || leagueLabelForTag(g.league)}
                    </span>
                    <span className="flex-1" />
                    {live ? (
                      <Badge tone="solid">{t("Live")}</Badge>
                    ) : (
                      <span className="text-[12px] text-ink-subtle">{status}</span>
                    )}
                  </div>
                  <p className="mt-3 line-clamp-2 text-[15px] font-semibold leading-5 text-ink">
                    {score}
                    {live && g.detail ? (
                      <span className="font-normal text-ink-muted">, {g.detail}</span>
                    ) : null}
                  </p>
                  <span className="flex-1" />
                  <p className="truncate text-[12.5px] text-ink-muted">
                    {channel
                      ? t("On {channel}", { channel: channel.name })
                      : t("Not found in your guide")}
                  </p>
                  {g.broadcasts && g.broadcasts.length > 0 && (
                    <p className="mt-0.5 truncate text-[11.5px] text-ink-subtle">
                      {t("Usual channels: {list}", { list: g.broadcasts.slice(0, 4).join(", ") })}
                    </p>
                  )}
                </button>
              );
            })}
        {!loading && games.length === 0 && (
          <div className="flex h-[64px] w-full items-center rounded-[var(--studio-radius-lg)] bg-surface px-5 text-[13px] text-ink-subtle">
            {t("No live or upcoming games right now.")}
          </div>
        )}
      </div>
      {customize && (
        <SportsCustomizeModal
          selected={userLeagues}
          onSave={(keys) => update({ sportsLeagues: keys })}
          onClose={() => setCustomize(false)}
        />
      )}
    </section>
  );
}
