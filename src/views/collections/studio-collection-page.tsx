import { Film, KeyRound, Play, Shuffle } from "lucide-react";
import { PickCard } from "@/components/pick-card";
import { Poster } from "@/components/poster";
import { Button, EmptyState, Skeleton, staggerStyle } from "@/components/studio";
import type { TmdbCollection } from "@/lib/providers/tmdb";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { useViewActions } from "@/lib/view";

const GRID_STYLE = {
  gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
  columnGap: 18,
  rowGap: 34,
} as const;

/** A square cover from the first four films, as on the reference's collection page. */
function FilmMosaic({ parts, fallback }: { parts: Meta[]; fallback?: string }) {
  const covers = parts.filter((p) => p.poster).slice(0, 4);
  if (covers.length < 4)
    return fallback ? (
      <img
        src={fallback}
        alt=""
        draggable={false}
        className="h-[168px] w-[112px] shrink-0 rounded-[var(--studio-radius-lg)] object-cover"
      />
    ) : (
      <div className="grid h-[168px] w-[168px] shrink-0 place-items-center rounded-[var(--studio-radius-lg)] bg-elevated text-ink-subtle">
        <Film size={28} strokeWidth={1.6} aria-hidden />
      </div>
    );
  return (
    <div className="grid h-[168px] w-[168px] shrink-0 grid-cols-2 grid-rows-2 gap-px overflow-hidden rounded-[var(--studio-radius-lg)] bg-canvas">
      {covers.map((m) => (
        <div key={m.id} className="relative min-h-0 overflow-hidden">
          <Poster src={m.poster} seed={m.id} className="!h-full !w-full !rounded-none" />
        </div>
      ))}
    </div>
  );
}

/** The Studio look of a TMDB collection: compact cover head, Play / Shuffle, then the films. */
export function StudioCollectionPage({
  data,
  loading,
  hasKey,
  years,
}: {
  data: TmdbCollection | null;
  loading: boolean;
  hasKey: boolean;
  years: string | null;
}) {
  const t = useT();
  const { openMeta } = useViewActions();
  const parts = data?.parts ?? [];
  // Play opens the first film's page and Shuffle a random one; a collection has no queue.
  const open = (m: Meta | undefined) => m && openMeta(m);

  return (
    <div className="studio-anim-fade-in flex flex-col gap-9 px-[var(--studio-page-x)] pt-[calc(var(--studio-page-top)+12px)] pb-16">
      <div className="flex flex-wrap items-end gap-6">
        {loading ? (
          <Skeleton className="h-[168px] w-[168px]" rounded="lg" />
        ) : (
          <FilmMosaic parts={parts} fallback={data?.poster} />
        )}
        <div className="flex min-w-0 max-w-3xl flex-1 flex-col pb-0.5">
          <span className="text-[12px] font-medium text-ink-subtle">{t("Collection")}</span>
          {loading ? (
            <Skeleton className="mt-2 h-8 w-72" rounded="sm" />
          ) : (
            <h1 className="mt-1 truncate text-[30px] font-semibold leading-9 tracking-[-0.015em] text-ink">
              {data?.name ?? t("Collection")}
            </h1>
          )}
          {parts.length > 0 && (
            <p className="mt-1 text-[13px] text-ink-muted">
              {parts.length === 1
                ? t("{n} film", { n: parts.length })
                : t("{n} films", { n: parts.length })}
              {years && <span className="tabular-nums">{` · ${years}`}</span>}
            </p>
          )}
          {data?.overview && (
            <p className="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-ink-muted">
              {data.overview}
            </p>
          )}
          {parts.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                icon={<Play size={15} strokeWidth={0} fill="currentColor" />}
                onClick={() => open(parts[0])}
              >
                {t("Play")}
              </Button>
              <Button
                variant="secondary"
                icon={<Shuffle size={15} strokeWidth={2} />}
                disabled={parts.length < 2}
                onClick={() => open(parts[Math.floor(Math.random() * parts.length)])}
              >
                {t("Shuffle")}
              </Button>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid" style={GRID_STYLE}>
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i}>
              <Skeleton className="aspect-[2/3] w-full" />
              <Skeleton className="mt-3 h-3 w-3/4" rounded="sm" />
            </div>
          ))}
        </div>
      ) : !hasKey ? (
        <EmptyState
          icon={<KeyRound size={22} strokeWidth={1.8} />}
          title={t("Add a TMDB key in Settings to browse collections.")}
        />
      ) : parts.length === 0 ? (
        <EmptyState
          icon={<Film size={22} strokeWidth={1.8} />}
          title={t("No films found in this collection.")}
        />
      ) : (
        <div className="studio-stagger grid" style={GRID_STYLE}>
          {parts.map((m, i) => (
            <div key={m.id} style={staggerStyle(i)}>
              <PickCard meta={m} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
