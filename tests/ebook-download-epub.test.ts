import assert from "node:assert/strict";
import test from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { chapterPictures, makeEpub } from "../src/lib/ebook/offline-export";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const book = {
  id: "source:a:1",
  source: "source",
  title: "Tea & <Cake>",
  authors: ["A. Writer"],
  description: "",
  genres: [],
} as never;

test("a downloaded book keeps its chapters and its pictures", async () => {
  const chapters = [
    { id: "1", title: "One" },
    { id: "2", title: "Two" },
  ] as never;
  const contents = [{ text: "First.\n\nSecond.", images: [PNG, "data:text/html;base64,AAAA"] }, { text: "End." }];
  const bytes = await makeEpub(book, chapters, contents);
  const files = unzipSync(bytes);
  assert.equal(strFromU8(files.mimetype), "application/epub+zip");
  assert.equal(files["EPUB/images/c1-1.png"][1], 0x50);
  assert.equal(Object.keys(files).filter((name) => name.includes("images/")).length, 1);
  assert.match(strFromU8(files["EPUB/package.opf"]), /href="images\/c1-1\.png" media-type="image\/png"/);
  const first = strFromU8(files["EPUB/chapter-00001.xhtml"]);
  assert.match(first, /<img src="images\/c1-1\.png" alt=""\/>/);
  assert.match(first, /<p dir="auto">First\.<\/p>\n<p dir="auto">Second\.<\/p>/);
  assert.doesNotMatch(strFromU8(files["EPUB/chapter-00002.xhtml"]), /<img src/);
});

test("a cancelled download stops instead of saving half a book", async () => {
  await assert.rejects(chapterPictures({ images: [PNG] }, 1, AbortSignal.abort()), { name: "AbortError" });
});
