import assert from "node:assert/strict";
import test from "node:test";
import type { EBook } from "../src/lib/ebook/api";
import {
  baseTitle,
  filterEBookMatches,
  rankEBookSearchResults,
  scoreEBookMatch,
  workTitle,
} from "../src/lib/ebook/search-rank";

let next = 0;
const book = (title: string, authors: string[] = [], genres: string[] = []): EBook => ({
  id: `source:test:${next++}`,
  source: "source",
  providerId: "test",
  title,
  authors,
  description: "",
  genres,
});

test("unrelated catalogue answers are dropped (Open Library's reply to a modern title)", () => {
  const items = [
    book("Blake Estate oral history project"),
    book("Othello", ["William Shakespeare"]),
    book("Romeo and Juliet", ["William Shakespeare"]),
    book("Project Hail Mary", ["Andy Weir"]),
  ];
  const ranked = rankEBookSearchResults("Project Hail Mary", items);
  assert.deepEqual(
    ranked.map((item) => item.title),
    ["Project Hail Mary"],
  );
  assert.equal(filterEBookMatches("Project Hail Mary", items).length, 1);
});

test("every copy of one book becomes one card, the English EPUB first", () => {
  const items = [
    book("Project Hail Mary", ["Andy Weir"], ["chinese"]),
    book("Project Hail Mary", ["Andy Weir"], ["english"]),
    book("Project Hail Mary", ["Andy Weir"], ["italian"]),
    book("Project Hail Mary: A Novel", ["Andy Weir"], ["english"]),
    book("挽救计划 = Project Hail Mary: A Novel", ["[美] 安迪・威尔 (Andy Weir) 著"], ["chinese"]),
  ];
  const ranked = rankEBookSearchResults("project hail mary", items);
  assert.equal(ranked[0].title, "Project Hail Mary");
  assert.deepEqual(ranked[0].genres, ["english"]);
  assert.equal(ranked[0].books?.length, 4);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[1].title, "挽救计划 = Project Hail Mary: A Novel");
});

test("the exact title beats longer titles and study guides", () => {
  const items = [
    book("Summary of Dracula by Bram Stoker"),
    book("Dracula's Guest and Other Weird Stories", ["Bram Stoker"]),
    book("Weird Tales v10 n06"),
    book("Dracula", ["Bram Stoker"]),
  ];
  const ranked = rankEBookSearchResults("dracula", items);
  assert.equal(ranked[0].title, "Dracula");
  assert.equal(ranked[1].title, "Dracula's Guest and Other Weird Stories");
  assert.ok(!ranked.some((item) => item.title.startsWith("Weird Tales")));
  assert.equal(ranked.at(-1)?.title, "Summary of Dracula by Bram Stoker");
});

test("title plus author and author-only searches still find the books", () => {
  const dracula = book("Dracula", ["Bram Stoker"]);
  assert.ok(scoreEBookMatch("dracula stoker", dracula) >= 50);
  const emma = book("Emma", ["Jane Austen"]);
  const ranked = rankEBookSearchResults("jane austen", [
    book("Jane Eyre", ["Charlotte Bronte"]),
    emma,
  ]);
  assert.deepEqual(
    ranked.map((item) => item.title),
    ["Emma"],
  );
});

test("small typos, accents and punctuation still match", () => {
  assert.ok(scoreEBookMatch("pride and prejudise", book("Pride and Prejudice")) >= 50);
  assert.ok(scoreEBookMatch("les miserables", book("Les Misérables")) >= 50);
  assert.ok(
    scoreEBookMatch(
      "harry potter sorcerers stone",
      book("Harry Potter and the Sorcerer's Stone"),
    ) >= 50,
  );
  assert.ok(scoreEBookMatch("hail mary", book("Project Hail Mary")) >= 50);
});

test("when nothing has every word, close matches are kept instead of an empty page", () => {
  const ranked = rankEBookSearchResults("the martian andy weir novel", [
    book("The Martian", ["Andy Weir"]),
    book("Cooking for one"),
  ]);
  assert.deepEqual(
    ranked.map((item) => item.title),
    ["The Martian"],
  );
});

test("subtitles and series notes are cut from the base title", () => {
  assert.equal(baseTitle("Project Hail Mary: A Novel"), "Project Hail Mary");
  assert.equal(baseTitle("Dune (Dune Chronicles, Book 1)"), "Dune");
  assert.equal(baseTitle("Pride and Prejudice - Annotated"), "Pride and Prejudice");
});

test("alternative titles after 'or' are a subtitle", () => {
  assert.equal(baseTitle("Frankenstein; or, The Modern Prometheus"), "Frankenstein");
  assert.equal(baseTitle("Moby-Dick, or, The Whale"), "Moby-Dick");
  assert.equal(
    baseTitle("Twenty Thousand Leagues Under the Sea"),
    "Twenty Thousand Leagues Under the Sea",
  );
});

test("copies named after the author join the same card", () => {
  const book = (id: string, title: string, authors: string[]) =>
    ({ id, title, authors, genres: [], description: "" }) as unknown as EBook;
  const ranked = rankEBookSearchResults("1984 orwell", [
    book("a", "George Orwell - 1984 (Nineteen Eighty-Four; unknown editor)", ["George Orwell"]),
    book("b", "The Ministry of Truth - The Biography of George Orwell's 1984", ["Dorian Lynskey"]),
    book("c", "1984 George Orwell", ["George Orwell"]),
    book("d", "1984 (AmazonClassics Edition)", ["Orwell; George"]),
    book("e", "1984", ["George Orwell"]),
    book("f", "1984 orwell", ["1984 orwell"]),
  ]);
  assert.equal(ranked[0].books?.length, 4);
  assert.equal(ranked[0].id, "e");
  assert.equal(
    workTitle(book("x", "Weir, Andy - Project Hail Mary: A Novel", ["Weir; Andy"])),
    "Project Hail Mary: A Novel",
  );
  assert.equal(
    workTitle(book("x", "Jane Austen - A Life", ["Claire Tomalin"])),
    "Jane Austen - A Life",
  );
  assert.equal(workTitle(book("x", "Orwell", ["George Orwell"])), "Orwell");
  assert.equal(workTitle(book("x", "George Orwell", ["George Orwell"])), "George Orwell");
});
