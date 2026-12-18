import { useEffect, useRef, type RefObject } from "react";

const WINDOW_MS = 1500;
const SHOW_MS = 1600;
const OUT_MS = 220;

/**
 * Studio settings show a grey "✓ Saved" beside a control right after it changes a setting.
 * Settings save on every change already; this only tells the person it happened. It remembers
 * the last row they touched and, when `watch` (the settings object) changes soon after, marks
 * that row with `data-sset-saved` for a moment. Dropdown menus open in a portal, so picking an
 * option there refreshes the row whose trigger opened it.
 */
export function useSavedHint(rootRef: RefObject<HTMLElement | null>, watch: unknown) {
  const last = useRef<{ row: HTMLElement; at: number } | null>(null);
  const timers = useRef(new Map<HTMLElement, number>());
  const first = useRef(true);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const note = (event: Event) => {
      const target = event.target as Element | null;
      const row = target?.closest?.<HTMLElement>(".hset-row");
      if (row && root.contains(row)) last.current = { row, at: performance.now() };
    };
    const fromMenu = (event: Event) => {
      const target = event.target as Element | null;
      if (!target?.closest?.('[data-settings-menu] [role="option"]')) return;
      if (last.current?.row.querySelector('[aria-haspopup="listbox"]')) {
        last.current.at = performance.now();
      }
    };
    const kinds = ["pointerdown", "keydown", "input", "change"] as const;
    kinds.forEach((kind) => root.addEventListener(kind, note, true));
    document.addEventListener("pointerdown", fromMenu, true);
    document.addEventListener("keydown", fromMenu, true);
    const pending = timers.current;
    return () => {
      kinds.forEach((kind) => root.removeEventListener(kind, note, true));
      document.removeEventListener("pointerdown", fromMenu, true);
      document.removeEventListener("keydown", fromMenu, true);
      pending.forEach((id) => window.clearTimeout(id));
      pending.clear();
    };
  }, [rootRef]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const hit = last.current;
    if (!hit || !hit.row.isConnected || performance.now() - hit.at > WINDOW_MS) return;
    const { row } = hit;
    const running = timers.current.get(row);
    if (running) window.clearTimeout(running);
    row.setAttribute("data-sset-saved", "");
    timers.current.set(
      row,
      window.setTimeout(() => {
        row.setAttribute("data-sset-saved", "out");
        timers.current.set(
          row,
          window.setTimeout(() => {
            row.removeAttribute("data-sset-saved");
            timers.current.delete(row);
          }, OUT_MS),
        );
      }, SHOW_MS),
    );
  }, [watch]);
}
