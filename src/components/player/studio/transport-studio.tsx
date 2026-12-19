import "./studio-player.css";
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { ArrowLeft, ChevronUp } from "lucide-react";
import { useT } from "@/lib/i18n";
import { harborServer } from "@/lib/server/info";
import { usePlaybackPositionGated } from "@/lib/player/playback-clock";
import {
  controlsInSlot,
  type PlayerChromeConfig,
  type PlayerControlId,
} from "@/lib/player-chrome";
import { SongIdToast } from "@/components/song-id-toast";
import {
  renderControl,
  type ControlContext,
} from "../transport/control-renderer";
import { SeekBar } from "../transport/seek-bar";
import { LiveBadge, GoToLive, LiveSeekBar } from "../transport/live-controls";
import { Tooltip } from "../transport/tooltip";
import { withHotkey } from "../transport/hotkey-label";
import { fmtTime } from "../transport/transport-utils";
import { BarButton } from "./menu-parts";
import { StudioSettingsMenu } from "./studio-settings-menu";
import { StudioStreamStats } from "./studio-stream-stats";
import { StudioPreferences, type PreferencesTab } from "./studio-preferences";

/** Controls the Studio bar places itself; everything else the user shows goes in the tray. */
const PLACED = new Set<PlayerControlId>([
  "back",
  "title-info",
  "play-pause",
  "seek-back",
  "seek-forward",
  "prev-episode",
  "next-episode",
  "volume",
  "time-start",
  "time-end",
  "audio-menu",
  "subtitle-menu",
  "pip",
  "fullscreen",
  "local-time",
  "window-controls",
  // The settings menu covers these.
  "speed-menu",
  "stats",
  "edit-layout",
]);
/** Tray controls that stay out even when the tray is closed. */
const PINNED = new Set<PlayerControlId>(["subling"]);
/** In the browser version Cast stays out too. */
const isPinned = (id: PlayerControlId) =>
  PINNED.has(id) || (id === "cast" && harborServer() !== null);
const ALL_SLOTS = [
  "top-left",
  "seek-leading",
  "seek-trailing",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;
const TRAY_KEY = "harbor.studio.player.tray";

function readTray(): boolean {
  try {
    return localStorage.getItem(TRAY_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Harbor's player controls in the Studio look: a back arrow and title lines at the top left, a
 * thin seek line across the bottom, and one quiet row under it: the time on the left, play with a
 * skip either side in the middle, and volume, audio, subtitles, settings, picture in picture and
 * fullscreen on the right, after the stream numbers and the extra controls tray. Every control the classic bar can show is still reachable.
 */
export function TransportStudio({
  ctx,
  chromeConfig,
  visible,
  controlsRef,
  showName,
  isSeries,
  releaseName,
  quality,
  resolution,
  onMenuOpenChange,
}: {
  ctx: ControlContext;
  chromeConfig: PlayerChromeConfig;
  visible: boolean;
  controlsRef: RefObject<HTMLDivElement | null>;
  showName?: string;
  isSeries: boolean;
  releaseName?: string | null;
  quality?: string | null;
  resolution?: string | null;
  onMenuOpenChange?: (open: boolean) => void;
}) {
  const t = useT();
  const { snap } = ctx;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [prefsTab, setPrefsTab] = useState<PreferencesTab | null>(null);
  const [tray, setTray] = useState(readTray);
  const [sharedMenuOpen, setSharedMenuOpen] = useState(false);
  const sharedOpen = useRef(new Set<string>());

  // The shared menus (subtitles, audio, extras) report their own open state; keep the chrome
  // awake while any one of them is open.
  const trackShared = useCallback(
    (id: string) => (open: boolean) => {
      if (open) sharedOpen.current.add(id);
      else sharedOpen.current.delete(id);
      setSharedMenuOpen(sharedOpen.current.size > 0);
    },
    [],
  );
  const [setters] = useState(() => ({
    audio: trackShared("audio"),
    subtitle: trackShared("subtitle"),
    speed: trackShared("speed"),
    aspect: trackShared("aspect"),
    chapter: trackShared("chapter"),
    extra: trackShared("extra"),
    anime4k: trackShared("anime4k"),
  }));

  useEffect(() => {
    onMenuOpenChange?.(
      settingsOpen || statsOpen || prefsTab != null || sharedMenuOpen,
    );
  }, [settingsOpen, statsOpen, prefsTab, sharedMenuOpen, onMenuOpenChange]);

  const toggleTray = () =>
    setTray((v) => {
      try {
        localStorage.setItem(TRAY_KEY, v ? "0" : "1");
      } catch {
        // Private windows can refuse storage; the tray still toggles for this session.
      }
      return !v;
    });

  const c: ControlContext = {
    ...ctx,
    setAudioMenuOpen: setters.audio,
    setSubtitleMenuOpen: setters.subtitle,
    setSpeedMenuOpen: setters.speed,
    setAspectMenuOpen: setters.aspect,
    setChapterMenuOpen: setters.chapter,
    setExtraMenuOpen: setters.extra,
    setAnime4kMenuOpen: setters.anime4k,
    // Words beside the arrows would push play out of the middle.
    controlVariants: {
      ...ctx.controlVariants,
      "prev-episode": "condensed",
      "next-episode": "condensed",
    },
  };
  // Both arrows or neither, so play stays in the middle; the one with nowhere to go is greyed out.
  const episodes = ctx.hasPrevEp || ctx.hasNextEp;

  const position = usePlaybackPositionGated(visible);
  const remaining = ctx.timeFormat === "remaining";
  const timeText = remaining
    ? `-${fmtTime(Math.max(0, snap.durationSec - position))}`
    : `${fmtTime(position)} / ${fmtTime(snap.durationSec)}`;

  const seen = new Set<PlayerControlId>();
  const trayIds: PlayerControlId[] = [];
  for (const slot of ALL_SLOTS)
    for (const item of controlsInSlot(chromeConfig, slot)) {
      if (PLACED.has(item.id) || seen.has(item.id)) continue;
      seen.add(item.id);
      trayIds.push(item.id);
    }
  const topRight = controlsInSlot(chromeConfig, "top-right").filter(
    (i) => i.id !== "back" && i.id !== "title-info",
  );
  const shownTray = tray ? trayIds : trayIds.filter(isPinned);
  const hasHidden = trayIds.some((id) => !isPinned(id));

  const small =
    showName && isSeries && showName !== ctx.title ? showName : undefined;
  const streamLine = releaseName
    ? t("Streaming {name}", { name: releaseName })
    : [resolution, quality].filter(Boolean).join(" · ");
  const fade = `studio-chrome-fade ${visible ? "opacity-100" : "pointer-events-none opacity-0"}`;

  return (
    <>
      <SongIdToast />
      <div
        data-tauri-drag-region={ctx.fullscreen ? undefined : ""}
        className={`studio-transport pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-4 px-5 pb-20 pt-4 ${fade}`}
      >
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/15 to-transparent"
        />
        <div className="pointer-events-auto relative flex min-w-0 items-start gap-2.5">
          {ctx.onBack && (
            <Tooltip
              label={withHotkey(t("Back"), "playerClose")}
              side="bottom"
              align="start"
            >
              <BarButton label={t("Back")} onClick={ctx.onBack}>
                <ArrowLeft strokeWidth={2} />
              </BarButton>
            </Tooltip>
          )}
          {ctx.title && (
            <button
              type="button"
              disabled={!ctx.titleClickable}
              onClick={ctx.onTitleClick}
              className="min-w-0 max-w-[min(560px,60vw)] rounded-lg px-1 pt-0.5 text-start disabled:cursor-default enabled:hover:bg-white/[0.04]"
            >
              {small && (
                <div className="truncate text-[12px] text-white/60">
                  {small}
                </div>
              )}
              <div className="truncate text-[14px] leading-5">
                <span className="font-semibold text-white">{ctx.title}</span>
                {ctx.subtitle && ctx.subtitle !== small && (
                  <span className="ms-1.5 text-white/60">{ctx.subtitle}</span>
                )}
              </div>
              {streamLine && (
                <div className="mt-0.5 truncate text-[12px] text-white/45">
                  {streamLine}
                </div>
              )}
            </button>
          )}
        </div>
        {topRight.length > 0 && (
          <div className="pointer-events-auto relative flex items-center gap-1">
            {topRight.map((i) => (
              <Fragment key={i.id}>{renderControl(i.id, c)}</Fragment>
            ))}
          </div>
        )}
      </div>

      <div
        ref={controlsRef}
        dir="ltr"
        className={`studio-transport pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col px-3.5 pb-2.5 pt-20 ${fade}`}
      >
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent"
        />
        <div className="pointer-events-auto relative -mb-2 flex items-center gap-3">
          {ctx.isLiveChannel ? (
            <>
              <LiveBadge />
              <div className="flex-1">
                <LiveSeekBar
                  durationSec={snap.durationSec}
                  onSeek={ctx.onSeek}
                  active={visible}
                />
              </div>
              <GoToLive durationSec={snap.durationSec} onSeek={ctx.onSeek} />
            </>
          ) : (
            <div className="flex-1">
              <SeekBar
                durationSec={snap.durationSec}
                onSeek={ctx.onSeek}
                active={visible}
                chapters={snap.chapters}
              />
            </div>
          )}
        </div>
        <div className="pointer-events-auto relative flex items-center gap-1">
          <div className="flex flex-1 basis-0 items-center">
            {!ctx.isLiveChannel && snap.durationSec > 0 && (
              <button
                type="button"
                onClick={ctx.onCycleTimeFormat}
                className="shrink-0 rounded-md px-1 text-[15px] font-medium tabular-nums text-white/90 transition-colors hover:text-white"
              >
                {timeText}
              </button>
            )}
          </div>
          <div className="studio-player-main flex shrink-0 items-center gap-1">
            {episodes && renderControl("prev-episode", c)}
            {renderControl("seek-back", c)}
            {renderControl("play-pause", c)}
            {renderControl("seek-forward", c)}
            {episodes && renderControl("next-episode", c)}
          </div>
          <div className="relative flex flex-1 basis-0 items-center justify-end gap-0.5">
            {!ctx.compact && (
              <StudioStreamStats
                releaseName={releaseName}
                onOpenChange={setStatsOpen}
              />
            )}
            {shownTray.length > 0 && (
              <div
                key={tray ? "open" : "closed"}
                className="studio-player-page-in flex items-center gap-0.5"
              >
                {shownTray.map((id) => (
                  <Fragment key={id}>{renderControl(id, c)}</Fragment>
                ))}
              </div>
            )}
            {hasHidden && (
              <Tooltip label={tray ? t("Fewer controls") : t("More controls")}>
                <BarButton
                  label={tray ? t("Fewer controls") : t("More controls")}
                  onClick={toggleTray}
                  expanded={tray}
                >
                  <ChevronUp
                    strokeWidth={2}
                    className={`transition-transform duration-200 motion-reduce:transition-none ${
                      tray ? "rotate-180" : ""
                    }`}
                  />
                </BarButton>
              </Tooltip>
            )}
            {renderControl("volume", c)}
            {renderControl("audio-menu", { ...c, tight: false })}
            {renderControl("subtitle-menu", c)}
            <StudioSettingsMenu
              ctx={c}
              quality={quality}
              resolution={resolution}
              releaseName={releaseName}
              onOpenChange={setSettingsOpen}
              onOpenPreferences={setPrefsTab}
            />
            {renderControl("pip", c)}
            {renderControl("fullscreen", c)}
          </div>
        </div>
      </div>
      {prefsTab && (
        <StudioPreferences
          initialTab={prefsTab}
          onClose={() => setPrefsTab(null)}
        />
      )}
    </>
  );
}
