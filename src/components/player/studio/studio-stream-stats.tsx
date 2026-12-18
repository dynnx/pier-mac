import { useEffect, useRef } from "react";
import { ArrowDown, Users } from "lucide-react";
import { useT } from "@/lib/i18n";
import {
  useStreamStats,
  fmtRate,
  downloadedPct,
} from "@/views/player/stream-stats-store";
import { MenuPanel, useStudioMenu } from "./menu-parts";

/**
 * The grey live numbers for a torrent stream in the bar (speed, peers, share on disk). A click
 * opens the "Torrent stream" card. Hidden for direct and debrid links, which have no swarm.
 */
export function StudioStreamStats({
  releaseName,
  onOpenChange,
}: {
  releaseName?: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const stats = useStreamStats();
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const menu = useStudioMenu([btnRef, panelRef], onOpenChange);
  const { close } = menu;
  useEffect(() => {
    if (!stats) close();
  }, [stats, close]);
  if (!stats) return null;
  const pct = downloadedPct(stats);
  const peers = stats.unchoked > 0 ? stats.unchoked : stats.peers;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={menu.toggle}
        aria-expanded={menu.open}
        aria-label={t("Torrent stream")}
        className="flex h-[34px] shrink-0 items-center gap-3 rounded-lg px-2 text-[12px] font-medium tabular-nums text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
      >
        <span className="flex items-center gap-1">
          <ArrowDown size={13} strokeWidth={2} aria-hidden />
          {fmtRate(stats.downloadSpeed)}
        </span>
        <span className="flex items-center gap-1">
          <Users size={13} strokeWidth={2} aria-hidden />
          {peers} / {stats.peers}
        </span>
        {pct != null && <span>{pct}%</span>}
      </button>
      {menu.mounted && (
        <MenuPanel
          panelRef={panelRef}
          open={menu.open}
          width={320}
          label={t("Torrent stream")}
        >
          <div className="flex flex-col gap-2 p-2.5">
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-[#f2f2f2]">
                {t("Torrent stream")}
              </div>
              {releaseName && (
                <div
                  className="mt-0.5 truncate text-[12px] text-[#a1a1a1]"
                  title={releaseName}
                >
                  {releaseName}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2 rounded-[10px] bg-white/[0.05] p-3 text-[12.5px] tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-[#a1a1a1]">
                  {t("Download")}{" "}
                  <span className="ms-1 text-[#f2f2f2]">
                    {fmtRate(stats.downloadSpeed)}
                  </span>
                </span>
                <span className="text-[#a1a1a1]">
                  {t("Peers")}{" "}
                  <span className="ms-1 text-[#f2f2f2]">{peers}</span>
                </span>
              </div>
              <div className="h-[3px] overflow-hidden rounded-full bg-white/[0.12]">
                <div
                  className="h-full rounded-full bg-[#f2f2f2] transition-[width] duration-500 ease-out motion-reduce:transition-none"
                  style={{ width: `${pct ?? 0}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[#a1a1a1]">
                <span>
                  {pct != null
                    ? t("{n}% downloaded", { n: pct })
                    : t("Size unknown")}
                </span>
                <span>
                  {t("Found")}{" "}
                  <span className="ms-1 text-[#f2f2f2]">{stats.peers}</span>
                </span>
              </div>
              {!stats.sawData && (
                <div className="text-[11.5px] text-[#a1a1a1]">
                  {stats.peerSearchRunning
                    ? t("Finding peers")
                    : t("Connecting")}
                </div>
              )}
            </div>
          </div>
        </MenuPanel>
      )}
    </>
  );
}
