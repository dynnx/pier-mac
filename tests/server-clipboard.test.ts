// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import assert from "node:assert/strict";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import test from "node:test";
import { clipboardForHttp } from "../src/lib/server/clipboard.ts";

function page(clipboard: unknown, works: boolean) {
  const copied: string[] = [];
  let value = "";
  const set = (name: string, it: unknown) =>
    Object.defineProperty(globalThis, name, { configurable: true, value: it });
  set("navigator", { clipboard });
  set("document", {
    activeElement: null,
    getSelection: () => null,
    createElement: () => ({
      style: {},
      setAttribute() {},
      select() {
        value = this.value;
      },
      remove() {},
    }),
    body: { appendChild() {} },
    execCommand: () => {
      if (works) copied.push(value);
      return works;
    },
  });
  return copied;
}

test("a page over plain http gets a clipboard that copies and refuses to read", async () => {
  const copied = page(undefined, true);
  clipboardForHttp();
  await navigator.clipboard.writeText("1234-ABCD");
  assert.deepEqual(copied, ["1234-ABCD"]);
  await assert.rejects(navigator.clipboard.readText(), { name: "NotAllowedError" });
});

test("a copy the browser refuses is reported, so no button says it copied", async () => {
  page(undefined, false);
  clipboardForHttp();
  await assert.rejects(navigator.clipboard.writeText("x"), { name: "NotAllowedError" });
});

test("a browser's own clipboard is left alone", () => {
  const own = { writeText: async () => {} };
  page(own, true);
  clipboardForHttp();
  assert.equal(navigator.clipboard, own);
});
