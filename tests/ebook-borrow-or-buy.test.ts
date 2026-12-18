import assert from "node:assert/strict";
import test from "node:test";
import type { EBook } from "../src/lib/ebook/api";
import {
  libraryUrl,
  missingBook,
  parseStoreBooks,
  storeSearchUrl,
} from "../src/lib/ebook/borrow-or-buy";

const free = (title: string, author: string): EBook => ({
  id: title,
  source: "source",
  title,
  authors: [author],
  description: "",
  genres: [],
});
const sold = (trackName: string, artistName: string, id = 1) => ({
  trackName,
  artistName,
  formattedPrice: "$13.99",
  trackViewUrl: `https://books.apple.com/us/book/x/id${id}`,
  artworkUrl100: "https://is1-ssl.mzstatic.com/a/100x100bb.jpg",
});
const store = (...list: unknown[]) => parseStoreBooks({ results: list });
const novel = sold("Piranesi", "Susanna Clarke");

test("the novel is offered even when books about the artist were found", () => {
  const found = [free("Piranesi", "Arthur Michael Samuel"), free("Le style Piranesi", "Rouveyre")];
  assert.equal(missingBook("piranesi", store(novel), found)?.author, "Susanna Clarke");
  assert.equal(missingBook("piranesi susanna clarke", store(novel), [])?.price, "$13.99");
});

test("nothing is offered when a source already has the book", () => {
  const austen = sold("Pride and Prejudice", "Jane Austen");
  const found = [free("Pride and Prejudice", "Austen, Jane")];
  assert.equal(missingBook("pride and prejudice", store(austen), found), null);
  const grouped = [{ ...free("Emma", "x"), books: [free("Emma", "x"), ...found] }];
  assert.equal(missingBook("pride and prejudice", store(austen), grouped), null);
});

test("a broad search with results does not push one book", () => {
  const geeks = store(sold("Cooking for Geeks", "Jeff Potter"));
  assert.equal(missingBook("cooking", geeks, [free("Cooking", "A. Cook")]), null);
});

test("study guides and unrelated books are not offered", () => {
  const guide = sold("Study Guide: Piranesi by Susanna Clarke", "SuperSummary");
  assert.equal(missingBook("piranesi", store(guide, sold("Dune", "Frank Herbert")), []), null);
});

test("a store answer is read safely", () => {
  assert.deepEqual(parseStoreBooks(null), []);
  assert.deepEqual(parseStoreBooks({ results: [null, { trackName: "x" }] }), []);
  assert.deepEqual(store({ ...novel, trackViewUrl: "https://example.com/x" }), []);
  assert.match(store(novel)[0].cover ?? "", /300x300bb/);
});

test("links carry the search safely and fall back to the US store", () => {
  assert.equal(libraryUrl(" war & peace "), "https://www.overdrive.com/search?q=war%20%26%20peace");
  assert.match(storeSearchUrl("dune", "GB"), /country=gb/);
  assert.match(storeSearchUrl("dune", ""), /country=us/);
});
