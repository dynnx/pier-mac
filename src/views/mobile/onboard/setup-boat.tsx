import { HARBOR_MARK_BOX, HarborMarkShape } from "@/components/icons/harbor-mark";

/**
 * Pier's mark, cut into three bands so the setup flow can build it from the
 * bottom up, one confirmed step at a time. Each part gets its own full-size
 * <svg> so every transform here is plain CSS pixels.
 */
const [BOX_X, BOX_Y, BOX_W, BOX_H] = HARBOR_MARK_BOX;
const VIEW_BOX = HARBOR_MARK_BOX.join(" ");

type Part = "hull" | "jib" | "sail";

/** Earned order: the foot first, the rest goes up after. */
const BUILD_ORDER: readonly Part[] = ["hull", "jib", "sail"];
const PAINT_ORDER: readonly Part[] = ["jib", "sail", "hull"];

export const BOAT_PARTS = BUILD_ORDER.length;

/** Where each band starts, in thirds from the top. */
const THIRD_OF: Record<Part, number> = { hull: 2, jib: 1, sail: 0 };
const HOIST_OF: Record<Part, string> = {
  hull: "setup-hoist-hull",
  jib: "setup-hoist-jib",
  sail: "setup-hoist-sail",
};
const LAG = ["", "setup-lag-1", "setup-lag-2"];

/** How much of the mark a run of steps is worth, so a one-step queue still
    finishes with a whole mark and a skipped step never fakes one. */
export function boatBuilt(confirmed: number, total: number): number {
  if (total <= 0 || confirmed <= 0) return 0;
  return Math.min(BOAT_PARTS, Math.ceil((BOAT_PARTS * confirmed) / total));
}

export function SetupBoat({
  built,
  animate = "none",
  ghost,
  className,
}: {
  built: number;
  animate?: "none" | "latest" | "all";
  /** Draws the parts not yet earned at a whisper, so the shape the viewer is
      filling in is visible from the first screen and each hoist lands into
      something. Off at the finish, where a missing sail would only nag. */
  ghost?: boolean;
  className?: string;
}) {
  return (
    <span className={`setup-boat ${className ?? ""}`} aria-hidden>
      {PAINT_ORDER.map((part) => {
        const step = BUILD_ORDER.indexOf(part);
        const band = BOX_Y + (THIRD_OF[part] * BOX_H) / 3;
        const earned = step < built;
        if (!earned && !ghost) return null;
        const hoist = !earned
          ? "opacity-[0.11]"
          : animate === "all"
            ? `${HOIST_OF[part]} ${LAG[step]}`
            : animate === "latest" && step === built - 1
              ? HOIST_OF[part]
              : "";
        return (
          <svg
            key={part}
            viewBox={VIEW_BOX}
            fill="currentColor"
            className={`setup-boat-part ${hoist}`}
          >
            <svg
              x={BOX_X}
              y={band}
              width={BOX_W}
              height={BOX_H / 3}
              viewBox={`${BOX_X} ${band} ${BOX_W} ${BOX_H / 3}`}
            >
              <HarborMarkShape />
            </svg>
          </svg>
        );
      })}
    </span>
  );
}
