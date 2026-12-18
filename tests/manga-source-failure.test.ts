import assert from "node:assert/strict";
import test from "node:test";
import {
  failureOf,
  failureOfStatus,
  MangaSourceError,
  RequestWatch,
  untilSlow,
} from "../src/lib/manga/source-failure.ts";
import { sameChapter } from "../src/lib/manga/other-copies.ts";
import { openingSource, titleSourceRows } from "../src/lib/manga/title-sources.ts";

const why = async (ask: Promise<unknown>) =>
  ask.then(
    () => "answered",
    (error) => failureOf(error),
  );

test("a site's status says what is wrong with it", () => {
  assert.equal(failureOfStatus(200), null);
  assert.equal(failureOfStatus(200, true), "blocked");
  assert.equal(failureOfStatus(403), "blocked");
  assert.equal(failureOfStatus(404), "changed");
  assert.equal(failureOfStatus(429), "busy");
  assert.equal(failureOfStatus(503), "down");
  assert.equal(failureOf(new Error("Manga source timed out")), "slow");
  assert.equal(failureOf(new TypeError("Failed to fetch")), "down");
  assert.equal(failureOf(new Error("odd")), "failed");
});

test("an empty list after a refusal is a failure, not a missing title", async () => {
  const watch = new RequestWatch();
  const answer = (status: number, value: unknown) =>
    watch.run(async () => {
      watch.answered(status);
      return value;
    });
  assert.equal(await why(answer(404, [])), "changed");
  assert.equal(await why(answer(403, [])), "blocked");
  assert.equal(await why(answer(200, [])), "answered");
  assert.equal(await why(answer(404, ["found anyway"])), "answered");
  // An earlier refusal says nothing about a later call that asked for nothing.
  await why(answer(404, []));
  assert.equal(await why(watch.run(async () => [])), "answered");
});

test("an extension that trips over a page names the site's own trouble first", async () => {
  const watch = new RequestWatch();
  const trip = (status: number) =>
    watch.run(async () => {
      watch.answered(status);
      throw new TypeError("undefined is not an object");
    });
  assert.equal(await why(trip(503)), "down");
  assert.equal(await why(trip(200)), "changed");
  assert.equal(
    await why(
      watch.run(async () => {
        watch.unanswered(new Error("error sending request"));
        throw new Error("gave up");
      }),
    ),
    "down",
  );
});

test("a hanging source is named slow and no longer waited for", async () => {
  let slow = 0;
  await untilSlow(new Promise(() => {}), () => (slow += 1), 5);
  assert.equal(slow, 1);
  await untilSlow(Promise.reject(new MangaSourceError("down")), () => (slow += 1), 50);
  assert.equal(slow, 1);
});

const chapter = (id: string, number: string | null, language = "en") => ({
  id,
  chapter: number,
  language,
  pages: 0,
});

test("the reason reaches the source's row, and a hanging source stops holding the page", () => {
  const providers = [
    { id: "dead", name: "Dead" },
    { id: "good", name: "Good" },
  ];
  const chapters = [chapter("good::1", "1")];
  const failed = titleSourceRows(providers, chapters, new Map([["dead", "blocked"]]), false);
  assert.deepEqual(failed[0].state, { kind: "failed", why: "blocked" });
  const hanging = titleSourceRows(providers, chapters, new Map(), true);
  assert.equal(hanging[0].state.kind, "looking");
  assert.equal(openingSource(hanging, "en", { picked: "dead", settled: true }), null);
  assert.equal(
    openingSource(hanging, "en", { picked: "dead", settled: true, impatient: true }),
    "good",
  );
});

test("only the same chapter in the same language is offered", () => {
  const list = [chapter("g::1", "1"), chapter("g::2fr", "2", "fr"), chapter("g::2", "2")];
  const same = sameChapter(list, chapter("d::x", "2"));
  assert.equal(same?.chapters[same.index].id, "g::2");
  assert.equal(sameChapter(list, chapter("d::x", "3")), null);
  assert.equal(sameChapter(list, chapter("d::x", "2", "de")), null);
  assert.equal(sameChapter(list, chapter("d::x", null)), null);
});
