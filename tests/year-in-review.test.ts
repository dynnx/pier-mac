import assert from "node:assert/strict";
import test from "node:test";
import { computeYearReview, yearsWithData, type DayLog } from "../src/lib/year-in-review.ts";
import { parseUnglueFeed, pickArchiveEpub, archiveQuery } from "../src/lib/ebook/open-catalogs.ts";

const H = 3_600_000;
const log: DayLog = {
  "2026-03-01": { a: { name: "Show A", type: "series", ms: 2 * H }, b: { name: "Film B", type: "movie", ms: 1 * H } },
  "2026-03-02": { a: { name: "Show A", type: "series", ms: 1 * H } },
  "2026-03-03": { c: { name: "Show C", type: "series", ms: 0.5 * H } },
  "2026-03-10": { a: { name: "Show A", type: "series", ms: 1 * H } },
  "2025-12-31": { z: { name: "Old", type: "movie", ms: 2 * H } },
};

test("year review adds up one year from the local log", () => {
  assert.deepEqual(yearsWithData(log), [2026, 2025]);
  const review = computeYearReview(log, 2026);
  assert.equal(review.hours, 5.5);
  assert.equal(review.daysWatched, 4);
  assert.equal(review.titles, 3);
  assert.equal(review.movieMs, 1 * H);
  assert.equal(review.longestStreak, 3);
  assert.equal(review.top[0].name, "Show A");
  assert.equal(review.top[0].ms, 4 * H);
  assert.equal(review.busiestDay?.day, "2026-03-01");
  assert.equal(review.busiestMonth?.month, 2);
  assert.equal(computeYearReview(log, 2024).totalMs, 0);
});

test("Internet Archive: lending-only and restricted items are never picked", () => {
  assert.equal(pickArchiveEpub({ metadata: { collection: ["inlibrary", "printdisabled"] }, files: [{ name: "a.epub" }] }), null);
  assert.equal(pickArchiveEpub({ metadata: { "access-restricted-item": "true" }, files: [{ name: "a.epub" }] }), null);
  assert.equal(pickArchiveEpub({ metadata: { collection: "internetarchivebooks" }, files: [{ name: "a.epub" }] }), null);
  assert.equal(pickArchiveEpub({ metadata: { collection: ["americana"] }, files: [{ name: "big.epub", size: "900" }, { name: "small.epub", size: "10" }, { name: "x.pdf" }] }), "small.epub");
  assert.match(archiveQuery("dickens"), /-access-restricted-item:true/);
  assert.match(archiveQuery("dickens"), /date:\[1000-01-01 TO 1930-12-31\]/);
  assert.match(archiveQuery(""), /^mediatype:texts/);
  assert.match(archiveQuery("dickens"), /-collection:\(inlibrary OR printdisabled/);
});

test("Unglue.it feed keeps only open-access EPUB entries", () => {
  const xml = `<feed><entry><title>Free Book</title>
    <link dcterms:rights="CC BY" href="https://unglue.it/download_ebook/12/?feed=opds" rel="http://opds-spec.org/acquisition/open-access" type="application/epub+zip"/>
    <author><name>Ann Writer</name></author><content type="html">About it</content><category term="Education"></category></entry>
    <entry><title>Borrow Only</title>
    <link href="https://unglue.it/download_ebook/13/?feed=opds" rel="http://opds-spec.org/acquisition/borrow" type="application/epub+zip"/></entry>
    <entry><title>No epub</title><link href="https://x/y.pdf" rel="http://opds-spec.org/acquisition/open-access" type="application/pdf"/></entry></feed>`;
  const books = parseUnglueFeed(xml);
  assert.equal(books.length, 1);
  assert.deepEqual([books[0].id, books[0].title, books[0].authors, books[0].subjects], ["12", "Free Book", ["Ann Writer"], ["Education"]]);
});
