import type { Meta } from "@/lib/cinemeta";
import {
  addToCollection,
  createCollection,
  readCollections,
  type Collection,
} from "@/lib/collections";
import type { CwCard } from "@/lib/continue-watching";
import { downloadsSnapshot } from "@/lib/download/downloads-store";
import { t } from "@/lib/i18n";
import { releaseText } from "@/lib/release-info";
import { searchCinemeta } from "@/lib/search";
import { libraryIfChanged } from "@/lib/stremio";
import { addToWatchlist, readLocalEntries, watchlistHas } from "@/lib/watchlist";
import type { AssistantAction, AssistantChange, LinkTarget, TitleRef } from "./chat-store";
import { newId } from "./chat-store";
import type { ToolSpec } from "./model-client";

/** What the tools may touch. Navigation comes from the view stack of the window. */
export type ToolContext = {
  authKey: string | null;
  continueWatching: CwCard[];
  signal: AbortSignal;
  openMeta: (meta: Meta) => void;
  /** Goes to a page; returns why it could not (hidden for this profile, PIN-locked), or null. */
  openPage: (page: LinkTarget) => string | null;
  addTitles: (titles: TitleRef[]) => void;
  addLink: (link: LinkTarget) => void;
  setAction: (action: AssistantAction) => void;
  /** Records a change that was applied right away, shown with an Undo button. */
  addChange: (change: AssistantChange) => void;
};

/** Tells the model to report exactly what it changed; the chat shows an Undo button for it. */
const CHANGE_NOTE =
  "Applied right away. Tell the user exactly what changed (names and titles). They can undo it from the card below your reply.";

type Args = Record<string, unknown>;

type ToolDef = {
  spec: ToolSpec;
  running: (args: Args) => string;
  done: (args: Args) => string;
  run: (args: Args, ctx: ToolContext) => Promise<unknown>;
};

export const ASSISTANT_PAGES: readonly LinkTarget[] = [
  "home",
  "library",
  "collections",
  "downloads",
  "discover",
  "music",
  "games",
  "live",
  "sports",
  "anime",
  "manga",
  "ebook",
  "subling",
  "calendar",
  "settings-ai",
];

const titleSchema = {
  type: "object",
  properties: {
    id: { type: "string", description: "Harbor id from an earlier tool result, if known." },
    title: { type: "string" },
    year: { type: "number" },
    type: { type: "string", enum: ["movie", "series"] },
  },
  required: ["title"],
};

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? Math.round(v) : undefined;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

function yearOf(m: { releaseInfo?: string }): string | undefined {
  const y = /\d{4}/.exec(releaseText(m.releaseInfo))?.[0];
  return y || undefined;
}

function refFromMeta(m: Meta): TitleRef | null {
  if (m.type !== "movie" && m.type !== "series") return null;
  return { id: m.id, type: m.type, name: m.name, poster: m.poster, year: yearOf(m) };
}

function metaFromRef(r: TitleRef): Meta {
  return { id: r.id, type: r.type, name: r.name, poster: r.poster };
}

/** Titles seen during this reply, so later tool calls can refer to them by id. */
const seen = new Map<string, TitleRef>();

function remember(refs: TitleRef[]): void {
  for (const r of refs) seen.set(r.id, r);
  if (seen.size > 400) {
    const drop = [...seen.keys()].slice(0, seen.size - 400);
    for (const k of drop) seen.delete(k);
  }
}

async function resolveTitle(args: Args, signal: AbortSignal): Promise<TitleRef | null> {
  const id = str(args.id);
  if (id && seen.has(id)) return seen.get(id) ?? null;
  const title = str(args.title);
  if (!title) return null;
  const wantType = args.type === "series" || args.type === "movie" ? args.type : undefined;
  const wantYear = num(args.year);
  const found = await searchCinemeta(title, signal);
  const pool = [...found.movies, ...found.series];
  const target = norm(title);
  let best: Meta | null = null;
  let bestScore = 0;
  for (const m of pool) {
    const name = norm(m.name ?? "");
    if (!name) continue;
    let score = name === target ? 5 : target.length >= 3 && name.includes(target) ? 3 : 0;
    if (score === 0) continue;
    if (wantType && m.type === wantType) score += 1;
    if (wantYear && yearOf(m) === String(wantYear)) score += 2;
    if (id && m.id === id) score += 3;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  const ref = best ? refFromMeta(best) : null;
  if (ref) remember([ref]);
  return ref;
}

type LibraryEntry = TitleRef & { where: string[]; progress?: number };

async function gatherLibrary(ctx: ToolContext): Promise<LibraryEntry[]> {
  const byId = new Map<string, LibraryEntry>();
  const add = (ref: TitleRef, where: string, progress?: number) => {
    const prev = byId.get(ref.id);
    if (prev) {
      if (!prev.where.includes(where)) prev.where.push(where);
      if (progress != null) prev.progress = progress;
      return;
    }
    byId.set(ref.id, { ...ref, where: [where], progress });
  };
  if (ctx.authKey) {
    const items = await libraryIfChanged(ctx.authKey).catch(() => []);
    for (const item of items) {
      if (item.removed || item.temp) continue;
      if (item.type !== "movie" && item.type !== "series") continue;
      add({ id: item._id, type: item.type, name: item.name, poster: item.poster }, "library");
    }
  }
  for (const e of readLocalEntries()) {
    add({ id: e.id, type: e.type, name: e.name, poster: e.poster }, "watchlist");
  }
  for (const c of readCollections()) {
    for (const item of c.items) {
      if (item.type !== "movie" && item.type !== "series") continue;
      add(
        { id: item.id, type: item.type, name: item.name, poster: item.poster },
        `collection: ${c.name}`,
      );
    }
  }
  for (const c of ctx.continueWatching) {
    add(
      { id: c.id, type: c.type, name: c.name, poster: c.poster },
      "continue watching",
      Math.round(c.progress * 100),
    );
  }
  for (const d of downloadsSnapshot()) {
    if (d.status !== "done" || d.kind === "ebook") continue;
    add({ id: d.metaId, type: d.season != null ? "series" : "movie", name: d.title }, "downloaded");
  }
  return [...byId.values()];
}

function compactEntry(e: LibraryEntry) {
  return {
    id: e.id,
    title: e.name,
    type: e.type,
    year: e.year,
    in: e.where,
    ...(e.progress != null ? { watchedPercent: e.progress } : {}),
  };
}

function findCollection(args: Args): Collection | null {
  const key = str(args.collection);
  if (!key) return null;
  const all = readCollections();
  return (
    all.find((c) => c.id === key) ??
    all.find((c) => c.name.toLowerCase() === key.toLowerCase()) ??
    all.find((c) => c.name.toLowerCase().includes(key.toLowerCase())) ??
    null
  );
}

async function resolveMany(list: unknown, signal: AbortSignal): Promise<TitleRef[]> {
  if (!Array.isArray(list)) return [];
  const refs = await Promise.all(
    list
      .slice(0, 24)
      .map((item) =>
        item && typeof item === "object"
          ? resolveTitle(item as Args, signal).catch(() => null)
          : typeof item === "string"
            ? resolveTitle({ title: item }, signal).catch(() => null)
            : null,
      ),
  );
  const out: TitleRef[] = [];
  const ids = new Set<string>();
  for (const r of refs) {
    if (!r || ids.has(r.id)) continue;
    ids.add(r.id);
    out.push(r);
  }
  return out;
}

const TOOLS: Record<string, ToolDef> = {
  search_library: {
    spec: {
      type: "function",
      function: {
        name: "search_library",
        description:
          "Look through the user's own titles: their library, watchlist, collections, continue watching and finished downloads. Leave query empty to get totals and recent items.",
        parameters: {
          type: "object",
          properties: { query: { type: "string", description: "Words from a title." } },
        },
      },
    },
    running: () => t("Reading your library"),
    done: () => t("Read library"),
    async run(args, ctx) {
      const all = await gatherLibrary(ctx);
      const q = norm(str(args.query));
      if (!q) {
        const counts: Record<string, number> = {};
        for (const e of all) for (const w of e.where) counts[w] = (counts[w] ?? 0) + 1;
        return { total: all.length, counts, recent: all.slice(0, 25).map(compactEntry) };
      }
      const words = str(args.query)
        .toLowerCase()
        .split(/\s+/)
        .map(norm)
        .filter((w) => w.length > 1);
      const hits = all.filter((e) => {
        const name = norm(e.name);
        return name.includes(q) || (words.length > 1 && words.every((w) => name.includes(w)));
      });
      remember(hits);
      return { matches: hits.slice(0, 40).map(compactEntry), totalMatches: hits.length };
    },
  },
  search_catalog: {
    spec: {
      type: "function",
      function: {
        name: "search_catalog",
        description: "Search the movie and series catalog for titles by name.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string" },
            type: { type: "string", enum: ["movie", "series"] },
          },
          required: ["query"],
        },
      },
    },
    running: (a) => t('Searching for "{q}"', { q: str(a.query).slice(0, 40) }),
    done: (a) => t('Searched for "{q}"', { q: str(a.query).slice(0, 40) }),
    async run(args, ctx) {
      const res = await searchCinemeta(str(args.query), ctx.signal);
      const type = args.type;
      const list = [...res.movies, ...res.series]
        .filter((m) => !type || m.type === type)
        .map(refFromMeta)
        .filter((r): r is TitleRef => r !== null)
        .slice(0, 16);
      remember(list);
      return {
        results: list.map((r) => ({ id: r.id, title: r.name, type: r.type, year: r.year })),
      };
    },
  },
  show_titles: {
    spec: {
      type: "function",
      function: {
        name: "show_titles",
        description:
          "Show poster cards for titles under your answer. Use it whenever you recommend or point to specific titles.",
        parameters: {
          type: "object",
          properties: { titles: { type: "array", items: titleSchema } },
          required: ["titles"],
        },
      },
    },
    running: () => t("Finding posters"),
    done: () => t("Found posters"),
    async run(args, ctx) {
      const refs = await resolveMany(args.titles, ctx.signal);
      ctx.addTitles(refs);
      return { shown: refs.map((r) => `${r.name}${r.year ? ` (${r.year})` : ""}`) };
    },
  },
  list_collections: {
    spec: {
      type: "function",
      function: {
        name: "list_collections",
        description: "List the user's collections with their item counts.",
        parameters: { type: "object", properties: {} },
      },
    },
    running: () => t("Reading your collections"),
    done: () => t("Read collections"),
    async run(_args, ctx) {
      ctx.addLink("collections");
      const all = readCollections();
      return {
        count: all.length,
        collections: all.map((c) => ({
          id: c.id,
          name: c.name,
          items: c.items.length,
          sample: c.items.slice(0, 6).map((i) => i.name),
        })),
      };
    },
  },
  create_collection: {
    spec: {
      type: "function",
      function: {
        name: "create_collection",
        description:
          "Create a new collection, optionally filled with titles. This is a personal change and applies right away.",
        parameters: {
          type: "object",
          properties: {
            name: { type: "string" },
            titles: { type: "array", items: titleSchema },
          },
          required: ["name"],
        },
      },
    },
    running: (a) => t('Creating "{name}"', { name: str(a.name).slice(0, 40) }),
    done: (a) => t('Created "{name}"', { name: str(a.name).slice(0, 40) }),
    async run(args, ctx) {
      const id = createCollection(str(args.name));
      if (!id) return { error: "Could not create it. The name is empty or the limit is reached." };
      const refs = await resolveMany(args.titles, ctx.signal);
      const added: string[] = [];
      const items: AssistantChange["items"] = [];
      for (const r of refs) {
        const res = addToCollection(id, { id: r.id, type: r.type, name: r.name, poster: r.poster });
        if (res.status === "added") {
          added.push(r.name);
          items.push({ id: r.id, name: r.name });
        }
      }
      ctx.addChange({
        id: newId(),
        kind: "collection-created",
        collectionId: id,
        collectionName: str(args.name),
        items,
        state: "applied",
      });
      ctx.addLink("collections");
      if (refs.length > 0) ctx.addTitles(refs);
      return { created: str(args.name), id, added, note: CHANGE_NOTE };
    },
  },
  add_to_collection: {
    spec: {
      type: "function",
      function: {
        name: "add_to_collection",
        description:
          "Add titles to one of the user's existing collections (by name or id). Personal change, applies right away.",
        parameters: {
          type: "object",
          properties: {
            collection: { type: "string" },
            titles: { type: "array", items: titleSchema },
          },
          required: ["collection", "titles"],
        },
      },
    },
    running: () => t("Adding to the collection"),
    done: () => t("Added to the collection"),
    async run(args, ctx) {
      const col = findCollection(args);
      if (!col) return { error: "No collection with that name." };
      const refs = await resolveMany(args.titles, ctx.signal);
      const added: string[] = [];
      const skipped: string[] = [];
      const items: AssistantChange["items"] = [];
      for (const r of refs) {
        const res = addToCollection(col.id, {
          id: r.id,
          type: r.type,
          name: r.name,
          poster: r.poster,
        });
        (res.status === "added" ? added : skipped).push(r.name);
        if (res.status === "added") items.push({ id: r.id, name: r.name });
      }
      if (items.length > 0) {
        ctx.addChange({
          id: newId(),
          kind: "collection-added",
          collectionId: col.id,
          collectionName: col.name,
          items,
          state: "applied",
        });
      }
      ctx.addLink("collections");
      if (refs.length > 0) ctx.addTitles(refs);
      return { collection: col.name, added, skipped, note: added.length ? CHANGE_NOTE : undefined };
    },
  },
  add_to_watchlist: {
    spec: {
      type: "function",
      function: {
        name: "add_to_watchlist",
        description: "Save a title to the user's watchlist. Personal change, applies right away.",
        parameters: titleSchema,
      },
    },
    running: () => t("Saving to your watchlist"),
    done: () => t("Saved to your watchlist"),
    async run(args, ctx) {
      const ref = await resolveTitle(args, ctx.signal);
      if (!ref) return { error: "Title not found." };
      if (watchlistHas(ref.id)) {
        ctx.addTitles([ref]);
        return { alreadySaved: ref.name };
      }
      addToWatchlist({ id: ref.id, type: ref.type, name: ref.name, poster: ref.poster });
      ctx.addChange({
        id: newId(),
        kind: "watchlist-added",
        items: [{ id: ref.id, name: ref.name }],
        state: "applied",
      });
      ctx.addTitles([ref]);
      return { saved: ref.name, note: CHANGE_NOTE };
    },
  },
  list_downloads: {
    spec: {
      type: "function",
      function: {
        name: "list_downloads",
        description: "List the user's downloads with their status and progress.",
        parameters: { type: "object", properties: {} },
      },
    },
    running: () => t("Checking your downloads"),
    done: () => t("Checked downloads"),
    async run(_args, ctx) {
      ctx.addLink("downloads");
      const all = downloadsSnapshot();
      const counts: Record<string, number> = {};
      for (const d of all) counts[d.status] = (counts[d.status] ?? 0) + 1;
      return {
        total: all.length,
        counts,
        items: all.slice(0, 30).map((d) => ({
          title: d.title,
          episode: d.subtitle ?? undefined,
          status: d.status,
          percent: d.totalBytes ? Math.round((d.receivedBytes / d.totalBytes) * 100) : undefined,
          sizeMb: d.totalBytes ? Math.round(d.totalBytes / 1048576) : undefined,
          error: d.error ?? undefined,
        })),
      };
    },
  },
  prepare_download: {
    spec: {
      type: "function",
      function: {
        name: "prepare_download",
        description:
          "Prepare a download for the user to confirm. It never starts by itself: the user sees a card with Confirm and Not now. Series need a season and an episode.",
        parameters: {
          type: "object",
          properties: {
            ...titleSchema.properties,
            season: { type: "number" },
            episode: { type: "number" },
          },
          required: ["title"],
        },
      },
    },
    running: () => t("Preparing the download"),
    done: () => t("Prepared the download"),
    async run(args, ctx) {
      const ref = await resolveTitle(args, ctx.signal);
      if (!ref) return { error: "Title not found." };
      const season = num(args.season);
      const episode = num(args.episode);
      if (ref.type === "series" && (season == null || episode == null)) {
        return { error: "Ask the user which season and episode to download." };
      }
      ctx.setAction({
        kind: "download",
        id: newId(),
        title: ref,
        season: ref.type === "series" ? season : undefined,
        episode: ref.type === "series" ? episode : undefined,
        state: "pending",
      });
      ctx.addLink("downloads");
      return {
        status: "waiting_for_user_confirmation",
        note: "Tell the user it is ready for their review and has not started yet.",
      };
    },
  },
  open_title: {
    spec: {
      type: "function",
      function: {
        name: "open_title",
        description: "Open a title's page in Harbor. Only when the user asks to open or go to it.",
        parameters: titleSchema,
      },
    },
    running: () => t("Opening the title"),
    done: () => t("Opened the title"),
    async run(args, ctx) {
      const ref = await resolveTitle(args, ctx.signal);
      if (!ref) return { error: "Title not found." };
      ctx.openMeta(metaFromRef(ref));
      return { opened: ref.name };
    },
  },
  open_page: {
    spec: {
      type: "function",
      function: {
        name: "open_page",
        description:
          "Go to a section of Harbor. Only when the user asks to go there. settings-ai is the AI settings.",
        parameters: {
          type: "object",
          properties: { page: { type: "string", enum: [...ASSISTANT_PAGES] } },
          required: ["page"],
        },
      },
    },
    running: () => t("Opening the page"),
    done: () => t("Opened the page"),
    async run(args, ctx) {
      const page = ASSISTANT_PAGES.find((p) => p === args.page);
      if (!page) return { error: "Unknown page." };
      const error = ctx.openPage(page);
      if (error) return { error };
      return { opened: page };
    },
  },
};

export const TOOL_SPECS: ToolSpec[] = Object.values(TOOLS).map((d) => d.spec);

/** The tool list with open_page limited to the pages this profile may open. */
export function toolSpecsFor(pages: readonly LinkTarget[]): ToolSpec[] {
  if (pages.length === 0) return TOOL_SPECS.filter((spec) => spec.function.name !== "open_page");
  return TOOL_SPECS.map((spec) => {
    if (spec.function.name !== "open_page") return spec;
    return {
      ...spec,
      function: {
        ...spec.function,
        parameters: {
          type: "object",
          properties: { page: { type: "string", enum: [...pages] } },
          required: ["page"],
        },
      },
    };
  });
}

export function toolLabel(name: string, args: Args, phase: "running" | "done"): string {
  const def = TOOLS[name];
  if (!def) return t("Used a tool");
  return phase === "running" ? def.running(args) : def.done(args);
}

export async function runTool(name: string, args: Args, ctx: ToolContext): Promise<unknown> {
  const def = TOOLS[name];
  if (!def) return { error: `Unknown tool ${name}.` };
  return def.run(args, ctx);
}

/** A short picture of the user's data for models that cannot call tools. */
export async function librarySnapshot(ctx: ToolContext): Promise<string> {
  const all = await gatherLibrary(ctx).catch(() => [] as LibraryEntry[]);
  const collections = readCollections().map((c) => `${c.name} (${c.items.length})`);
  const downloads = downloadsSnapshot();
  const lines = [
    `Collections: ${collections.join(", ") || "none"}`,
    `Downloads: ${downloads.length} (${downloads.filter((d) => d.status === "downloading").length} running)`,
    `Library titles (${all.length}): ${all
      .slice(0, 150)
      .map((e) => `${e.name}${e.year ? ` (${e.year})` : ""}`)
      .join("; ")}`,
  ];
  return lines.join("\n");
}
