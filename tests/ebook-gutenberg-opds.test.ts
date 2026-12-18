import assert from "node:assert/strict";
import { test } from "node:test";
import { parseGutenbergOpdsBook, parseGutenbergOpdsSearch } from "../src/lib/ebook/gutendex";

test("gutenberg.org search feed gives books and skips subject links", () => {
  const books = parseGutenbergOpdsSearch(`<feed>
<entry><id>https://www.gutenberg.org/ebooks/subjects/search.opds/?query=dracula</id>
<title>Subjects</title><content type="text">One subject heading matches your search.</content></entry>
<entry><id>https://www.gutenberg.org/ebooks/345.opds</id><title>Dracula</title>
<content type="text">Bram Stoker</content></entry>
<entry><id>https://www.gutenberg.org/ebooks/10150.opds</id><title>Dracula&#39;s Guest &amp; Other Stories</title>
<content type="text">Bram Stoker</content></entry>
</feed>`);
  assert.deepEqual(
    books.map((book) => [book.id, book.title, book.authors[0]]),
    [
      [345, "Dracula", "Bram Stoker"],
      [10150, "Dracula's Guest & Other Stories", "Bram Stoker"],
    ],
  );
  assert.equal(books[0].epubUrl, "https://www.gutenberg.org/ebooks/345.epub3.images");
  assert.equal(books[0].cover, "https://www.gutenberg.org/cache/epub/345/pg345.cover.medium.jpg");
});

test("gutenberg.org book feed gives author, subjects, downloads and year", () => {
  const book = parseGutenbergOpdsBook(
    345,
    `<feed><title>Dracula by Bram Stoker</title><entry><title>Dracula</title>
<content type="xhtml"><div><p>Downloads: 29797</p></div></content>
<published>1995-10-01T00:00:00+00:00</published>
<author><name>Stoker, Bram</name></author>
<category scheme="http://purl.org/dc/terms/LCSH" term="Horror tales"/>
<category scheme="http://purl.org/dc/terms/LCSH" term="Vampires -- Fiction"/></entry></feed>`,
  );
  assert.equal(book?.title, "Dracula");
  assert.deepEqual(book?.authors, ["Bram Stoker"]);
  assert.deepEqual(book?.subjects, ["Horror tales", "Vampires -- Fiction"]);
  assert.equal(book?.downloads, 29797);
  assert.equal(book?.year, 1995);
  assert.equal(parseGutenbergOpdsBook(1, "<feed></feed>"), null);
});
