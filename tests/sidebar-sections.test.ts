import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  NAV_SECTIONS,
  navSection,
  resolveSidebarNavigation,
} from "../src/chrome/navigation-policy.ts";

const policy = { kid: false, showPlaylistsTab: true, hideContent: {}, locked: false, hiddenTabs: {} };

test("the sidebar groups pages into sections, Home, Anime and Manga first", () => {
  const ids = ["discover", "settings", "games", "home", "catalogs", "library", "manga", "movies", "anime"];
  const items = ids.map((id) => ({ id, view: id, label: id }));
  const result = resolveSidebarNavigation(items, { order: [], hidden: [], renamed: {} }, policy);
  assert.deepEqual(
    result.map((entry) => entry.item.id),
    ["home", "manga", "anime", "movies", "games", "library", "discover", "catalogs", "settings"],
  );
  assert.deepEqual(
    result.map((entry) => entry.section),
    ["main", "main", "main", "watch", "more", "library", "explore", "explore", "manage"],
  );
});

test("the owner's order decides the order inside a section, not across sections", () => {
  const items = ["home", "anime", "manga", "discover", "catalogs"].map((id) => ({ id, view: id, label: id }));
  const result = resolveSidebarNavigation(
    items,
    { order: ["discover", "manga", "catalogs", "home", "anime"], hidden: [], renamed: {} },
    policy,
  );
  assert.deepEqual(
    result.map((entry) => entry.item.id),
    ["manga", "home", "anime", "discover", "catalogs"],
  );
});

test("every menu page has a section, and the default list follows the sections", () => {
  const source = readFileSync(new URL("../src/chrome/nav-items.tsx", import.meta.url), "utf8");
  const list = source.slice(source.indexOf("NAV_ITEMS_ALL"), source.indexOf("export const NAV_ITEMS"));
  const ids = [...list.matchAll(/\bid: "([a-z-]+)"/g)].map((match) => match[1]);
  const rank = ids.map((id) => NAV_SECTIONS.indexOf(navSection(id)));
  assert.deepEqual(rank, [...rank].sort((a, b) => a - b));
});

test("Harbor Server leaves out Games and Music, which need the installed app", () => {
  const info = readFileSync(new URL("../src/lib/server/info.ts", import.meta.url), "utf8");
  assert.match(info, /id === "games"/);
  const install = readFileSync(new URL("../src/lib/features/install.ts", import.meta.url), "utf8");
  assert.match(install, /ON_SERVER: InstallFeatures = \{ \.\.\.DEFAULTS, games: false, music: false \}/);
});
