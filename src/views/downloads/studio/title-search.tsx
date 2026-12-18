import { useEffect, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { Poster, usePosterChain } from "@/components/poster";
import { SearchField, Skeleton, staggerStyle } from "@/components/studio";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { searchAll, searchCinemeta } from "@/lib/search";
import { useSettings } from "@/lib/settings";

const MAX_RESULTS = 8;

function mergeResults(lists: Meta[][]): Meta[] {
  const seen = new Set<string>();
  const merged: Meta[] = [];
  const rounds = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < rounds && merged.length < MAX_RESULTS; i++) {
    for (const list of lists) {
      const m = list[i];
      if (!m || merged.length >= MAX_RESULTS) continue;
      const title = `${m.name.trim().toLowerCase()}|${(m.releaseInfo ?? "").slice(0, 4)}`;
      if (seen.has(m.id) || seen.has(title)) continue;
      seen.add(m.id);
      seen.add(title);
      merged.push(m);
    }
  }
  return merged;
}

/** Search for a title by name; series only for rules, movies too for release searches. */
export function TitleSearch({
  onPick,
  seriesOnly = false,
  isPicked,
  autoFocus = false,
}: {
  onPick: (meta: Meta) => void;
  seriesOnly?: boolean;
  isPicked?: (id: string) => boolean;
  autoFocus?: boolean;
}) {
  const t = useT();
  const { settings } = useSettings();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Meta[]>([]);
  const [loading, setLoading] = useState(false);
  const reqRef = useRef(0);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      reqRef.current++;
      setResults([]);
      setLoading(false);
      return;
    }
    const id = ++reqRef.current;
    setLoading(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        const [tmdb, cine] = await Promise.all([
          settings.tmdbKey
            ? searchAll(settings.tmdbKey, trimmed).catch(() => null)
            : Promise.resolve(null),
          searchCinemeta(trimmed).catch(() => null),
        ]);
        if (id !== reqRef.current) return;
        const lists = seriesOnly
          ? [tmdb?.series ?? [], cine?.series ?? []]
          : [tmdb?.series ?? [], cine?.series ?? [], tmdb?.movies ?? [], cine?.movies ?? []];
        setResults(mergeResults(lists));
        setLoading(false);
      })();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query, settings.tmdbKey, seriesOnly]);

  const searching = query.trim().length >= 2;

  return (
    <div className="flex flex-col gap-3">
      <SearchField
        value={query}
        onChange={setQuery}
        autoFocus={autoFocus}
        placeholder={seriesOnly ? t("Search for a series") : t("Search for a movie or series")}
      />
      {searching && (
        <div className="min-h-[120px]" aria-live="polite">
          {loading && results.length === 0 ? (
            <div className="flex flex-col gap-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12" rounded="md" />
              ))}
            </div>
          ) : results.length === 0 ? (
            <p className="px-1 py-3 text-[13px] text-ink-subtle">{t("No titles found")}</p>
          ) : (
            <ul className="studio-stagger flex flex-col" data-tv-nav-zone="">
              {results.map((m, i) => (
                <TitleResult
                  key={m.id}
                  meta={m}
                  index={i}
                  picked={isPicked?.(m.id) ?? false}
                  onPick={onPick}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function TitleResult({
  meta,
  index,
  picked,
  onPick,
}: {
  meta: Meta;
  index: number;
  picked: boolean;
  onPick: (m: Meta) => void;
}) {
  const t = useT();
  const { settings } = useSettings();
  const poster = usePosterChain(
    settings.rpdbKey,
    meta.id,
    meta.poster ?? undefined,
    meta.type === "movie" ? "movie" : "series",
  );
  return (
    <li style={staggerStyle(index)}>
      <button
        type="button"
        disabled={picked}
        data-tv-nav-cell=""
        onClick={() => onPick(meta)}
        className="flex w-full items-center gap-3 rounded-[var(--studio-radius-md)] px-2 py-2 text-start transition-colors hover:bg-[var(--studio-hover)] disabled:cursor-default disabled:opacity-60"
      >
        <div className="h-12 w-8 shrink-0 overflow-hidden rounded-md">
          <Poster src={poster.src} onError={poster.onError} seed={meta.id} ratio="portrait" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13.5px] font-medium text-ink">{meta.name}</span>
          <span className="text-[12px] text-ink-subtle">
            {[meta.releaseInfo, meta.type === "movie" ? t("Movie") : t("Series")]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        {picked ? (
          <Check size={16} className="shrink-0 text-ink-muted" aria-label={t("Added")} />
        ) : (
          <Plus size={16} className="shrink-0 text-ink-subtle" aria-hidden />
        )}
      </button>
    </li>
  );
}
