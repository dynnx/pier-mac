import assert from "node:assert/strict";
import test from "node:test";
import {
  narrationBudget,
  narrationWindow,
} from "../src/lib/ebook/narration-window.ts";

const readAll = (paragraphs: string[]) => {
  const read: string[] = paragraphs.map(() => "");
  const sizes: number[] = [];
  let at: { index: number; offset: number } | null = { index: 0, offset: 0 };
  for (let step = 0; at; step += 1) {
    assert.ok(step < 500, "reading never ends");
    const window = narrationWindow(paragraphs, at, narrationBudget(step));
    for (const part of window.parts) read[part.index] += part.text;
    sizes.push(
      window.parts.reduce((total, part) => total + part.text.length, 0),
    );
    at = window.next;
  }
  return { read, sizes };
};

test("every word is read once, in order, whatever the paragraph lengths", () => {
  const sentence =
    "When the moon rose in the third hall I went to see the tides join. ";
  const paragraphs = [
    "Short start.",
    sentence.repeat(60).trim(),
    "",
    "x".repeat(5_000),
    "مرحبا بك في القاعة الأولى؟ ".repeat(80).trim(),
    "The end.",
  ];
  assert.deepEqual(readAll(paragraphs).read, paragraphs);
});

test("a chapter that opens with a huge paragraph still starts with a short piece", () => {
  const sentence =
    "When the moon rose in the third hall I went to see the tides join. ";
  const { sizes } = readAll([sentence.repeat(60).trim()]);
  assert.ok(sizes[0] <= 150 && sizes[0] >= 60, `first piece was ${sizes[0]}`);
  const first = narrationWindow(
    [sentence.repeat(60)],
    { index: 0, offset: 0 },
    240,
  );
  assert.match(first.parts[0].text, /\.$/);
});

test("an empty chapter has nothing to read", () => {
  assert.deepEqual(narrationWindow(["", "  "], { index: 0, offset: 0 }, 240), {
    parts: [],
    next: null,
  });
});
