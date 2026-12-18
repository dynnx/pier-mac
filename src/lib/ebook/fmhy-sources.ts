import { safeFetchBytes } from "@/lib/safe-fetch";
import { bookFetch } from "./book-fetch";
import type { OpenBook } from "./open-catalogs";

/**
 * Free book sites from the FMHY reading list that are not open catalogues:
 *  - Z-Library (z-lib.gd) — a proof-of-work challenge is solved in-app, then search and /dl/ tokens work.
 *  - Library Genesis — mirror rotation; most mirrors are down or gated, so failures say so clearly.
 *  - BookSee (booksee.org) — mobile search + desktop book pages; EPUBs come from the live converter.
 *  - WeLib, BDeBooks, ManyBooks — best-effort scrapers behind Cloudflare; they fail with a clear message when blocked.
 *  - eBookoz — browse only: its forum's guest search is disabled and attachments need an account.
 * Every EPUB is fetched from the site's own download link and checked for the ZIP/EPUB magic bytes.
 */

export type FmhyKind =
  | "zlibrary"
  | "libgen"
  | "booksee"
  | "welib"
  | "bdebooks"
  | "ebookoz"
  | "manybooks";

export const FMHYS: Record<FmhyKind, { name: string; base: string }> = {
  zlibrary: { name: "Z-Library", base: "https://z-lib.gd" },
  libgen: { name: "Library Genesis", base: "https://libgen.se" },
  booksee: { name: "BookSee", base: "https://booksee.org" },
  welib: { name: "WeLib", base: "https://welib.org" },
  bdebooks: { name: "BDeBooks", base: "https://bdebooks.com" },
  ebookoz: { name: "eBookoz", base: "https://ebookoz.net" },
  manybooks: { name: "ManyBooks", base: "https://manybooks.net" },
};

export const isFmhyKind = (kind: unknown): kind is FmhyKind =>
  typeof kind === "string" && Object.hasOwn(FMHYS, kind);

/* ------------------------------ shared helpers ------------------------------ */

const HTML_HEADERS: Record<string, string> = {
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "en-US,en;q=0.9",
};

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&rsquo;/g, "'")
    .trim();
}

function attrs(tag: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const match of tag.matchAll(/([\w:-]+)="([^"]*)"/g))
    found[match[1].toLowerCase()] = match[2];
  return found;
}

function isEpubBytes(buffer: ArrayBuffer): boolean {
  const head = new Uint8Array(buffer.slice(0, 4));
  return head[0] === 0x50 && head[1] === 0x4b; // PK zip magic — an EPUB is a ZIP.
}

function epubBuffer(response: Response): Promise<ArrayBuffer> {
  return response.arrayBuffer();
}

async function checkedEpub(
  download: Promise<Response>,
  notEpubMessage: string,
): Promise<ArrayBuffer> {
  const response = await download;
  if (!response.ok) throw new Error(`Download failed with HTTP ${response.status}.`);
  const buffer = await epubBuffer(response);
  if (!isEpubBytes(buffer)) throw new Error(notEpubMessage);
  return buffer;
}

function cloudflareBlocked(html: string): boolean {
  return /<title>\s*(Just a moment|Attention Required|Checking your browser)/i.test(html);
}

/* -------------------------------- Z-Library -------------------------------- */

const ZLIB_BASE = FMHYS.zlibrary.base;
/** The mining prefix is embedded in the challenge page; this copy is the fallback. */
const ZLIB_PREFIX_FALLBACK = "3CE1F687F389E8BEA668AE918018C9AAB1088302";
let zlibCookie: string | null = null;

const MINE_LIMIT_MS = 20_000;

async function mineZlibToken(
  prefix: string,
  signal?: AbortSignal,
): Promise<{ token: string; elapsed: number }> {
  const start = performance.now();
  const encoder = new TextEncoder();
  // The challenge checks sha1(prefix + i) at a dynamic offset: the first hex
  // digit of the prefix selects which two bytes must be b0 0b (see the page's
  // own mining script: n1 = parseInt('0x' + c[0])). A fixed [3]/[4] check only
  // works when the prefix happens to start with "3".
  const offset = Number.parseInt(prefix[0], 16);
  const CHUNK = 4_096;
  for (let base = 0; ; base += CHUNK) {
    // This work shares the page's thread: never let it outlive the search that asked for it.
    if (signal?.aborted || performance.now() - start > MINE_LIMIT_MS)
      throw new Error("Z-Library did not let Harbor in.");
    const batch = Array.from({ length: CHUNK }, (_, index) => base + index);
    const digests = await Promise.all(
      batch.map((index) => crypto.subtle.digest("SHA-1", encoder.encode(prefix + String(index)))),
    );
    for (let i = 0; i < batch.length; i++) {
      const bytes = new Uint8Array(digests[i]);
      if (bytes[offset] === 0xb0 && bytes[offset + 1] === 0x0b)
        return { token: prefix + String(batch[i]), elapsed: (performance.now() - start) / 1_000 };
    }
  }
}

/**
 * Z-Library answers with `Set-Cookie: bsrv=...` (and a Laravel session cookie).
 * Fetched through the dev/web proxy those land in the browser's cookie jar under
 * our own origin, and Chrome then REPLACES our manual Cookie header with the
 * jar contents — including cookies invisible to document.cookie (path-scoped or
 * HttpOnly). Two layers keep the request clean: the dev proxy scrubs every
 * z-lib.gd request/response so only c_token/c_time ever travel (see
 * vite.config.ts), and here we mirror the mined token into the jar and expire
 * the junk cookies we can see. Harmless no-op in native Tauri (no jar there).
 */
function setZlibJarCookies(cookie: string) {
  if (typeof document === "undefined") return;
  for (const name of ["bsrv", "laravel_session"]) {
    for (const path of ["/", "/api-proxy/z-lib.gd", "/s", "/book"]) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=${path}`;
    }
  }
  for (const part of cookie.split(";")) {
    const [name, value] = part.split("=");
    if (!name || !value) continue;
    document.cookie = `${name.trim()}=${value.trim()}; path=/`;
  }
}

/** Fetches a Z-Library page, solving the proof-of-work challenge once and keeping its cookies. */
async function zlibGet(path: string, signal?: AbortSignal): Promise<string> {
  const get = async () => {
    const response = await bookFetch(
      `${ZLIB_BASE}${path}`,
      { signal, headers: { ...HTML_HEADERS, ...(zlibCookie ? { Cookie: zlibCookie } : {}) } },
      30_000,
    );
    const html = await response.text();
    // The browser-check challenge arrives as a 503 (and sometimes 403), so the
    // status alone must not fail the request — let the challenge check below run.
    if (!response.ok && !/Checking your browser/i.test(html))
      throw new Error(`Z-Library responded with HTTP ${response.status}.`);
    return html;
  };
  let html = await get();
  if (/Checking your browser/i.test(html)) {
    const prefix = html.match(/[0-9A-F]{40}/)?.[0] ?? ZLIB_PREFIX_FALLBACK;
    const { token, elapsed } = await mineZlibToken(prefix, signal);
    zlibCookie = `c_token=${token}; c_time=${elapsed.toFixed(2)}`;
    setZlibJarCookies(zlibCookie);
    html = await get();
  }
  if (/Checking your browser/i.test(html))
    throw new Error("Z-Library kept asking for its browser check. Try again in a moment.");
  return html;
}

function zlibCards(html: string): OpenBook[] {
  const books: OpenBook[] = [];
  for (const match of html.matchAll(/<z-bookcard\b([^>]*)>([\s\S]*?)<\/z-bookcard>/g)) {
    const attribute = attrs(match[1]);
    const body = match[2];
    const token = attribute.href?.match(/\/book\/([^/?#]+)/)?.[1] ?? attribute.id;
    if (!token) continue;
    // Only EPUBs can be opened here; the search asks for them, but stray formats still slip in.
    if (attribute.extension && attribute.extension.toLowerCase() !== "epub") continue;
    const title = decodeEntities(body.match(/<div slot="title"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? "");
    if (!title) continue;
    const author = decodeEntities(
      body.match(/<div slot="author"[^>]*>([\s\S]*?)<\/div>/)?.[1]?.replace(/<[^>]+>/g, " ") ?? "",
    );
    const cover =
      body.match(/<img[^>]*data-src="([^"]+)"/)?.[1] ?? body.match(/<img[^>]*src="([^"]+)"/)?.[1];
    books.push({
      id: token,
      title,
      authors: author ? [author.replace(/\s+/g, " ").trim()] : [],
      subjects: attribute.language ? [attribute.language] : [],
      description: [attribute.extension?.toUpperCase(), attribute.filesize]
        .filter(Boolean)
        .join(" · "),
      cover: cover || undefined,
    });
  }
  return books;
}

/** Which result page continues a search at a given offset (pages hold about 50 books). */
const zlibPages = new Map<string, number>();
const ZLIB_PAGE = 50;

export async function zlibrarySearch(
  term: string,
  offset: number,
  signal?: AbortSignal,
): Promise<OpenBook[]> {
  const key = (at: number) => `${term}\0${at}`;
  const page = offset ? (zlibPages.get(key(offset)) ?? Math.floor(offset / ZLIB_PAGE) + 1) : 1;
  const query = `extensions%5B%5D=EPUB${page > 1 ? `&page=${page}` : ""}`;
  const html = await zlibGet(`/s/${encodeURIComponent(term)}?${query}`, signal);
  if (cloudflareBlocked(html)) throw new Error("Z-Library is behind a Cloudflare challenge.");
  const books = zlibCards(html);
  if (books.length) zlibPages.set(key(offset + books.length), page + 1);
  return books;
}

export async function zlibraryDetail(id: string, signal?: AbortSignal): Promise<OpenBook | null> {
  const html = await zlibGet(`/book/${encodeURIComponent(id)}`, signal);
  const title = decodeEntities(
    html.match(/class="book-title"[^>]*>([\s\S]*?)</)?.[1] ??
      html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] ??
      "",
  );
  if (!title) return null;
  const authors = [
    ...new Set(
      [...html.matchAll(/href="\/author\/[^"]*"[^>]*>([\s\S]{0,200}?)<\/a>/g)]
        .map((match) => decodeEntities(match[1].replace(/<[^>]+>/g, " ")).trim())
        .filter(Boolean),
    ),
  ].slice(0, 6);
  const cover = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  const description = decodeEntities(
    html.match(/<meta property="og:description" content="([^"]+)"/)?.[1] ?? "",
  );
  return { id, title, authors, subjects: [], description, cover };
}

/** Every /dl/ token on the book page, EPUB ones first. */
function zlibDownloadTokens(html: string): { token: string; epub: boolean }[] {
  const found = new Map<string, boolean>();
  for (const match of html.matchAll(/<a\b[^>]*href="(\/dl\/[^"]+)"[^>]*>([\s\S]{0,400}?)<\/a>/g)) {
    const token = match[1].slice(4); // strip "/dl/"
    if (!token) continue;
    const epub = /book-property__extension">\s*epub/i.test(match[2]);
    found.set(token, (found.get(token) ?? false) || epub);
  }
  for (const match of html.matchAll(/href="(\/dl\/[^"]+)"/g)) {
    const token = match[1].slice(4);
    if (token && !found.has(token)) found.set(token, false);
  }
  return [...found.entries()]
    .map(([token, epub]) => ({ token, epub }))
    .sort((a, b) => Number(b.epub) - Number(a.epub));
}

export async function zlibraryEpub(id: string): Promise<ArrayBuffer> {
  const html = await zlibGet(`/book/${encodeURIComponent(id)}`);
  const tokens = zlibDownloadTokens(html);
  if (!tokens.length) throw new Error("Z-Library shows no download link for this book.");
  const hasEpub = tokens.some((entry) => entry.epub);
  let lastError = "Z-Library did not return an EPUB file for this book.";
  for (const { token, epub } of tokens.slice(0, hasEpub ? 4 : 2)) {
    try {
      const response = await safeFetchBytes(
        `${ZLIB_BASE}/dl/${token}`,
        { headers: { ...(zlibCookie ? { Cookie: zlibCookie } : {}) } },
        180_000,
      );
      if (!response.ok) {
        lastError = `Z-Library download responded with HTTP ${response.status}.`;
        continue;
      }
      const buffer = await response.arrayBuffer();
      if (isEpubBytes(buffer)) return buffer;
      lastError = epub
        ? "Z-Library returned a file that is not an EPUB for this book."
        : "Z-Library has no EPUB copy of this book — only other formats.";
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }
  throw new Error(lastError);
}

/* ------------------------------ Library Genesis ----------------------------- */

/** Tried in order until one answers with parseable results. Most are down or gated right now. */
const LIBGEN_MIRRORS = [
  "https://libgen.se",
  "https://libgen.st",
  "https://libgen.rs",
  "https://libgen.li",
];
let libgenMirror: string | null = null;

async function libgenGet(path: string, signal?: AbortSignal): Promise<string> {
  const mirrors = libgenMirror
    ? [libgenMirror, ...LIBGEN_MIRRORS.filter((m) => m !== libgenMirror)]
    : LIBGEN_MIRRORS;
  let lastError =
    "Library Genesis is offline: every known mirror is down or parked (since mid-December 2026).";
  for (const mirror of mirrors) {
    // The search ran out of time or was replaced: the other mirrors no longer matter.
    signal?.throwIfAborted();
    try {
      const response = await bookFetch(
        `${mirror}${path}`,
        { signal, headers: HTML_HEADERS },
        20_000,
      );
      if (!response.ok) {
        lastError = `Library Genesis (${new URL(mirror).hostname}) responded with HTTP ${response.status}.`;
        continue;
      }
      const html = await response.text();
      if (cloudflareBlocked(html) || /<title>\s*(Redirecting|\.\.\.)\s*<\/title>/i.test(html)) {
        lastError = `Library Genesis (${new URL(mirror).hostname}) is behind an anti-bot gate.`;
        continue;
      }
      libgenMirror = mirror;
      return html;
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }
  throw new Error(lastError);
}

export async function libgenSearch(
  term: string,
  _offset: number,
  signal?: AbortSignal,
): Promise<OpenBook[]> {
  const html = await libgenGet(
    `/search.php?req=${encodeURIComponent(term)}&language=english`,
    signal,
  );
  const books: OpenBook[] = [];
  for (const row of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const body = row[1];
    const md5 =
      body.match(/md5=([0-9a-fA-F]{32})/)?.[1] ??
      body.match(/data-title="MD5"[^>]*>\s*<a[^>]*>([0-9a-fA-F]{32})/i)?.[1];
    if (!md5) continue;
    const title = decodeEntities(
      body.match(
        /<a[^>]*(?:href="[^"]*(?:book\/index\.php\?md5=|open_book\.php)[^"]*")[^>]*>([\s\S]{0,300}?)<\/a>/,
      )?.[1] ?? "",
    ).replace(/<[^>]+>/g, " ");
    if (!title) continue;
    const author = decodeEntities(
      body.match(/data-title="Author"[^>]*>([\s\S]*?)<\/td>/)?.[1]?.replace(/<[^>]+>/g, " ") ?? "",
    );
    const publisherYear = body.match(/data-title="(Publisher|Year)"[^>]*>([\s\S]*?)<\/td>/g) ?? [];
    books.push({
      id: md5.toLowerCase(),
      title: title.replace(/\s+/g, " ").trim(),
      authors: author ? [author.replace(/\s+/g, " ").trim()] : [],
      subjects: publisherYear
        .map((cell) => decodeEntities(cell.replace(/<[^>]+>/g, "")).trim())
        .filter(Boolean),
      description: "",
    });
  }
  return books;
}

export async function libgenEpub(id: string): Promise<ArrayBuffer> {
  const html = await libgenGet(`/search.php?req=${encodeURIComponent(id)}`); // warms the mirror choice
  void html;
  const response = await safeFetchBytes(
    `${libgenMirror ?? LIBGEN_MIRRORS[0]}/get.php?md5=${encodeURIComponent(id)}`,
    { headers: HTML_HEADERS },
    180_000,
  );
  return checkedEpub(
    Promise.resolve(response),
    "Library Genesis did not return an EPUB for this MD5 — the mirror may only serve other formats.",
  );
}

/* --------------------------------- BookSee ---------------------------------- */

const BOOKSEE_MOBILE = "https://m.booksee.org";
const BOOKSEE_BASE = FMHYS.booksee.base;
/** The live converter blocks until the file is converted; big books can take minutes. */
const BOOKSEE_CONVERT_TIMEOUT_MS = 300_000;

export async function bookseeSearch(
  term: string,
  _offset: number,
  signal?: AbortSignal,
): Promise<OpenBook[]> {
  const response = await bookFetch(
    `${BOOKSEE_MOBILE}/s/?q=${encodeURIComponent(term)}`,
    { signal, headers: HTML_HEADERS },
    30_000,
  );
  if (!response.ok) throw new Error(`BookSee responded with HTTP ${response.status}.`);
  const html = await response.text();
  const books: OpenBook[] = [];
  for (const match of html.matchAll(/<li class="resItemBox[^"]*"[^>]*>([\s\S]*?)<\/li>/g)) {
    const body = match[1];
    const id = body.match(/href="(?:https?:)?\/\/m\.booksee\.org\/book\/([^"?/]+)/)?.[1];
    const title = decodeEntities(body.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? "");
    if (!id || !title) continue;
    const author = decodeEntities(body.match(/<p><strong>([\s\S]*?)<\/strong>/)?.[1] ?? "");
    const format = body.match(/ui-li-count[^>]*>([\s\S]*?)</)?.[1];
    books.push({
      id,
      title: title.replace(/\s+/g, " ").trim(),
      authors: author ? [author.trim()] : [],
      subjects: [],
      description: format?.trim() ?? "",
    });
  }
  return books;
}

export async function bookseeDetail(id: string, signal?: AbortSignal): Promise<OpenBook | null> {
  const response = await bookFetch(
    `${BOOKSEE_BASE}/book/${encodeURIComponent(id)}?force_lang=en`,
    { signal, headers: HTML_HEADERS },
    30_000,
  );
  if (!response.ok) return null;
  const html = await response.text();
  const title = decodeEntities(
    html.match(/itemprop="name"[^>]*>([\s\S]{0,300}?)</)?.[1] ??
      html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] ??
      "",
  );
  if (!title) return null;
  const authors = [
    ...new Set(
      [...html.matchAll(/itemprop="author"[^>]*>([\s\S]{0,200}?)<\/(?:a|span)>/g)]
        .map((match) => decodeEntities(match[1].replace(/<[^>]+>/g, " ")).trim())
        .filter(Boolean),
    ),
  ].slice(0, 6);
  const cover = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  return { id, title: title.trim(), authors, subjects: [], description: "", cover };
}

/** The desktop page's converter spans: origformat/source/convertto attributes. */
function bookseeConverter(html: string): { source: string; inputFormat: string } | null {
  for (const match of html.matchAll(/<span class="converterLink"([^>]*)>/g)) {
    const attribute = attrs(match[1]);
    if (attribute.convertto?.toUpperCase() === "EPUB" && attribute.source)
      return { source: attribute.source, inputFormat: attribute.origformat ?? "" };
  }
  return null;
}

export async function bookseeEpub(id: string): Promise<ArrayBuffer> {
  const response = await bookFetch(
    `${BOOKSEE_BASE}/book/${encodeURIComponent(id)}?force_lang=en`,
    { headers: HTML_HEADERS },
    30_000,
  );
  if (!response.ok) throw new Error(`BookSee responded with HTTP ${response.status}.`);
  const html = await response.text();
  const converter = bookseeConverter(html);
  if (converter) {
    const params = new URLSearchParams({
      source: converter.source,
      output_format: "EPUB",
      input_format: converter.inputFormat || "fb2.zip",
    });
    const converted = await bookFetch(
      `${BOOKSEE_BASE}/cs2/liveconverter/?${params}`,
      { headers: { ...HTML_HEADERS, Accept: "application/json" } },
      BOOKSEE_CONVERT_TIMEOUT_MS,
    );
    if (!converted.ok)
      throw new Error(`BookSee's converter responded with HTTP ${converted.status}.`);
    const json = (await converted.json()) as { url?: string; error?: string };
    if (!json.url) throw new Error(json.error || "BookSee's converter did not return a file.");
    return checkedEpub(
      safeFetchBytes(json.url, undefined, 180_000),
      "BookSee's converted file is not an EPUB.",
    );
  }
  // No EPUB conversion offered: BookSee's native format is FB2, which Harbor cannot read yet.
  const dl = html.match(/href="(?:https?:)?\/\/booksee\.org\/dl\/[^"]+"/)?.[0];
  if (dl)
    throw new Error(
      "BookSee only offers this book as FB2, and Harbor's reader does not open FB2 yet.",
    );
  throw new Error("BookSee shows no download link for this book.");
}

/* ------------------------- WeLib / BDeBooks (best effort) -------------------- */

/** WordPress-style scrapers: search page → linked entries; the article body holds file links. */
async function wordpressSearch(
  siteName: string,
  base: string,
  term: string,
  signal?: AbortSignal,
): Promise<OpenBook[]> {
  const response = await bookFetch(
    `${base}/?s=${encodeURIComponent(term)}`,
    { signal, headers: HTML_HEADERS },
    30_000,
  );
  if (!response.ok) throw new Error(`${siteName} responded with HTTP ${response.status}.`);
  const html = await response.text();
  if (cloudflareBlocked(html)) throw new Error(`${siteName} is behind a Cloudflare challenge.`);
  const books: OpenBook[] = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(
    /<h\d class="[^"]*entry-title[^"]*"[^>]*>\s*<a href="([^"]+)"[^>]*>([\s\S]{0,300}?)<\/a>/g,
  )) {
    const link = match[1];
    const title = decodeEntities(match[2].replace(/<[^>]+>/g, ""));
    if (!title || seen.has(link)) continue;
    seen.add(link);
    books.push({
      id: link,
      title: title.trim(),
      authors: [],
      subjects: [],
      description: "",
      cover: undefined,
    });
  }
  return books;
}

async function wordpressEpub(
  siteName: string,
  base: string,
  pageUrl: string,
): Promise<ArrayBuffer> {
  const response = await bookFetch(
    pageUrl.startsWith("http") ? pageUrl : `${base}${pageUrl}`,
    { headers: HTML_HEADERS },
    30_000,
  );
  if (!response.ok) throw new Error(`${siteName} responded with HTTP ${response.status}.`);
  const html = await response.text();
  if (cloudflareBlocked(html)) throw new Error(`${siteName} is behind a Cloudflare challenge.`);
  const title = decodeEntities(
    html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] ?? "",
  );
  const cover = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  void title;
  void cover;
  // File links in the article body, EPUB first.
  const files = [
    ...new Set(
      [...html.matchAll(/href="(https?:\/\/[^"]+?\.(?:epub|zip))"/gi)]
        .map((match) => match[1])
        .filter((url) => !/\.zip\/|wp-content\/uploads\/.*layout/i.test(url)),
    ),
  ].sort((a, b) => Number(b.endsWith(".epub")) - Number(a.endsWith(".epub")));
  if (!files.length) throw new Error(`${siteName} shows no download link for this book.`);
  let lastError = `${siteName} did not return an EPUB file for this book.`;
  for (const url of files.slice(0, 3)) {
    try {
      const download = await safeFetchBytes(url, undefined, 180_000);
      if (!download.ok) {
        lastError = `${siteName} download responded with HTTP ${download.status}.`;
        continue;
      }
      const buffer = await download.arrayBuffer();
      if (isEpubBytes(buffer)) return buffer;
      lastError = `${siteName}'s file for this book is not an EPUB.`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }
  throw new Error(lastError);
}

export async function welibSearch(
  term: string,
  offset: number,
  signal?: AbortSignal,
): Promise<OpenBook[]> {
  return wordpressSearch("WeLib", FMHYS.welib.base, term, signal).then((books) =>
    books.slice(offset),
  );
}
export const welibEpub = (id: string) => wordpressEpub("WeLib", FMHYS.welib.base, id);

export async function bdebooksSearch(
  term: string,
  offset: number,
  signal?: AbortSignal,
): Promise<OpenBook[]> {
  return wordpressSearch("BDeBooks", `${FMHYS.bdebooks.base}/en/ebooks`, term, signal).then(
    (books) => books.slice(offset),
  );
}
export const bdebooksEpub = (id: string) => wordpressEpub("BDeBooks", FMHYS.bdebooks.base, id);

/* --------------------------------- ManyBooks -------------------------------- */

const MANYBOOKS_OPDS = `${FMHYS.manybooks.base}/opds/index.php`;

function opdsEntries(xml: string): OpenBook[] {
  const books: OpenBook[] = [];
  for (const match of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const body = match[1];
    const id = decodeEntities(body.match(/<id[^>]*>([\s\S]*?)<\/id>/)?.[1] ?? "");
    const title = decodeEntities(body.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? "");
    if (!id || !title) continue;
    const authors = [
      ...body.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/g),
    ].map((found) => decodeEntities(found[1]));
    const summary = decodeEntities(body.match(/<summary[^>]*>([\s\S]*?)<\/summary>/)?.[1] ?? "");
    const cover = body.match(
      /<link[^>]*rel="http:\/\/opds-catalogs\/thumbnail"[^>]*href="([^"]+)"/,
    )?.[1];
    books.push({
      id,
      title: title.trim(),
      authors,
      subjects: [],
      description: summary.slice(0, 500),
      cover,
    });
  }
  return books;
}

async function manybooksFetch(path: string, signal?: AbortSignal): Promise<string> {
  const response = await bookFetch(
    `${MANYBOOKS_OPDS}${path}`,
    { signal, headers: HTML_HEADERS },
    30_000,
  );
  if (!response.ok) throw new Error(`ManyBooks responded with HTTP ${response.status}.`);
  const xml = await response.text();
  if (cloudflareBlocked(xml)) throw new Error("ManyBooks is behind a Cloudflare challenge.");
  return xml;
}

export async function manybooksSearch(
  term: string,
  _offset: number,
  signal?: AbortSignal,
): Promise<OpenBook[]> {
  const path = term.trim() ? `/search.php?q=${encodeURIComponent(term)}` : "/index.php";
  return opdsEntries(await manybooksFetch(path, signal));
}

export async function manybooksEpub(id: string): Promise<ArrayBuffer> {
  // OPDS ids look like "https://manybooks.net/work/<slug>"; the acquisition link is on the entry.
  const xml = await manybooksFetch(`/detail.php?id=${encodeURIComponent(id)}`);
  const href =
    xml.match(/<link[^>]*type="application\/epub\+zip"[^>]*href="([^"]+)"/)?.[1] ??
    xml.match(/<link[^>]*href="([^"]+\.epub)[^"]*"/)?.[1];
  if (!href) throw new Error("ManyBooks shows no EPUB link for this book.");
  return checkedEpub(
    safeFetchBytes(decodeEntities(href), undefined, 180_000),
    "ManyBooks did not return an EPUB file.",
  );
}

/* ---------------------------------- eBookoz --------------------------------- */

/** Browse only: guest search is disabled in its phpBB config and attachments need an account. */
const EBOOKOZ_FORUM = `${FMHYS.ebookoz.base}/viewforum.php?f=34`; // "Latest eBooks"

export async function ebookozPopular(offset: number, signal?: AbortSignal): Promise<OpenBook[]> {
  const response = await bookFetch(
    EBOOKOZ_FORUM,
    { signal, headers: HTML_HEADERS },
    30_000,
  );
  if (!response.ok) throw new Error(`eBookoz responded with HTTP ${response.status}.`);
  const html = await response.text();
  if (cloudflareBlocked(html)) throw new Error("eBookoz is behind a Cloudflare challenge.");
  const books: OpenBook[] = [];
  for (const match of html.matchAll(
    /<a[^>]*class="topictitle"[^>]*href="([^"]+)"[^>]*>([\s\S]{0,300}?)<\/a>/g,
  )) {
    const topicId = match[1].match(/[&?]t=(\d+)/)?.[1];
    const title = decodeEntities(match[2].replace(/<[^>]+>/g, ""));
    if (!topicId || !title) continue;
    books.push({
      id: `oz${topicId}`,
      title: title.trim(),
      authors: [],
      subjects: ["Browse only"],
      description: "eBookoz forum topic — downloads need a free account.",
    });
  }
  return books.slice(offset);
}

export async function ebookozEpub(id: string): Promise<ArrayBuffer> {
  void id;
  throw new Error("eBookoz is browse-only in Harbor: its file attachments require a site account.");
}

/* ------------------------------ dispatch tables ----------------------------- */

export type FmhySearch = (
  term: string,
  offset: number,
  signal?: AbortSignal,
) => Promise<OpenBook[]>;
export type FmhyDetail = (id: string, signal?: AbortSignal) => Promise<OpenBook | null>;
export type FmhyEpub = (id: string) => Promise<ArrayBuffer>;

/** What each FMHY kind can do. `browseOnly` sources list topics but never open a reader. */
export const FMHY_CAPABILITIES: Record<FmhyKind, { search: boolean; browse: boolean }> = {
  zlibrary: { search: true, browse: false },
  libgen: { search: true, browse: false },
  booksee: { search: true, browse: false },
  welib: { search: true, browse: false },
  bdebooks: { search: true, browse: false },
  ebookoz: { search: false, browse: true },
  manybooks: { search: true, browse: true },
};

export function fmhySearchFor(kind: FmhyKind): FmhySearch | null {
  switch (kind) {
    case "zlibrary":
      return zlibrarySearch;
    case "libgen":
      return libgenSearch;
    case "booksee":
      return bookseeSearch;
    case "welib":
      return welibSearch;
    case "bdebooks":
      return bdebooksSearch;
    case "manybooks":
      return manybooksSearch;
    default:
      return null; // ebookoz is browse-only
  }
}

export function fmhyDetailFor(kind: FmhyKind): FmhyDetail | null {
  switch (kind) {
    case "zlibrary":
      return zlibraryDetail;
    case "booksee":
      return bookseeDetail;
    default:
      return null;
  }
}

export async function fmhyEpubFor(kind: FmhyKind, id: string): Promise<ArrayBuffer> {
  switch (kind) {
    case "zlibrary":
      return zlibraryEpub(id);
    case "libgen":
      return libgenEpub(id);
    case "booksee":
      return bookseeEpub(id);
    case "welib":
      return welibEpub(id);
    case "bdebooks":
      return bdebooksEpub(id);
    case "manybooks":
      return manybooksEpub(id);
    default:
      return ebookozEpub(id); // always throws the browse-only message
  }
}
