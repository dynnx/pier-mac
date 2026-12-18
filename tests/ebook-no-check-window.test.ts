import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { inSearchOrder, withSearchDeadline } from "../src/lib/ebook/search-performance";

const folder = new URL("../src/lib/ebook/", import.meta.url);

test("no book request can open the checking source window", () => {
  // safeFetch and safeFetchWithTimeout send text requests, which may open it. Byte requests never do.
  for (const file of readdirSync(folder).filter((name) => name.endsWith(".ts"))) {
    const source = readFileSync(new URL(file, folder), "utf8");
    assert.doesNotMatch(source, /\bsafeFetch(WithTimeout)?\(/, file);
    assert.doesNotMatch(source, /httpPolicy: \{ background \}/, file);
  }
});

test("a difficult site starts only after the open catalogues are done", async () => {
  const log: string[] = [];
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const list = [
    { id: "heavy", heavy: true, ms: 1 },
    { id: "good", heavy: false, ms: 15 },
    { id: "broken", heavy: false, ms: 5 },
  ];
  const results = await Promise.allSettled(
    inSearchOrder(
      list,
      (item) => item.heavy,
      () => true,
      async (item) => {
        log.push(`start ${item.id}`);
        await wait(item.ms);
        log.push(`end ${item.id}`);
        if (item.id === "broken") throw new Error("down");
        return item.id;
      },
    ),
  );
  assert.deepEqual(log, ["start good", "start broken", "end broken", "end good", "start heavy", "end heavy"]);
  assert.deepEqual(results.map((result) => result.status), ["fulfilled", "fulfilled", "rejected"]);
});

test("a slow source and a cancelled search say different things", async () => {
  const never = () => new Promise<string>(() => {});
  await assert.rejects(withSearchDeadline(never, 5), /Took too long to answer/);
  const controller = new AbortController();
  const search = withSearchDeadline(never, 1_000, controller.signal);
  controller.abort();
  await assert.rejects(search, /cancelled/);
});
