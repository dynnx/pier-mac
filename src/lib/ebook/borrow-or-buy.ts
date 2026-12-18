import type { EBook } from "./api";
import { bookFetch } from "./book-fetch";
import { baseTitle, sameWork, scoreEBookMatch, searchKey } from "./search-rank";

/** A book that is sold rather than free, found by title in Apple's public book list. */
export type StoreBook = {
  title: string;
  author: string;
  cover?: string;
  price?: string;
  url: string;
};

const STORE_WAIT_MS = 6_000;

/**
 * Library catalogues everywhere, without choosing a library first.
 * OverDrive is the company behind Libby; its page leads on to the reader's own library.
 */
export function libraryUrl(query: string): string {
  return `https://www.overdrive.com/search?q=${encodeURIComponent(query.trim())}`;
}

export function storeSearchUrl(query: string, region: string): string {
  const country = /^[a-z]{2}$/i.test(region) ? region.toLowerCase() : "us";
  const params = new URLSearchParams({ term: query.trim(), entity: "ebook", country, limit: "10" });
  return `https://itunes.apple.com/search?${params}`;
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Reads Apple's answer, keeping only entries that link to a real Apple Books page. */
export function parseStoreBooks(body: unknown): StoreBook[] {
  const results = (body as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  return results.flatMap((raw: Record<string, unknown>) => {
    const title = text(raw?.trackName);
    const url = text(raw?.trackViewUrl);
    if (!title || !url.startsWith("https://books.apple.com/")) return [];
    const cover = text(raw.artworkUrl100).replace("100x100bb", "300x300bb");
    return [
      {
        title,
        author: text(raw.artistName),
        cover: cover.startsWith("https://") ? cover : undefined,
        price: text(raw.formattedPrice) || undefined,
        url,
      },
    ];
  });
}

const asEBook = (book: StoreBook): EBook => ({
  id: book.url,
  source: "source",
  title: book.title,
  authors: book.author ? [book.author] : [],
  description: "",
  genres: [],
});

/** "piranesi" names Piranesi; "cooking" does not name Cooking for Geeks. */
function namesTheBook(query: string, title: string): boolean {
  const typed = new Set(searchKey(query).split(" "));
  return searchKey(baseTitle(title))
    .split(" ")
    .every((word) => typed.has(word));
}

/**
 * The book the search was most likely after, when no source has it.
 * Null when a source already has it, or when other books came back and the search
 * does not clearly name this one.
 */
export function missingBook(query: string, store: StoreBook[], found: EBook[]): StoreBook | null {
  const best = store.find((book) => scoreEBookMatch(query, asEBook(book)) >= 72);
  if (!best) return null;
  const have = found.flatMap((item) => item.books ?? [item]);
  if (!have.length) return best;
  if (!namesTheBook(query, best.title)) return null;
  return have.some((book) => sameWork(book, asEBook(best))) ? null : best;
}

/** Never throws: without an answer the library link still works on its own. */
export async function searchStoreBooks(query: string, region: string): Promise<StoreBook[]> {
  try {
    const response = await bookFetch(storeSearchUrl(query, region), undefined, STORE_WAIT_MS);
    return response.ok ? parseStoreBooks(await response.json()) : [];
  } catch {
    return [];
  }
}
