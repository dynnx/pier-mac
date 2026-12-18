import assert from "node:assert/strict";
import test from "node:test";
import {
  applyHomeRowCustomization,
  leadWithUnplacedRows,
  moveShownRow,
  resetHomeRows,
  type HomeRowCustomization,
} from "../src/lib/home-customization.ts";
import {
  dropHomeRepeats,
  homeTop10,
  orderHomeDefaults,
  splitHomeDefaults,
  usesHomeDefaults,
} from "../src/lib/home-defaults.ts";
import { watchedSeeds } from "../src/lib/home-seeds.ts";
import type { LibraryItem } from "../src/lib/stremio.ts";
import type { HomeRow } from "../src/views/home/home-types.ts";

const meta = (id: string, name = id) => ({ id, name, type: "movie" as const });
const titles = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => meta(`t${from + i}`));
const row = (key: string, metas: HomeRow["metas"] = [], more: Partial<HomeRow> = {}): HomeRow => ({
  key,
  type: "movie",
  name: key,
  metas,
  page: 1,
  hasMore: false,
  ...more,
});
const keys = (rows: HomeRow[]) => rows.map((r) => r.key);

test("with TMDB the rows open in the default order, and the rest follow as they came", () => {
  const rows = [
    ...["home-manga", "new-episodes", "coming-up", "home-sports", "library-groups", "source-1"],
    ...["christmas-picks", "list-1", "pinned:1", "harbor-watchlist", "trakt-upcoming"],
    ...["tmdb-trending-movies", "tmdb-popular-movies", "tmdb-popular-tv", "addon-1"],
    ...["anime-airing", "anime-season", "tmdb-hidden-gems", "tmdb-top10-mix"],
    "because-you-watched",
  ].map((key) => row(key));
  const [top, middle, rest] = splitHomeDefaults(orderHomeDefaults(rows));
  assert.deepEqual(keys(top), [
    ...["home-manga", "new-episodes", "coming-up", "home-sports", "christmas-picks"],
    ...["library-groups", "source-1", "list-1", "pinned:1"],
  ]);
  assert.deepEqual(keys(middle), [
    ...["tmdb-top10-mix", "because-you-watched", "anime-season"],
    ...["tmdb-popular-movies", "tmdb-popular-tv", "tmdb-hidden-gems"],
  ]);
  assert.deepEqual(keys(rest), [
    ...["harbor-watchlist", "trakt-upcoming", "tmdb-trending-movies", "addon-1", "anime-airing"],
  ]);
});

test("without TMDB the rows that need no key take the same places", () => {
  const rows = ["cm-drama", "cm-trending-tv", "cm-popular", "cm-top-movies", "because-you-watched"];
  const out = orderHomeDefaults(rows.map((key) => row(key)));
  assert.deepEqual(keys(out), [
    ...["cm-top-movies", "because-you-watched", "cm-popular", "cm-trending-tv", "cm-drama"],
  ]);
  assert.equal(out[0].rank, true);
});

test("an order saved before these rows is left alone; one saved with them is followed", () => {
  const none = resetHomeRows();
  assert.equal(usesHomeDefaults(none), true);
  assert.equal(usesHomeDefaults({ ...none, hidden: ["tmdb-popular-tv"] }), true);
  assert.equal(usesHomeDefaults({ ...none, order: ["tmdb-popular-tv", "coming-up"] }), false);
  const moved = { ...none, order: ["tmdb-popular-tv", "because-you-watched", "tmdb-top10-mix"] };
  assert.equal(usesHomeDefaults(moved), true);
  const rows = orderHomeDefaults(moved.order.map((key) => row(key)));
  assert.deepEqual(keys(applyHomeRowCustomization(rows, moved)), moved.order);
});

test("hidden and renamed rows stay that way", () => {
  const custom = {
    ...resetHomeRows(),
    hidden: ["tmdb-popular-movies"],
    renamed: { "tmdb-popular-tv": "Shows" },
  };
  const rows = orderHomeDefaults(["tmdb-popular-tv", "tmdb-popular-movies"].map((k) => row(k)));
  const out = applyHomeRowCustomization(rows, custom);
  assert.deepEqual(keys(out), ["tmdb-popular-tv"]);
  assert.equal(out[0].name, "Shows");
});

test("a catalog row leaves out what the hero or a row above it shows", () => {
  const rows = [
    row("list-1", titles(0, 5), { noDedup: true }),
    row("tmdb-top10-mix", titles(0, 20), { rank: true, noDedup: true }),
    row("because-you-watched", titles(5, 12), { noDedup: true }),
    row("tmdb-popular-movies", titles(15, 10)),
    row("tmdb-hidden-gems", titles(20, 6), { noDedup: true }),
  ];
  const out = dropHomeRepeats(rows, resetHomeRows(), [meta("t24")]);
  const ids = (key: string) => out.find((r) => r.key === key)?.metas.map((m) => m.id);
  assert.equal(ids("list-1")?.length, 5);
  assert.equal(ids("tmdb-top10-mix")?.length, 20, "a Top 10 keeps its numbers");
  assert.deepEqual(ids("because-you-watched"), titles(10, 7).map((m) => m.id));
  assert.deepEqual(ids("tmdb-popular-movies"), titles(17, 7).map((m) => m.id));
  assert.equal(ids("tmdb-hidden-gems"), undefined, "too little left to make a row");
});

test("the same title under another id counts as a repeat", () => {
  const rows = [
    row("tmdb-top10-mix", [meta("tmdb:movie:1", "Dune: Part Two"), ...titles(1, 9)]),
    row("tmdb-popular-movies", [meta("tt15239678", "Dune Part Two"), ...titles(20, 5)]),
  ];
  const out = dropHomeRepeats(rows, resetHomeRows());
  assert.deepEqual(out[1].metas.map((m) => m.id), titles(20, 5).map((m) => m.id));
});

test("a Top 10 somebody hid does not come back as another row", () => {
  const rows = ["tmdb-top10-mix", "tmdb-popular-movies", "tmdb-trending-movies"];
  const out = dropHomeRepeats(
    rows.map((key, i) => row(key, titles(i * 20, 12))),
    { order: [], hidden: ["top10"] },
  );
  assert.deepEqual(keys(out), ["tmdb-popular-movies"]);
});

test("the poster badge follows the Top 10 row", () => {
  assert.equal(homeTop10([row("cm-popular", titles(0, 20))]).length, 0);
  assert.equal(homeTop10([row("tmdb-top10-mix", titles(0, 20))]).length, 10);
});

const item = (id: string, lastWatched: string, more: Partial<LibraryItem> = {}): LibraryItem => ({
  _id: id,
  type: "movie",
  name: id,
  state: { timeOffset: 1, duration: 10, lastWatched },
  removed: false,
  temp: false,
  _ctime: "",
  _mtime: "",
  ...more,
});

test("because you watched: the newest watched title leads, saved-only titles never do", () => {
  const saved = item("saved", "", { state: undefined, _mtime: "2026-12-18T00:00:00Z" });
  const seeds = watchedSeeds(
    [item("watching", "2026-12-10T00:00:00Z")],
    [
      saved,
      item("finished", "2026-12-12T00:00:00Z"),
      item("gone", "2026-12-17T00:00:00Z", { removed: true }),
      item("channel", "2026-12-17T00:00:00Z", { type: "tv" }),
      item("watching", "2026-12-10T00:00:00Z"),
    ],
  );
  assert.deepEqual(
    seeds.map((seed) => seed.id),
    ["finished", "watching"],
  );
});

test("moving any row lands where Home shows it, whatever order was saved before", () => {
  const leads = ["home-manga", "new-episodes", "coming-up"].map((key) => row(key));
  const rows = [...leads, ...["a", "b", "c"].map((key) => row(key))];
  for (const order of [[], ["b", "a"], ["b", "a", "c"], ["new-episodes", "a", "b", "c"]]) {
    const saved = { order, hidden: [], renamed: {} } as unknown as HomeRowCustomization;
    const list = (custom: HomeRowCustomization) =>
      applyHomeRowCustomization(rows, leadWithUnplacedRows(custom, leads), true);
    const before = list(saved).map((row) => row.key);
    for (const key of before) {
      for (const delta of [-1, 1] as const) {
        const want = before.slice();
        const at = want.indexOf(key);
        if (want[at + delta]) [want[at], want[at + delta]] = [want[at + delta], want[at]];
        const moved = moveShownRow(saved, leads, list(saved), key, delta);
        const got = list(moved).map((row) => row.key);
        assert.deepEqual(got, want, `${key} ${delta} from ${order.join()}`);
      }
    }
  }
});
