import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

const INACTIVE = "[data-layer-inactive], [hidden], [inert]";

/**
 * Measures the selected child of a container so a Studio underline can glide to it, the way
 * UnderlineTabs does. Games' own navigation keeps its buttons (and the focus engine's view of
 * them), so this only adds the moving line. Returns no style while disabled or offscreen.
 */
export function useGlideIndicator<T extends HTMLElement>(
  enabled: boolean,
  selector: string,
  key: unknown,
) {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<{ x: number; y: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!enabled || !root) {
      setBox(null);
      return;
    }
    const measure = () => {
      if (root.closest(INACTIVE)) return;
      const selected = root.querySelector<HTMLElement>(selector);
      if (!selected || !selected.offsetWidth) {
        setBox(null);
        return;
      }
      const outer = root.getBoundingClientRect(),
        inner = selected.getBoundingClientRect();
      const next = {
        x: Math.round(inner.left - outer.left),
        y: Math.round(inner.bottom - outer.top),
        width: Math.round(inner.width),
      };
      setBox((previous) =>
        previous && previous.x === next.x && previous.y === next.y && previous.width === next.width
          ? previous
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [enabled, selector, key]);
  // A 1px line scaled to the tab's width, so the glide animates transform only.
  const style: CSSProperties | null = box
    ? { transform: `translate(${box.x}px, ${box.y - 2}px) scaleX(${box.width})` }
    : null;
  return { ref, style };
}
