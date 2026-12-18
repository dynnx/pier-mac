import { Fragment, type ReactNode } from "react";
import type { TitleRef } from "./chat-store";

/**
 * A small, safe markdown subset for answers: paragraphs, bullet and numbered lists, **bold**,
 * *italic* and `code`. Bold text that names a title shown under the answer becomes a link to it.
 * Nothing is rendered as HTML.
 */

function key(s: string): string {
  return s
    .toLowerCase()
    .replace(/\(\d{4}\)/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function inline(text: string, titles: TitleRef[], onTitle: (t: TitleRef) => void): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|`([^`]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] != null) {
      const label = m[1];
      const match = titles.find((t) => key(t.name) === key(label));
      out.push(
        match ? (
          <button
            key={i}
            type="button"
            onClick={() => onTitle(match)}
            className="rounded-[3px] font-medium text-ink underline decoration-ink/35 underline-offset-[3px] transition-colors hover:decoration-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
          >
            {label}
          </button>
        ) : (
          <strong key={i} className="font-semibold text-ink">
            {label}
          </strong>
        ),
      );
    } else if (m[2] != null) {
      out.push(<em key={i}>{m[2]}</em>);
    } else if (m[3] != null) {
      out.push(
        <code key={i} className="rounded-[4px] bg-elevated px-1 py-px text-[0.92em]">
          {m[3]}
        </code>,
      );
    }
    last = m.index + m[0].length;
    i += 1;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

type Block =
  | { kind: "p"; lines: string[] }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] }
  | { kind: "h"; text: string };

function blocks(text: string): Block[] {
  const out: Block[] = [];
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
    const prev = out[out.length - 1];
    if (!line.trim()) {
      out.push({ kind: "p", lines: [] });
    } else if (heading) {
      out.push({ kind: "h", text: heading[1] });
    } else if (bullet) {
      if (prev?.kind === "ul") prev.items.push(bullet[1]);
      else out.push({ kind: "ul", items: [bullet[1]] });
    } else if (numbered) {
      if (prev?.kind === "ol") prev.items.push(numbered[1]);
      else out.push({ kind: "ol", items: [numbered[1]] });
    } else if (prev?.kind === "p") {
      prev.lines.push(line);
    } else {
      out.push({ kind: "p", lines: [line] });
    }
  }
  return out.filter((b) => b.kind !== "p" || b.lines.length > 0);
}

export function RichText({
  text,
  titles = [],
  onTitle,
}: {
  text: string;
  titles?: TitleRef[];
  onTitle: (t: TitleRef) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5 text-[14px] leading-[1.6] text-ink [overflow-wrap:anywhere]">
      {blocks(text).map((b, i) => {
        if (b.kind === "h") {
          return (
            <div key={i} className="font-semibold">
              {inline(b.text, titles, onTitle)}
            </div>
          );
        }
        if (b.kind === "ul" || b.kind === "ol") {
          const List = b.kind === "ul" ? "ul" : "ol";
          return (
            <List
              key={i}
              className={`flex flex-col gap-1 ps-5 ${b.kind === "ul" ? "list-disc" : "list-decimal"} marker:text-ink-subtle`}
            >
              {b.items.map((item, j) => (
                <li key={j}>{inline(item, titles, onTitle)}</li>
              ))}
            </List>
          );
        }
        return (
          <p key={i}>
            {b.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(line, titles, onTitle)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
