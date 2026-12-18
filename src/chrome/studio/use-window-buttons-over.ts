import { useLayoutEffect } from "react";

let open = 0;

/**
 * Keeps the Mac window buttons above a surface that starts at the rail while it is on screen: the
 * green button reaches a few pixels past the rail. They stay low otherwise, under the video player.
 */
export function useWindowButtonsOver(active = true): void {
  useLayoutEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    open += 1;
    root.dataset.windowButtonsOver = "1";
    return () => {
      open -= 1;
      if (open === 0) delete root.dataset.windowButtonsOver;
    };
  }, [active]);
}
