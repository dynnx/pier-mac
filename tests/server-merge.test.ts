import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeValues } from "@/lib/server/merge";
import { offOnServer, pageOffOnServer, serverHasAudioChoice } from "@/lib/server/info";

test("both browsers' changes to one value are kept", () => {
  const base = { theme: "dark", volume: 1, old: true };
  const mine = { theme: "light", volume: 1 };
  const theirs = { theme: "dark", volume: 0.5, old: true };
  assert.deepEqual(mergeValues(base, mine, theirs), { theme: "light", volume: 0.5 });
});

test("lists are joined by id, and what was removed stays removed", () => {
  const item = (id: string, at = 0) => ({ id, at });
  const base = [item("a"), item("b"), item("c")];
  const mine = [item("new"), item("a"), item("b")];
  const theirs = [item("a", 5), item("b"), item("c"), item("d")];
  assert.deepEqual(
    (mergeValues(base, mine, theirs) as { id: string; at: number }[])
      .map((x) => x.id + x.at)
      .sort(),
    ["a5", "b0", "d0", "new0"],
  );
});

test("a fresh value here wins when both changed the same thing", () => {
  assert.equal(mergeValues(1, 2, 3), 2);
});

test("outside the server version nothing is hidden or added", () => {
  assert.equal(offOnServer("downloads"), false);
  assert.equal(serverHasAudioChoice({ audioTracks: [1, 2] }), false);
});

test("the server hides what needs the app, and keeps the Anime page", () => {
  const page = globalThis as { window?: unknown };
  const before = page.window;
  page.window = { __HARBOR_SERVER__: { version: "0" } };
  try {
    assert.equal(pageOffOnServer("downloads"), true);
    assert.equal(pageOffOnServer("anime"), false);
    assert.equal(offOnServer("anime"), true);
  } finally {
    page.window = before;
  }
});
