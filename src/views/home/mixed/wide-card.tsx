import { memo, useState, type ReactNode } from "react";
import { Bookmark } from "lucide-react";
import { isCardAnimeId } from "@/lib/card-anime";
import type { Meta } from "@/lib/cinemeta";
import { useContextMenu } from "@/lib/context-menu";
import {
  hoverPreviewBlur,
  hoverPreviewEnter,
  hoverPreviewFocus,
  hoverPreviewLeave,
} from "@/lib/hover-preview/store";
import { useT } from "@/lib/i18n";
import { LOGO_FILTER, useLogoTone } from "@/lib/logo-tone";
import { useSettings } from "@/lib/settings";
import { useViewActions } from "@/lib/view";
import { useInWatchlist } from "@/lib/watchlist";
import { useTitleLogo, useWideArt } from "./title-art";

export const MIX_FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas";
export const MIX_RADIUS = "rounded-[var(--poster-radius,10px)]";
export const MIX_NAME = "block truncate text-[14.5px] font-medium leading-5 text-ink";
export const MIX_LINE = "block truncate text-[13.5px] leading-5 text-ink-muted";

/** The title on its picture: the logo, or its name when there is none. */
export function TitleFace({ name, logo }: { name: string; logo?: string }) {
  const [broken, setBroken] = useState<string>();
  const shown = logo && broken !== logo ? logo : null;
  const tone = useLogoTone(shown);
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      <span className="mix-shade absolute inset-x-0 bottom-0 h-[65%]" />
      {shown ? (
        <img
          key={shown}
          src={shown}
          alt=""
          decoding="async"
          draggable={false}
          onError={() => setBroken(shown)}
          className="absolute bottom-[15px] start-4 max-h-[44%] max-w-[54%] object-contain"
          style={tone ? { filter: LOGO_FILTER[tone] } : undefined}
        />
      ) : (
        <span className="absolute inset-x-4 bottom-[13px] line-clamp-2 text-start text-[17px] font-semibold leading-[1.2] text-white">
          {name}
        </span>
      )}
    </span>
  );
}

/** A thin line along the foot of a picture. */
export function ProgressLine({ value, waiting }: { value: number; waiting?: boolean }) {
  return (
    <span className="pointer-events-none absolute inset-x-0 bottom-0 block h-1 bg-white/[0.28]">
      <span
        className={`block h-full ${waiting ? "bg-amber-400" : "bg-white"}`}
        style={{ width: `${waiting ? 100 : Math.min(100, Math.max(2, value * 100))}%` }}
      />
    </span>
  );
}

function useCardActions(meta: Meta) {
  const { openMeta } = useViewActions();
  const { open } = useContextMenu();
  return {
    onClick: () => openMeta(meta, isCardAnimeId(meta.id) ? { exact: true } : undefined),
    onContextMenu: (e: React.MouseEvent) => open(e, { kind: "meta", meta }),
  };
}

function WideCardFrame({
  meta,
  art,
  face,
  children,
}: {
  meta: Meta;
  art: ReturnType<typeof useWideArt>;
  face?: ReactNode;
  children?: ReactNode;
}) {
  const t = useT();
  const { settings } = useSettings();
  const saved = useInWatchlist(meta.id) && settings.watchlistBadge !== "off";
  const actions = useCardActions(meta);
  return (
    <button
      type="button"
      {...actions}
      onFocus={(e) => hoverPreviewFocus(meta, e.currentTarget)}
      onBlur={(e) => hoverPreviewBlur(e.currentTarget)}
      aria-label={children ? undefined : meta.name}
      data-no-card-ring
      className={`mix-card block w-full min-w-0 text-start ${MIX_RADIUS} ${MIX_FOCUS}`}
    >
      <span
        data-preview-anchor
        onPointerEnter={(e) => hoverPreviewEnter(meta, e.currentTarget, e.buttons)}
        onPointerLeave={(e) => hoverPreviewLeave(e.currentTarget)}
        className={`relative block aspect-video w-full overflow-hidden bg-elevated ${MIX_RADIUS}`}
      >
        {art.src && (
          <img
            key={art.src}
            src={art.src}
            alt=""
            decoding="async"
            draggable={false}
            onError={art.onError}
            className={`mix-picture absolute inset-0 h-full w-full object-cover ${
              art.portrait ? "object-[50%_25%]" : ""
            }`}
          />
        )}
        {face}
        {saved && (
          <span
            className="pointer-events-none absolute end-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"
            title={t("In your library")}
          >
            <Bookmark size={11} strokeWidth={2.6} fill="currentColor" />
          </span>
        )}
      </span>
      {children}
    </button>
  );
}

/** One title as a wide picture with its logo on it. */
export const LogoCard = memo(function LogoCard({
  meta,
  width = 640,
}: {
  meta: Meta;
  /** How wide the picture file should be. */
  width?: number;
}) {
  const art = useWideArt(meta, width);
  const logo = useTitleLogo(meta);
  return <WideCardFrame meta={meta} art={art} face={<TitleFace name={meta.name} logo={logo} />} />;
});

/** One show as a wide picture, with its name and the newest episode under it. */
export const EpisodeWideCard = memo(function EpisodeWideCard({
  meta,
  banner,
  settled,
  line,
}: {
  meta: Meta;
  banner?: string;
  /** The lookup that brings the banner is done. */
  settled: boolean;
  line: string;
}) {
  const art = useWideArt(meta, 640, banner, !settled);
  return (
    <WideCardFrame meta={meta} art={art}>
      <span className={`mt-[9px] ${MIX_NAME}`}>{meta.name}</span>
      <span className={`min-h-5 ${MIX_LINE}`}>{line}</span>
    </WideCardFrame>
  );
});
