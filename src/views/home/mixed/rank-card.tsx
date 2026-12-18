import { memo } from "react";
import { usePosterChain } from "@/components/poster";
import { isCardAnimeId } from "@/lib/card-anime";
import type { Meta } from "@/lib/cinemeta";
import { useContextMenu } from "@/lib/context-menu";
import {
  hoverPreviewBlur,
  hoverPreviewEnter,
  hoverPreviewFocus,
  hoverPreviewLeave,
} from "@/lib/hover-preview/store";
import { useSettings } from "@/lib/settings";
import { useViewActions } from "@/lib/view";
import { MIX_FOCUS, MIX_RADIUS } from "./wide-card";

// Two digits are as high as they can be while the 0 still shows past the poster.
const ONE = { fontSize: "58.4cqw", insetInlineStart: 0, width: "41cqw" };
const TWO = { fontSize: "46cqw", insetInlineStart: "-3cqw", width: "46cqw" };

/** Top 10: a solid quiet number, partly behind its poster. */
export const MixRankCard = memo(function MixRankCard({ meta, rank }: { meta: Meta; rank: number }) {
  const { openMeta } = useViewActions();
  const { open } = useContextMenu();
  const { settings } = useSettings();
  const poster = usePosterChain(
    settings.rpdbKey,
    meta.id,
    meta.poster,
    meta.type === "series" ? "series" : "movie",
  );
  return (
    <button
      type="button"
      onClick={() => openMeta(meta, isCardAnimeId(meta.id) ? { exact: true } : undefined)}
      onContextMenu={(e) => open(e, { kind: "meta", meta })}
      onFocus={(e) => hoverPreviewFocus(meta, e.currentTarget)}
      onBlur={(e) => hoverPreviewBlur(e.currentTarget)}
      aria-label={`${rank}. ${meta.name}`}
      title={meta.name}
      data-no-card-ring
      className={`mix-card relative block w-full min-w-0 ps-[30.7%] ${MIX_RADIUS} ${MIX_FOCUS}`}
      style={{ containerType: "inline-size" }}
    >
      <span
        aria-hidden
        dir="ltr"
        className="mix-rank pointer-events-none absolute bottom-[-7cqw] whitespace-nowrap text-end font-bold leading-none tracking-[-0.08em]"
        style={rank < 10 ? ONE : TWO}
      >
        {rank}
      </span>
      <span
        data-preview-anchor
        onPointerEnter={(e) => hoverPreviewEnter(meta, e.currentTarget, e.buttons)}
        onPointerLeave={(e) => hoverPreviewLeave(e.currentTarget)}
        className={`relative z-[1] block aspect-[2/3] w-full overflow-hidden bg-elevated ${MIX_RADIUS}`}
      >
        {poster.src ? (
          <img
            src={poster.src}
            alt=""
            decoding="async"
            draggable={false}
            onError={poster.onError}
            className="mix-picture absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <span className="absolute inset-0 grid place-items-center p-3 text-center text-[14px] font-medium text-ink-muted">
            {meta.name}
          </span>
        )}
      </span>
    </button>
  );
});
