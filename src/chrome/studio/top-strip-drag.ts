import { useEffect } from "react";
import { osClass } from "@/lib/platform";

/**
 * Studio has no title bar: pages run up to the window's top edge. This strip along the top still
 * moves the window wherever nothing can be clicked, whatever layer the pointer is on. Tall enough
 * for the menu panel's first line, and for the bar when the menu sits at the top.
 */
const STRIP = 56;
const CONTROL =
  'a, button, input, select, textarea, label, summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"], [role="option"], [role="slider"], [role="separator"], [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"]), [data-tauri-drag-region="false"]';
/** Taller than any button. A poster or a banner that reaches into the strip does not block it. */
const TALL = 90;

/** Tauri's own script already moves the window from here. */
function tauriHandles(target: Element): boolean {
  const region = target.closest("[data-tauri-drag-region]");
  const mode = region?.getAttribute("data-tauri-drag-region");
  return mode === "deep" || (mode !== "false" && region === target);
}

function onScrollbar(target: Element, x: number): boolean {
  if (target.scrollHeight <= target.clientHeight) return false;
  const box = target.getBoundingClientRect();
  const bar = target.clientLeft + target.clientWidth;
  return target.clientWidth < box.width - 4 && (x - box.left >= bar || x < box.left);
}

/** True where a press should move the window. */
export function movesWindow(target: EventTarget | null, x: number, y: number): boolean {
  if (!(target instanceof Element) || y > STRIP || onScrollbar(target, x)) return false;
  const control = target.closest(CONTROL);
  if (control) return control.getBoundingClientRect().height > TALL;
  return getComputedStyle(target).cursor !== "pointer" || target.clientHeight > TALL;
}

export function useTopStripDrag(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const mac = osClass() === "macos";
    const call = (command: string) =>
      void import("@tauri-apps/api/core")
        .then(({ invoke }) => invoke(`plugin:window|${command}`))
        .catch(() => {});
    let zoomAt: { x: number; y: number } | null = null;
    const onDown = (e: MouseEvent) => {
      zoomAt = null;
      if (e.button !== 0 || e.defaultPrevented || e.detail < 1 || e.detail > 2) return;
      if (!movesWindow(e.target, e.clientX, e.clientY) || tauriHandles(e.target as Element)) return;
      e.preventDefault();
      if (e.detail === 2) {
        // A Mac zooms when the button comes up, and not if the pointer moved.
        if (mac) zoomAt = { x: e.clientX, y: e.clientY };
        else call("internal_toggle_maximize");
        return;
      }
      call("start_dragging");
      // The window takes the rest of the press, so a row underneath must not wait for its end.
      e.target?.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: 1 }));
    };
    const onUp = (e: MouseEvent) => {
      const at = zoomAt;
      zoomAt = null;
      if (at && e.detail === 2 && e.clientX === at.x && e.clientY === at.y)
        call("internal_toggle_maximize");
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("mouseup", onUp);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("mouseup", onUp);
    };
  }, [enabled]);
}
