import { anilistRequest } from "@/lib/anilist/client";
import { readArt, writeArt } from "@/lib/manga/art-cache";

/** Titles asked for within this many milliseconds share one request. */
const GATHER_MS = 40;
const BATCH = 10;

type Media = { bannerImage: string | null; coverImage: { extraLarge: string | null } | null };
type Found = Record<string, { media: Media[] } | null>;
type Waiting = { title: string; done: Array<(url: string | null) => void> };

let waiting = new Map<string, Waiting>();

const MEDIA = "bannerImage coverImage { extraLarge }";

function queryFor(count: number): string {
  const slots = Array.from({ length: count }, (_, i) => i);
  const asked = slots.map(
    (i) => `
  m${i}: Page(perPage: 1) { media(search: $s${i}, type: MANGA) { ${MEDIA} } }
  a${i}: Page(perPage: 1) { media(search: $s${i}, type: ANIME) { ${MEDIA} } }`,
  );
  return `query (${slots.map((i) => `$s${i}: String`).join(", ")}) {${asked.join("")}\n}`;
}

async function askFor(batch: Array<[string, Waiting]>): Promise<void> {
  const titles = Object.fromEntries(batch.map(([, { title }], i) => [`s${i}`, title]));
  const found = await anilistRequest<Found>(queryFor(batch.length), titles, undefined, true).catch(
    () => null,
  );
  batch.forEach(([key, { done }], i) => {
    const anime = found?.[`a${i}`]?.media?.[0];
    const manga = found?.[`m${i}`]?.media?.[0];
    const url =
      anime?.bannerImage ??
      manga?.bannerImage ??
      anime?.coverImage?.extraLarge ??
      manga?.coverImage?.extraLarge ??
      null;
    if (url) writeArt("bg", key, url);
    for (const tell of done) tell(url);
  });
}

function askAll(): void {
  const all = [...waiting];
  waiting = new Map();
  for (let i = 0; i < all.length; i += BATCH) void askFor(all.slice(i, i + BATCH));
}

/**
 * The same picture `mangaBackdrop` finds, for a whole row in one request. AniList only allows a
 * few requests a minute, and the anime rows need theirs for the episode dates.
 */
export function readingBackdrop(title: string): Promise<string | null> {
  const key = title.trim().toLowerCase();
  if (!key) return Promise.resolve(null);
  const kept = readArt("bg", key);
  if (kept) return Promise.resolve(kept);
  return new Promise((resolve) => {
    if (waiting.size === 0) setTimeout(askAll, GATHER_MS);
    const entry = waiting.get(key) ?? { title, done: [] };
    entry.done.push(resolve);
    waiting.set(key, entry);
  });
}
