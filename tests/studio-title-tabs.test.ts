import assert from "node:assert/strict";
import test from "node:test";
import type { Frame } from "../src/lib/view.tsx";
import {
  clearTitleTabs,
  closeAllTitleTabs,
  closeTitleTab,
  openTitleTab,
  setTitleTabsMinimized,
  showTitleTab,
  titleTabsState,
} from "../src/views/detail/studio/title-panel-store.ts";

const home = { kind: "home" } as Frame;
const meta = (id: string) => ({ id, type: "movie", name: id }) as never;
const frame = (id: string) => ({ kind: "meta", meta: meta(id) }) as Frame;

function setup(ids: string[], stack: Frame[]) {
  clearTitleTabs();
  for (const id of ids) showTitleTab({ id, meta: meta(id) });
  const nav = { stack, set: (f: (s: Frame[]) => Frame[]) => void (nav.stack = f(nav.stack)) };
  return nav;
}
const shown = (stack: Frame[]) =>
  stack.map((f) => (f.kind === "meta" ? f.meta.id : f.kind)).join(">");
const tabs = () => titleTabsState().tabs.map((t) => t.id);

test("closing the last title removes it and brings the page underneath back", () => {
  const nav = setup(["mulan"], [home, frame("mulan")]);
  closeTitleTab("mulan", nav.set);
  assert.deepEqual(tabs(), []);
  assert.equal(shown(nav.stack), "home");
});

test("closing the title on screen shows its neighbour", () => {
  const nav = setup(["close", "mulan"], [home, frame("close"), frame("mulan")]);
  closeTitleTab("mulan", nav.set);
  assert.deepEqual(tabs(), ["close"]);
  assert.equal(shown(nav.stack), "home>close");
});

test("closing another title leaves the one on screen, and Back never returns to the closed one", () => {
  const nav = setup(["close", "mulan"], [home, frame("close"), frame("mulan")]);
  closeTitleTab("close", nav.set);
  assert.deepEqual(tabs(), ["mulan"]);
  assert.equal(shown(nav.stack), "home>mulan");
});

test("closing a minimized title does not change the page", () => {
  const nav = setup(["close", "mulan"], [home]);
  setTitleTabsMinimized(true);
  const before = nav.stack;
  closeTitleTab("close", nav.set);
  assert.deepEqual(tabs(), ["mulan"]);
  assert.equal(nav.stack, before);
  openTitleTab("mulan", nav.set);
  assert.equal(shown(nav.stack), "home>mulan");
});

test("a title opened with no page underneath falls back to Home", () => {
  const one = setup(["mulan"], [frame("mulan")]);
  closeTitleTab("mulan", one.set);
  assert.equal(shown(one.stack), "home");
  const all = setup(["close", "mulan"], [frame("close"), frame("mulan")]);
  closeAllTitleTabs(all.set);
  assert.deepEqual(tabs(), []);
  assert.equal(shown(all.stack), "home");
});
