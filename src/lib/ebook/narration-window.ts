export type NarrationPosition = { index: number; offset: number };

export type NarrationWindow = {
  /** The text to read, each piece tied to the paragraph it came from. */
  parts: Array<{ index: number; text: string }>;
  /** Where the next window starts, or null at the end of the chapter. */
  next: NarrationPosition | null;
};

/**
 * Sizes of the pieces sent to the voice service, in characters. Some voices are
 * made at about the speed they are spoken, so the first two pieces are very short
 * to start quickly without a pause after a heading, and the rest stay short so
 * several can be made side by side.
 */
const BUDGETS = [100, 120, 240, 400];
/** How many pieces are prepared ahead of the one being read. */
export const NARRATION_PIECES_AHEAD = 3;
export const narrationBudget = (step: number) =>
  BUDGETS[Math.min(Math.max(0, step), BUDGETS.length - 1)];

const SENTENCE_END = /[.!?؟…۔。！？]["'”’»)\]]*(?=\s|$)|[。！？]/g;

/** Longest cut within `budget`, at a sentence end if possible, else at a space. */
function cutAt(text: string, budget: number): number {
  let sentence = 0;
  for (const match of text.matchAll(SENTENCE_END)) {
    const end = match.index + match[0].length;
    // One long opening sentence is still read whole, within reason.
    if (end > budget && (sentence || end > budget * 2)) break;
    sentence = end;
    if (end >= budget) break;
  }
  if (sentence >= budget / 4) return sentence;
  const space = text.lastIndexOf(" ", budget);
  return space > budget / 4 ? space : budget;
}

/**
 * Picks the next stretch of a chapter to read aloud. Whole paragraphs are kept
 * together when they fit; a paragraph longer than the budget is split.
 */
export function narrationWindow(
  paragraphs: string[],
  start: NarrationPosition,
  budget: number,
): NarrationWindow {
  const parts: NarrationWindow["parts"] = [];
  let { index, offset } = start;
  let used = 0;
  while (index < paragraphs.length) {
    const text = paragraphs[index].slice(offset);
    if (parts.length && used + text.length + 2 > budget) break;
    if (!parts.length && text.length > budget * 1.5) {
      const cut = cutAt(text, budget);
      const piece = text.slice(0, cut);
      if (piece.trim()) parts.push({ index, text: piece });
      offset += cut;
      if (text.slice(cut).trim()) return { parts, next: { index, offset } };
      return {
        parts,
        next:
          index + 1 < paragraphs.length
            ? { index: index + 1, offset: 0 }
            : null,
      };
    }
    if (text.trim()) {
      parts.push({ index, text });
      used += text.length + 2;
    }
    index += 1;
    offset = 0;
  }
  return {
    parts,
    next: index < paragraphs.length ? { index, offset: 0 } : null,
  };
}
