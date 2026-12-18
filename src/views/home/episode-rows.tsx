import { Row } from "@/components/row";
import { useMemo } from "react";
import { useT, useUiLanguage } from "@/lib/i18n";
import type { NewEpisode } from "@/lib/new-episodes";
import { useViewActions } from "@/lib/view";
import { bpAnimeWhen } from "@/views/big-picture/bp-anime-dates";
import { dismissReleases, useEpisodeRowsStore } from "./hooks/use-episode-rows";
import { useEpisodeArt } from "./hooks/use-episode-art";
import { DayCard } from "./mixed/day-card";
import { useMixSizes } from "./mixed/home-look";
import { relativeDay } from "./studio/relative-time";
import { StudioEpisodeCard } from "./studio/studio-episode-card";

const dismissOne = (key: string) => dismissReleases([key]);

/** Episodes of started shows from the last two weeks. Nothing at all without any. */
export function NewReleasesRow({ title }: { title: string }) {
  const t = useT();
  const { wide } = useMixSizes();
  const { fresh, freshKeys } = useEpisodeRowsStore();
  if (fresh.length === 0) return null;
  return (
    <Row
      title={title}
      min={wide}
      shape="landscape"
      scrollKey="home:new-episodes"
      headerRight={
        <button
          type="button"
          onClick={() => dismissReleases(freshKeys)}
          className="inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[12.5px] font-medium text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink"
        >
          {t("Dismiss all")}
        </button>
      }
    >
      {fresh.map((ep) => (
        <StudioEpisodeCard key={ep.key} ep={ep} onDismiss={dismissOne} />
      ))}
    </Row>
  );
}

/** The next episode of each followed show in the coming two weeks. */
export function ComingUpRow({ title }: { title: string }) {
  const { day } = useMixSizes();
  const { coming } = useEpisodeRowsStore();
  const ordered = useMemo(() => [...coming].sort((a, b) => a.released - b.released), [coming]);
  if (ordered.length === 0) return null;
  return (
    <Row title={title} min={day} shape="cta" scrollKey="home:coming-up">
      {ordered.map((ep) => (
        <ComingUpCard key={ep.key} ep={ep} />
      ))}
    </Row>
  );
}

function ComingUpCard({ ep }: { ep: NewEpisode }) {
  const t = useT();
  const lang = useUiLanguage();
  const { openMeta } = useViewActions();
  const { art } = useEpisodeArt(ep);
  const episode = t("Episode {n}", { n: ep.episode });
  const when = bpAnimeWhen(
    { next: { episode: ep.episode, at: ep.released } },
    undefined,
    t,
    lang,
  );
  // Out since the row was made, or a date that came without a time of day.
  const out = ep.released <= Date.now();
  const dayOnly = ep.released % 86_400_000 === 0;
  return (
    <DayCard
      poster={ep.poster ?? art}
      day={out ? relativeDay(ep.released, lang) : when.day}
      name={ep.seriesName}
      line={out || dayOnly ? episode : when.line}
      hint={ep.title || undefined}
      onOpen={() =>
        openMeta(
          { id: ep.seriesId, type: "series", name: ep.seriesName, poster: ep.poster ?? undefined },
          { episodeHint: { season: ep.season, episode: ep.episode } },
        )
      }
    />
  );
}
