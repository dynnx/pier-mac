import assert from "node:assert/strict";
import test from "node:test";
import {
  coversOfManifest,
  coversOfPlugin,
  LinkError,
  readAddonJson,
} from "../src/lib/addons-store/link-kind.ts";
import { planLink, readAddonLink, type LinkFetch } from "../src/lib/addons-store/read-link.ts";

const AT = "https://x.test/list.json";
const problemOf = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    if (error instanceof LinkError) return error.problem;
    throw error;
  }
  return "none";
};
const seanime = (type: string, more = {}) => ({
  id: type,
  name: `One ${type}`,
  version: "1.0.0",
  type,
  language: "javascript",
  manifestURI: `https://x.test/${type}.json`,
  ...more,
});
const stremio = {
  id: "com.sample",
  name: "Sample",
  version: "1.0.0",
  logo: "/logo.png",
  resources: ["stream"],
  types: ["movie", "series"],
  catalogs: [],
};

test("a Stremio manifest", () => {
  const found = readAddonJson(stremio, "https://x.test/manifest.json");
  assert.equal(found.family, "stremio");
  assert.equal(found.goesTo, "stremio");
  assert.equal(found.icon, "https://x.test/logo.png");
  assert.deepEqual(found.covers, ["video"]);
  assert.equal(found.isList, false);
});

test("what a Stremio add-on covers comes from its manifest", () => {
  const covers = (more: object) => coversOfManifest({ ...stremio, ...more });
  assert.deepEqual(covers({ resources: ["subtitles"] }), ["subtitles"]);
  assert.deepEqual(covers({ resources: [{ name: "stream", types: ["movie"] }, "subtitles"] }), [
    "video",
    "subtitles",
  ]);
  assert.deepEqual(covers({ types: ["tv"] }), ["live"]);
  assert.deepEqual(covers({ types: ["movie", "series", "anime"] }), ["video", "anime"]);
  assert.deepEqual(covers({ types: ["series"], idPrefixes: ["kitsu:"] }), ["anime"]);
  assert.deepEqual(covers({ types: ["other"] }), []);
  assert.deepEqual(coversOfManifest(null), []);
});

test("a Seanime extension, and a mixed Seanime list", () => {
  const one = readAddonJson(seanime("manga-provider"), AT);
  assert.deepEqual(
    [one.family, one.goesTo, one.covers, one.isList, one.name],
    ["seanime", "stream", ["manga"], false, "One manga-provider"],
  );
  const many = readAddonJson(
    [
      seanime("manga-provider"),
      seanime("onlinestream-provider"),
      seanime("anime-torrent-provider"),
      seanime("plugin"),
    ],
    AT,
  );
  assert.deepEqual(many.covers, ["manga", "anime"]);
  assert.equal(many.entries.length, 3);
  assert.equal(many.isList, true);
});

test("a Seanime list with nothing Harbor can run says so", () => {
  assert.equal(
    problemOf(() => readAddonJson([seanime("plugin")], AT)),
    "cannot-run",
  );
});

test("Harbor's own lists, by kind", () => {
  const repo = (type?: string) => ({
    type,
    name: "Mine",
    plugins: [{ id: "a", name: "A", version: "1", entry: "a.js", icon: "a.png" }],
  });
  const read = (type?: string) => {
    const found = readAddonJson(repo(type), "https://x.test/repo/manifest.json");
    return [found.family, found.goesTo, found.covers, found.entries.length];
  };
  assert.deepEqual(read("ebook"), ["harbor", "ebook", ["books"], 1]);
  assert.deepEqual(read("manga"), ["harbor", "manga", ["manga"], 1]);
  assert.deepEqual(read("stream"), ["harbor", "stream", ["video"], 1]);
  assert.deepEqual(read(), ["harbor", "ask", [], 1]);
});

test("lists made for other apps", () => {
  const family = (json: unknown) => {
    const found = readAddonJson(json, AT);
    return [found.family, found.goesTo, found.covers];
  };
  assert.deepEqual(
    family([
      {
        id: "n",
        name: "N",
        site: "https://n.test/",
        url: "https://x.test/n.js",
        lang: "English",
      },
    ]),
    ["lnreader", "ebook", ["books"]],
  );
  assert.deepEqual(family({ scrapers: [{ id: "p", name: "P", filename: "p.js" }] }), [
    "script",
    "stream",
    ["video"],
  ]);
  assert.deepEqual(family([{ id: "p", name: "P", filename: "p.js" }]), [
    "script",
    "stream",
    ["video"],
  ]);
  assert.deepEqual(family([{ name: "C", url: "https://x.test/c.cs3", internalName: "C" }]), [
    "android",
    "stream",
    ["video"],
  ]);
  assert.deepEqual(
    family({
      name: "L",
      sources: [{ id: "a", name: "A", version: 1, downloadURL: "sources/a.aix" }],
    }),
    ["aidoku", "manga", ["manga"]],
  );
  assert.deepEqual(
    family([
      {
        name: "M",
        baseUrl: "https://m.test",
        sourceCodeUrl: "https://x.test/m.js",
        sourceCodeLanguage: 1,
      },
    ]),
    ["mangayomi", "manga", ["manga"]],
  );
});

test("a Sora module is not taken for a video site", () => {
  const sora = readAddonJson(
    {
      sourceName: "S",
      iconUrl: "https://x.test/i.png",
      author: { name: "A" },
      version: "1.0.0",
      language: "English",
      streamType: "HLS",
      baseUrl: "https://s.test/",
      searchBaseUrl: "https://s.test/?q=%s",
      scriptUrl: "https://x.test/s.js",
      type: "anime",
      asyncJS: true,
    },
    AT,
  );
  assert.equal(sora.family, "sora");
  assert.deepEqual(sora.covers, ["anime"]);
});

test("a video site, and a list of them", () => {
  const site = readAddonJson(
    { name: "Pond", scriptUrl: "./pond.js", version: 1, packages: ["Http"] },
    "https://x.test/PondConfig.json",
  );
  assert.deepEqual([site.family, site.goesTo, site.covers], ["grayjay", "site", ["sites"]]);
  const list = readAddonJson([{ name: "Pond", sourceUrl: "https://x.test/PondConfig.json" }], AT);
  assert.equal(list.goesTo, "site-list");
  assert.equal(list.entries[0].link, "https://x.test/PondConfig.json");
});

test("lists Harbor can't use are named, and the rest is unknown", () => {
  assert.equal(
    problemOf(() => readAddonJson([{ name: "X", pkg: "a.b", apk: "x.apk" }], AT)),
    "mihon",
  );
  assert.equal(
    problemOf(() =>
      readAddonJson({ sources: [{ id: "a", name: "A", contentRating: "SAFE" }] }, AT),
    ),
    "paperback",
  );
  assert.equal(
    problemOf(() =>
      readAddonJson(
        [
          {
            name: "D",
            baseUrl: "https://d.test",
            sourceCodeUrl: "https://x.test/d.dart",
            sourceCodeLanguage: 0,
          },
        ],
        AT,
      ),
    ),
    "cannot-run",
  );
  for (const json of [
    undefined,
    null,
    4,
    "text",
    {},
    [],
    { hello: "world" },
    [{ name: "x", url: "https://x.test/" }],
  ])
    assert.equal(
      problemOf(() => readAddonJson(json, AT)),
      "unknown",
    );
});

test("what a plugin covers", () => {
  assert.deepEqual(coversOfPlugin("stream", "seanime-torrent", ["movie", "series"]), ["anime"]);
  assert.deepEqual(coversOfPlugin("stream", "android-extension", ["Movie", "Anime", "TvSeries"]), [
    "video",
    "anime",
  ]);
  assert.deepEqual(coversOfPlugin("stream", "harbor"), ["video"]);
  assert.deepEqual(coversOfPlugin("ebook", "lnreader"), ["books"]);
});

test("where a pasted link is looked up", () => {
  assert.deepEqual(planLink(" stremio://x.test/a/manifest.json "), {
    only: "stremio",
    addresses: ["https://x.test/a/manifest.json"],
  });
  assert.deepEqual(planLink("http://192.168.1.5:7000").addresses, [
    "http://192.168.1.5:7000/manifest.json",
  ]);
  assert.deepEqual(planLink("grayjay://plugin/https://x.test/PondConfig.json"), {
    only: "site",
    addresses: ["https://x.test/PondConfig.json"],
  });
  assert.equal(
    planLink("https://x.test/opts/configure").addresses[0],
    "https://x.test/opts/manifest.json",
  );
  assert.deepEqual(planLink("x.test/list.json").addresses, ["https://x.test/list.json"]);
  assert.ok(
    planLink("https://github.com/me/repo").addresses.includes(
      "https://raw.githubusercontent.com/me/repo/HEAD/manifest.json",
    ),
  );
  assert.equal(
    problemOf(() => planLink("  ")),
    "empty",
  );
  assert.equal(
    problemOf(() => planLink("not a link")),
    "bad-link",
  );
  assert.equal(
    problemOf(() => planLink("hello")),
    "bad-link",
  );
  assert.equal(
    problemOf(() => planLink("cloudstreamrepo://x.test/repo.json")),
    "app-link",
  );
});

const web = (pages: Record<string, unknown>): LinkFetch & { asked: string[] } => {
  const asked: string[] = [];
  const get = async (url: string) => {
    asked.push(url);
    if (!(url in pages)) throw new Error("HTTP 404");
    return pages[url];
  };
  return { json: get, manifest: get, asked };
};

test("a link is followed until something answers with an add-on", async () => {
  const pages = web({
    "https://github.com/me/repo/manifest.json": undefined,
    "https://raw.githubusercontent.com/me/repo/HEAD/manifest.json": {
      type: "manga",
      name: "Mine",
      plugins: [{ id: "a", name: "A", entry: "a.js" }],
    },
  });
  const found = await readAddonLink("https://github.com/me/repo", pages);
  assert.equal(found.goesTo, "manga");
  assert.equal(found.url, "https://raw.githubusercontent.com/me/repo/HEAD/manifest.json");
});

test("a Seanime repository is read through to what is in it", async () => {
  const found = await readAddonLink(
    "https://x.test/repo.json",
    web({
      "https://x.test/repo.json": {
        urls: ["https://x.test/a.json", "https://x.test/gone.json"],
      },
      "https://x.test/a.json": seanime("manga-provider"),
    }),
  );
  assert.deepEqual(found.covers, ["manga"]);
  assert.deepEqual(
    found.entries.map((e) => e.name),
    ["One manga-provider"],
  );
  assert.equal(found.url, "https://x.test/repo.json");
});

test("the clearest reason is the one given", async () => {
  const fails = async (link: string, pages: Record<string, unknown>) => {
    try {
      await readAddonLink(link, web(pages));
      return "none";
    } catch (error) {
      return (error as LinkError).problem;
    }
  };
  assert.equal(await fails("https://x.test/a.json", {}), "no-answer");
  assert.equal(
    await fails("https://x.test/a.json", { "https://x.test/a.json": { a: 1 } }),
    "unknown",
  );
  assert.equal(
    await fails("https://x.test/a.json", {
      "https://x.test/a.json": [{ name: "X", pkg: "p", apk: "a" }],
    }),
    "mihon",
  );
  assert.equal(
    await fails("http://192.168.1.5/m.json", {
      "http://192.168.1.5/m.json/manifest.json": [seanime("manga-provider")],
    }),
    "unknown",
  );
});
