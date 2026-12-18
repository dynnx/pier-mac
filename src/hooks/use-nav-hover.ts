import { useState, type MouseEvent } from "react";

// While a list scrolls, the browser re-checks what is under a resting pointer and sends enter
// events to each row that slides by. Nav icons animate on hover, so those enters made every row
// start and cut off its animation. Only a pointer that really moves counts as hovering.
const SCROLL_QUIET_MS = 200;
let lastScrollAt = Number.NEGATIVE_INFINITY;

if (typeof window !== "undefined") {
  const mark = () => {
    lastScrollAt = performance.now();
  };
  window.addEventListener("scroll", mark, { capture: true, passive: true });
  window.addEventListener("wheel", mark, { capture: true, passive: true });
}

function scrolledJustNow(): boolean {
  return performance.now() - lastScrollAt < SCROLL_QUIET_MS;
}

export function useNavHover() {
  const [hovered, setHovered] = useState(false);
  return {
    hovered,
    hoverProps: {
      onMouseEnter: () => {
        if (!scrolledJustNow()) setHovered(true);
      },
      // An enter skipped during a scroll: the first real move over the row starts the hover.
      onMouseMove: (e: MouseEvent) => {
        if (!hovered && (e.movementX !== 0 || e.movementY !== 0) && !scrolledJustNow()) {
          setHovered(true);
        }
      },
      onMouseLeave: () => setHovered(false),
    },
  };
}
