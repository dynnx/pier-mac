import "@/components/player/studio/studio-player.css";
import type { ReactNode } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Topbar } from "@/chrome/topbar";
import { useT } from "@/lib/i18n";
import { LoaderLogoOrText } from "./loader-logo-or-text";

/**
 * The Studio loading screen: the title's art blurred and dimmed behind its logo, one quiet status
 * line with a small spinner, then "Choose another source" and "Cancel". It fades in softly and
 * fades out with the classic loader's timing when the first frame arrives.
 */
export function StudioPlayerLoader({
  showing,
  backdrop,
  logo,
  fallbackText,
  episodeLine,
  status,
  detail,
  warning,
  noPeers,
  onRetry,
  onChooseSource,
  onExit,
}: {
  showing: boolean;
  backdrop: ReactNode;
  logo: string | null;
  fallbackText: string;
  episodeLine?: string;
  status: string;
  detail?: string;
  warning?: string;
  /** No peers answered: show the explanation and a retry in place of the spinner. */
  noPeers: boolean;
  onRetry: () => void;
  /** Back to the stream list; absent for sources that have no other streams. */
  onChooseSource?: () => void;
  onExit: () => void;
}) {
  const t = useT();
  return (
    <div
      data-tauri-drag-region
      className={`absolute inset-0 z-[80] overflow-hidden bg-[#0f0f0f] transition-opacity duration-300 motion-reduce:transition-none ${
        showing ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <Topbar connecting />
      {backdrop}
      <div aria-hidden className="absolute inset-0 bg-black/60" />
      <button
        type="button"
        onClick={onExit}
        aria-label={t("Back")}
        className="absolute start-6 top-14 z-10 grid h-9 w-9 place-items-center rounded-lg text-white/90 transition-colors hover:bg-white/[0.1] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
      >
        <ArrowLeft size={20} strokeWidth={2} className="rtl:rotate-180" aria-hidden />
      </button>
      <div
        data-tauri-drag-region
        className="studio-player-loader-in relative flex h-full flex-col items-center justify-center gap-4 px-8 text-center"
      >
        <div className="max-w-[min(520px,70vw)] [&_img]:max-h-[120px]">
          <LoaderLogoOrText logo={logo} fallbackText={fallbackText} />
        </div>
        {episodeLine && <p className="-mt-1 text-[13px] text-white/65">{episodeLine}</p>}
        {noPeers ? (
          <div className="flex max-w-md flex-col items-center gap-3">
            <p className="text-[13px] font-medium text-white">{t("No peers found")}</p>
            <p className="text-[12.5px] leading-relaxed text-white/60">
              {t(
                "Couldn't connect to any peers for this torrent. It may be unreachable on your network (some ISPs and VPNs block torrent traffic).",
              )}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="h-8 rounded-full bg-white/[0.12] px-4 text-[13px] font-medium text-white transition-colors hover:bg-white/[0.18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
            >
              {t("Try again")}
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1">
            <p
              className="flex items-center gap-2 text-[13px] text-white/85"
              role="status"
              aria-live="polite"
            >
              <Loader2
                size={14}
                strokeWidth={2.2}
                className="animate-spin motion-reduce:animate-none"
                aria-hidden
              />
              {status}
            </p>
            {detail && <p className="text-[12px] tabular-nums text-white/50">{detail}</p>}
          </div>
        )}
        {warning && (
          <p className="max-w-md text-[12px] leading-relaxed text-amber-300/85">{warning}</p>
        )}
        <div className="mt-1 flex flex-col items-center gap-2">
          {onChooseSource && (
            <button
              type="button"
              onClick={onChooseSource}
              className="h-8 rounded-full bg-white/[0.1] px-4 text-[13px] font-medium text-white/90 backdrop-blur-md transition-colors hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
            >
              {t("Choose another source")}
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="h-8 rounded-full px-3 text-[13px] font-medium text-white/75 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
          >
            {t("Cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
