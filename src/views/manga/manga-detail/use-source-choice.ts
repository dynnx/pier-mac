import { useEffect, useMemo, useState } from "react";
import { chapterSourceIdFromId } from "@/lib/manga/chapter-identity";
import { copyInSource, isCatalogueId, type SourceAnswer } from "@/lib/manga/catalogue-title";
import type { MangaChapter } from "@/lib/manga/model";
import { getMangaReadingPrefs, rememberSource } from "@/lib/manga/reading-prefs";
import type { SourceRow } from "@/lib/manga/source-match";
import { aggregateSubProviders } from "@/lib/manga/sources";
import { titleKeyOf } from "@/lib/manga/title-layout";
import { ALL_SOURCES, openingSource, titleSourceRows } from "@/lib/manga/title-sources";
import type { MangaProgressEntry } from "@/lib/manga-progress";

// Long enough for the quick sources to be compared, short enough not to be felt.
const FIRST_HIT_MS = 2_000;
// How long the source of choice is waited for while another has the title ready.
const CHOSEN_MS = 6_000;

/** Where a choice made before titles had a key was kept. */
function olderChoice(mangaId: string): string | undefined {
  try {
    return localStorage.getItem(`harbor.manga.chaptersource.v1.${mangaId}`) || undefined;
  } catch {
    return undefined;
  }
}

export type SourceChoice = {
  rows: SourceRow[];
  /** Null until it is known which source to open on. */
  source: string | null;
  /** The chapters of that source, all of them for every source. */
  chapters: MangaChapter[];
  choose: (id: string) => void;
};

export function useSourceChoice({
  mangaId,
  chapters,
  language,
  answers,
  pending,
  progress,
}: {
  mangaId: string;
  /** In one language. */
  chapters: MangaChapter[];
  language: string;
  answers: ReadonlyMap<string, SourceAnswer>;
  pending: boolean;
  progress: MangaProgressEntry | undefined;
}): SourceChoice {
  // settled: picked by hand, or with every source's answer in.
  const [choice, setChoice] = useState<{ title: string; id: string; settled: boolean } | null>(
    null,
  );
  const [waited, setWaited] = useState(false);
  const [impatient, setImpatient] = useState(false);
  // With nothing to read, what went wrong is all there is to show.
  const routed =
    chapters.some((c) => c.id.includes("::")) || (chapters.length === 0 && answers.size > 0);
  const rows = useMemo(
    () =>
      routed || isCatalogueId(mangaId)
        ? titleSourceRows(
            aggregateSubProviders().map(({ id, name }) => ({ id, name })),
            chapters,
            answers,
            pending,
          )
        : [],
    [routed, mangaId, chapters, answers, pending],
  );

  useEffect(() => {
    setWaited(false);
    setImpatient(false);
  }, [mangaId]);
  const any = chapters.length > 0;
  useEffect(() => {
    if (!any) return;
    const timer = window.setTimeout(() => setWaited(true), FIRST_HIT_MS);
    const chosen = window.setTimeout(() => setImpatient(true), CHOSEN_MS);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(chosen);
    };
  }, [any, mangaId]);

  const made = choice?.title === mangaId ? choice : null;
  const key = titleKeyOf(mangaId);
  const opening = useMemo(() => {
    if (made?.settled || rows.length === 0) return null;
    const prefs = getMangaReadingPrefs();
    return openingSource(rows, language, {
      picked: prefs.titleSources[key] ?? olderChoice(mangaId),
      reading:
        progress?.chapterId && chapters.some((c) => c.id === progress.chapterId)
          ? chapterSourceIdFromId(progress.chapterId)
          : undefined,
      near: isCatalogueId(mangaId) ? prefs.source : chapterSourceIdFromId(mangaId),
      settled: !pending || waited,
      impatient,
    });
  }, [
    made,
    rows,
    language,
    key,
    mangaId,
    progress?.chapterId,
    chapters,
    pending,
    waited,
    impatient,
  ]);
  // The quick sources show something to read at once; the last answer settles it. In
  // between nothing moves, so the chapters being looked at are swapped once at most.
  useEffect(() => {
    if (opening && (!made || !pending))
      setChoice({ title: mangaId, id: opening, settled: !pending });
  }, [opening, made, pending, mangaId]);

  const source = rows.length === 0 ? ALL_SOURCES : (made?.id ?? opening);
  const shown = useMemo(
    () =>
      source === ALL_SOURCES
        ? chapters
        : chapters.filter((c) => chapterSourceIdFromId(c.id) === source),
    [chapters, source],
  );
  return {
    rows,
    source,
    chapters: shown,
    choose: (id) => {
      setChoice({ title: mangaId, id, settled: true });
      rememberSource(key, id);
    },
  };
}

/** The id reading is kept under: the source's own one for a title opened from the catalogue. */
export function readingId(
  mangaId: string,
  place: MangaProgressEntry | undefined,
  source: string | null,
  rows: SourceRow[],
): string {
  if (!isCatalogueId(mangaId)) return mangaId;
  if (place) return place.id;
  const from =
    source && source !== ALL_SOURCES ? source : rows.find((r) => r.state.kind === "found")?.id;
  return (from && copyInSource(mangaId, from)) || mangaId;
}
