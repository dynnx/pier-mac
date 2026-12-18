import {
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { History, Infinity as InfinityIcon } from "lucide-react";
import { IconButton, MenuItem, MenuSeparator, Popover, Toggle } from "@/components/studio";
import { MusicGlyph } from "@/components/icons/music-glyph";
import { Poster } from "@/components/poster";
import { Slider } from "@/components/slider";
import { CastIcon } from "@/components/player/cast-icon";
import { useWindowButtonsOver } from "@/chrome/studio/use-window-buttons-over";
import { useT } from "@/lib/i18n";
import {
  nextMusic,
  playMusic,
  previousMusic,
  seekMusic,
  setMusicQueue,
  setMusicVolume,
  toggleMusicLiked,
  toggleMusicPlayback,
} from "@/lib/music/player";
import { useMusicClock, useMusicPlayback } from "@/lib/music/use-music-playback";
import {
  cycleMusicRepeat,
  setMusicPriorityNext,
  toggleMusicShuffle,
  useMusicTransport,
} from "@/lib/music/transport";
import { musicVolumeCeiling } from "@/lib/music/audio-settings";
import {
  setMusicAppearance,
  useMusicAppearance,
  useMusicArtworkColor,
  useMusicArtworkPalette,
} from "@/lib/music/appearance";
import { usePlaylistAutoplay, setPlaylistAutoplayEnabled } from "@/lib/music/playlist-autoplay";
import { musicOriginName, useMusicPlaybackOrigin } from "@/lib/music/playback-origin";
import { readMusicPreference, writeMusicPreference } from "@/lib/music/preferences";
import { musicTrackQuality } from "@/lib/music/quality";
import { musicSourceName } from "@/lib/music/recovery";
import { artistCreditParts } from "@/lib/music/search-artists";
import type { MusicExploreRequest } from "@/lib/music/navigation";
import type { MusicArtistRef, MusicTrack } from "@/lib/music/types";
import { MusicArtistLink } from "./music-artist-link";
import { MusicServiceLogo } from "./music-service-logo";
import { MusicNowSearch } from "./music-now-search";
import { QueueSnapshotsDialog } from "./music-queue-snapshots";
import { STUDIO_RING_REACH, StudioVisualizerRing } from "./studio-visualizer-ring";
import "./studio-now-playing.css";

export type StudioNowPanel = "queue" | "lyrics" | "history" | "about";
const RING_KEY = "harbor.music.studio-ring.v1";
const ART_MAX = 430;
/** The signal levels block between the artwork and the title, with its spacing. */
const LEVELS_HEIGHT = 156;

function timeLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

function totalMinutes(tracks: readonly MusicTrack[]): number {
  return Math.round(tracks.reduce((sum, track) => sum + (track.durationSeconds || 0), 0) / 60);
}

/** Only this line follows the clock, so a position tick never redraws the panel beside it. */
function StudioNowProgress({ duration, disabled }: { duration: number; disabled: boolean }) {
  const t = useT();
  const clock = useMusicClock();
  const [scrub, setScrub] = useState<number | null>(null);
  const dragging = useRef(false);
  const length = Math.max(duration, 1);
  const position = Math.max(0, Math.min(scrub ?? clock, length));
  const commit = (value: number) => {
    if (!dragging.current) return;
    dragging.current = false;
    seekMusic(value);
    setScrub(null);
  };
  return (
    <div className="studio-now-progress">
      <div
        className="studio-now-seek"
        style={{ "--studio-now-fill": `${(position / length) * 100}%` } as CSSProperties}
      >
        <span className="studio-now-seek-rail" aria-hidden="true">
          <span className="studio-now-seek-fill" />
          <span className="studio-now-seek-thumb" />
        </span>
        <input
          type="range"
          min={0}
          max={length}
          step={1}
          value={position}
          disabled={disabled}
          aria-label={t("music.position")}
          aria-valuetext={`${timeLabel(position)} / ${timeLabel(length)}`}
          onPointerDown={(event) => {
            if (event.button !== 0 || disabled) return;
            dragging.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={(event) => commit(Number(event.currentTarget.value))}
          onPointerCancel={() => {
            dragging.current = false;
            setScrub(null);
          }}
          onChange={(event) => {
            const value = Number(event.currentTarget.value);
            if (dragging.current) setScrub(value);
            else seekMusic(value);
          }}
        />
      </div>
      <div className="studio-now-times" dir="ltr">
        <span>{timeLabel(position)}</span>
        <span>{timeLabel(length)}</span>
      </div>
    </div>
  );
}

/** Recently played, newest first. Playing one keeps the rest of the history after it. */
function StudioNowHistory({ onArtist }: { onArtist: (track: MusicTrack) => void }) {
  const t = useT();
  const { recents, current } = useMusicPlayback();
  const rows = recents.filter(
    (track) => !(track.id === current?.id && track.connectorId === current?.connectorId),
  );
  if (!rows.length)
    return (
      <div className="studio-now-empty">
        <History size={22} strokeWidth={1.75} aria-hidden="true" />
        <p>{t("studio.music.historyEmpty")}</p>
      </div>
    );
  return (
    <ol className="studio-now-rows">
      {rows.map((track, index) => (
        <li key={`${track.connectorId ?? ""}:${track.id}:${index}`} className="studio-now-row">
          <button
            type="button"
            className="studio-now-row-main"
            onClick={() => void playMusic(track, rows.slice(index)).catch(() => {})}
            aria-label={t("music.playTrack", { title: track.title, artist: track.artist })}
          >
            <span className="studio-now-row-art">
              <Poster
                src={track.artwork}
                seed={track.id}
                ratio="square"
                lazy
                className="w-full [--poster-radius:0px]"
              />
              <span className="studio-now-row-play" aria-hidden="true">
                <MusicGlyph name="play" size={14} />
              </span>
            </span>
            <span className="studio-now-row-copy">
              <strong>{track.title}</strong>
            </span>
          </button>
          <button type="button" className="studio-now-row-artist" onClick={() => onArtist(track)}>
            {track.artist}
          </button>
          <span className="studio-now-row-time" dir="ltr">
            {track.durationLabel}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The Studio full-screen player: the window takes the album's colours, the artwork sits in a ring
 * of live level bars, the transport lives under it, and a side panel holds Up next, Lyrics,
 * History and the listening details. Every control of the classic window is still here; the ones
 * without a place in the layout sit in the ⋯ menu.
 */
export function StudioNowPlaying({
  inset,
  closing,
  closeRef,
  onClose,
  current,
  display,
  liked,
  panel,
  onPanel,
  lyricsOff,
  karaoke,
  onKaraoke,
  lyricsBody,
  aboutBody,
  upNextBody,
  levels,
  karaokeLayer,
  artMenu,
  speakerActive,
  speakerDevice,
  outputLabel,
  onExplore,
  onAudio,
  onSpeakers,
  onSource,
  onQueue,
}: {
  inset: number;
  closing: boolean;
  closeRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  current: MusicTrack;
  display: MusicTrack;
  liked: boolean;
  panel: StudioNowPanel;
  onPanel: (panel: StudioNowPanel) => void;
  lyricsOff: boolean;
  karaoke: boolean;
  onKaraoke: (open: boolean) => void;
  lyricsBody: ReactNode;
  aboutBody: ReactNode;
  upNextBody: ReactNode;
  levels: ReactNode;
  karaokeLayer: ReactNode;
  artMenu: { menu: ReactNode; onContextMenu: (event: ReactMouseEvent<HTMLElement>) => void };
  speakerActive: boolean;
  speakerDevice: Parameters<typeof CastIcon>[0]["device"] | null | undefined;
  outputLabel: string | undefined;
  onExplore: (
    kind: MusicExploreRequest["kind"],
    artist?: MusicArtistRef,
    track?: MusicTrack,
  ) => void;
  onAudio: () => void;
  onSpeakers: () => void;
  onSource: () => void;
  onQueue: () => void;
}) {
  const t = useT();
  useWindowButtonsOver();
  const player = useMusicPlayback();
  const transport = useMusicTransport();
  const appearance = useMusicAppearance();
  const origin = useMusicPlaybackOrigin();
  const autoplay = usePlaylistAutoplay();
  const [panelOpen, setPanelOpen] = useState(false);
  const [ring, setRing] = useState(() => readMusicPreference(RING_KEY) !== "0");
  const [menuOpen, setMenuOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [artSize, setArtSize] = useState(320);
  const audibleVolume = useRef(player.volume > 0 ? player.volume : 0.82);
  useEffect(() => {
    if (player.volume > 0) audibleVolume.current = player.volume;
  }, [player.volume]);

  const palette = useMusicArtworkPalette(display.artwork, appearance.artworkColors);
  const accent = useMusicArtworkColor(display.artwork, appearance.artworkColors);
  const dark = palette[0];
  const bright = palette[palette.length - 1];

  const hasLevels = Boolean(levels);

  // The artwork is as large as the stage allows once the text and controls under it have room.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const width = stage.clientWidth - STUDIO_RING_REACH * 2 - 24;
      const height = stage.clientHeight - 354 - (hasLevels ? LEVELS_HEIGHT : 0);
      setArtSize(Math.max(160, Math.min(ART_MAX, Math.floor(Math.min(width, height)))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [hasLevels]);

  const openPanel = (next: StudioNowPanel) => {
    setSearching(false);
    if (panelOpen && panel === next) {
      setPanelOpen(false);
      return;
    }
    onPanel(next);
    setPanelOpen(true);
  };

  const playing = player.phase === "playing";
  const resolving = player.phase === "resolving";
  const duration = Math.max(player.duration || current.durationSeconds || 0, 1);
  const ceiling = musicVolumeCeiling(current.connectorId);
  const quality = musicTrackQuality(current);
  const position = player.queueIndex >= 0 && player.queue.length > 1;
  const upcoming = player.queueIndex >= 0 ? player.queue.slice(player.queueIndex + 1) : [];
  const originName = origin ? musicOriginName(origin) : "";
  const fromLabel =
    origin?.kind === "playlist" || (origin?.kind === "spotify" && origin.collection === "playlist")
      ? t("studio.music.fromPlaylist")
      : origin?.kind === "catalog" && origin.item.kind === "artist"
        ? t("studio.music.fromArtist")
        : origin?.kind === "catalog" && origin.item.kind === "album"
          ? t("studio.music.fromAlbum")
          : t("studio.music.playingFrom");
  const heading = originName || display.album || musicSourceName(current);
  const repeatLabel =
    transport.repeat === "one"
      ? t("music.transport.repeatOne")
      : transport.repeat === "all"
        ? t("music.transport.repeatAll")
        : t("music.transport.repeat");
  const pills: { id: StudioNowPanel; label: string }[] = [
    { id: "queue", label: t("music.now.next") },
    { id: "lyrics", label: t("Lyrics") },
    { id: "history", label: t("studio.music.history") },
    { id: "about", label: t("studio.music.details") },
  ];

  const toggleRing = () => {
    setRing((on) => {
      writeMusicPreference(RING_KEY, on ? "0" : "1");
      return !on;
    });
  };
  const closeMenu = () => setMenuOpen(false);
  const style = {
    insetInlineStart: inset,
    ...(dark && bright
      ? {
          "--studio-now-top": `color-mix(in srgb, ${bright} 46%, var(--studio-night))`,
          "--studio-now-bottom": `color-mix(in srgb, ${dark} 58%, #0a0a0a)`,
        }
      : {}),
    ...(accent
      ? { "--studio-now-accent": accent.color, "--studio-now-accent-ink": accent.ink }
      : {}),
  } as CSSProperties;

  return (
    <>
      <section
        className="studio-now"
        data-now-playing
        data-studio-now
        data-closing={closing ? "1" : undefined}
        data-panel-open={panelOpen ? "1" : undefined}
        data-tinted={dark && bright ? "1" : undefined}
        style={style}
        aria-label={t("music.now.title")}
      >
        <div className="studio-now-tint" aria-hidden="true" />
        <div data-tauri-drag-region className="studio-now-drag" aria-hidden="true" />
        <header className="studio-now-header">
          <IconButton
            ref={closeRef}
            label={t("music.now.collapse")}
            icon={<MusicGlyph name="collapse" size={20} />}
            onClick={onClose}
          />
          <div className="studio-now-origin">
            <span>{fromLabel}</span>
            <button
              type="button"
              onClick={() => onExplore(display.album ? "album" : "artist")}
              title={heading}
            >
              {heading}
            </button>
          </div>
          <div className="studio-now-header-actions">
            <IconButton
              label={t("studio.music.ring")}
              aria-pressed={ring}
              data-on={ring || undefined}
              icon={<MusicGlyph name="waveform" size={19} />}
              onClick={toggleRing}
            />
            <IconButton
              ref={moreRef}
              label={t("More options")}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              icon={<MusicGlyph name="more" size={20} />}
              onClick={() => setMenuOpen((open) => !open)}
            />
            <Popover anchorRef={moreRef} open={menuOpen} onClose={closeMenu} width={248}>
              <MenuItem
                icon={<MusicGlyph name="search" size={16} />}
                label={t("music.searchPlaceholder")}
                onSelect={() => {
                  closeMenu();
                  setPanelOpen(true);
                  setSearching(true);
                }}
              />
              <MenuItem
                icon={<MusicGlyph name="queue" size={16} />}
                label={t("music.transport.openQueue")}
                onSelect={() => {
                  closeMenu();
                  onQueue();
                }}
              />
              <MenuItem
                icon={<MusicGlyph name="microphone" size={16} />}
                label={t("Karaoke")}
                checked={karaoke}
                disabled={lyricsOff}
                onSelect={() => {
                  closeMenu();
                  onKaraoke(!karaoke);
                }}
              />
              <MenuItem
                icon={<MusicGlyph name="video" size={16} />}
                label={t("music.now.videos")}
                onSelect={() => {
                  closeMenu();
                  onExplore("videos");
                }}
              />
              <MenuSeparator />
              <MenuItem
                icon={<MusicGlyph name="artist" size={16} />}
                label={t("music.now.exploreArtist")}
                onSelect={() => {
                  closeMenu();
                  onExplore("artist");
                }}
              />
              {display.album && (
                <MenuItem
                  icon={<MusicGlyph name="album" size={16} />}
                  label={t("studio.music.goToAlbum")}
                  onSelect={() => {
                    closeMenu();
                    onExplore("album");
                  }}
                />
              )}
              <MenuItem
                icon={<MusicServiceLogo source={current.connectorId ?? ""} size={16} />}
                label={t("music.source.another")}
                onSelect={() => {
                  closeMenu();
                  onSource();
                }}
              />
              <MenuSeparator />
              <MenuItem
                icon={<MusicGlyph name="palette" size={16} />}
                label={t("music.now.colors")}
                checked={appearance.artworkColors}
                onSelect={() => setMusicAppearance({ artworkColors: !appearance.artworkColors })}
              />
              <MenuItem
                icon={<MusicGlyph name="waveform" size={16} />}
                label={t("music.quality.levels")}
                checked={appearance.levels}
                onSelect={() => setMusicAppearance({ levels: !appearance.levels })}
              />
              <MenuItem
                icon={<MusicGlyph name="levels" size={16} />}
                label={t("music.now.visualizer")}
                checked={appearance.dockVisualizer}
                onSelect={() => setMusicAppearance({ dockVisualizer: !appearance.dockVisualizer })}
              />
              <MenuSeparator />
              <MenuItem
                icon={<MusicGlyph name="speaker" size={16} />}
                label={outputLabel ?? t("music.now.output")}
                onSelect={() => {
                  closeMenu();
                  onSpeakers();
                }}
              />
              <MenuItem
                icon={<MusicGlyph name="audio-settings" size={16} />}
                label={t("music.audio.title")}
                onSelect={() => {
                  closeMenu();
                  onAudio();
                }}
              />
            </Popover>
          </div>
        </header>

        <div className="studio-now-body">
          <div ref={stageRef} className="studio-now-stage">
            <div className="studio-now-column" style={{ width: artSize }}>
              {artMenu.menu}
              <div className="studio-now-art-wrap" style={{ width: artSize, height: artSize }}>
                <StudioVisualizerRing
                  track={current}
                  playing={playing}
                  enabled={ring}
                  size={artSize}
                />
                <div
                  key={`${current.connectorId ?? ""}:${current.id}`}
                  className="studio-now-art"
                  onContextMenu={artMenu.onContextMenu}
                >
                  <Poster
                    src={display.artwork}
                    seed={`track:${current.connectorId}:${current.id}`}
                    ratio="square"
                    className="w-full [--poster-radius:0px]"
                  />
                </div>
              </div>
              {levels}
              <div className="studio-now-meta">
                <div className="studio-now-title-row">
                  <h2 key={display.title} className="studio-now-title" title={display.title}>
                    {display.title}
                  </h2>
                  <IconButton
                    label={t(liked ? "music.unsaveTrack" : "music.saveTrack")}
                    aria-pressed={liked}
                    data-on={liked || undefined}
                    className="studio-now-like"
                    icon={<MusicGlyph name={liked ? "heart-filled" : "heart"} size={19} />}
                    onClick={() => toggleMusicLiked(current)}
                  />
                </div>
                <div className="studio-now-artist">
                  <MusicArtistLink
                    name={
                      artistCreditParts(current.artist).length > 1 ? current.artist : display.artist
                    }
                    track={current}
                    onArtist={(name) =>
                      onExplore("artist", undefined, { ...display, artist: name })
                    }
                  />
                </div>
                {display.album && (
                  <button
                    type="button"
                    className="studio-now-album"
                    onClick={() => onExplore("album")}
                  >
                    {display.album}
                  </button>
                )}
                <div className="studio-now-format">
                  <button
                    type="button"
                    onClick={onSource}
                    className="studio-now-source"
                    aria-label={t("music.source.another")}
                    title={musicSourceName(current)}
                  >
                    <MusicServiceLogo
                      source={current.connectorId ?? ""}
                      itemId={current.id}
                      size={14}
                    />
                  </button>
                  {[
                    quality?.format ?? quality?.label,
                    position
                      ? t("studio.music.positionOf", {
                          index: player.queueIndex + 1,
                          count: player.queue.length,
                        })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </div>
              </div>
              <StudioNowProgress duration={duration} disabled={resolving} />
              <div className="studio-now-transport">
                <IconButton
                  label={t("music.transport.shuffle")}
                  aria-pressed={transport.shuffle}
                  data-on={transport.shuffle || undefined}
                  icon={<MusicGlyph name="shuffle" size={19} />}
                  onClick={toggleMusicShuffle}
                />
                <IconButton
                  label={t("music.previous")}
                  size="lg"
                  icon={<MusicGlyph name="previous" size={22} />}
                  onClick={() => void previousMusic()}
                />
                <button
                  type="button"
                  className="studio-now-play"
                  onClick={toggleMusicPlayback}
                  disabled={resolving}
                  aria-label={t(playing ? "music.pause" : "music.play")}
                >
                  {resolving ? (
                    <MusicGlyph name="loading" size={24} className="animate-spin" />
                  ) : (
                    <MusicGlyph name={playing ? "pause" : "play"} size={24} />
                  )}
                </button>
                <IconButton
                  label={t("music.next")}
                  size="lg"
                  icon={<MusicGlyph name="next" size={22} />}
                  onClick={() => void nextMusic()}
                />
                <IconButton
                  label={repeatLabel}
                  aria-pressed={transport.repeat !== "off"}
                  data-on={transport.repeat !== "off" || undefined}
                  icon={
                    <MusicGlyph
                      name={transport.repeat === "one" ? "repeat-one" : "repeat"}
                      size={19}
                    />
                  }
                  onClick={cycleMusicRepeat}
                />
              </div>
              <div className="studio-now-footer">
                <div className="studio-now-volume">
                  <IconButton
                    label={t(player.volume > 0 ? "music.mute" : "music.unmute")}
                    aria-pressed={player.volume === 0}
                    disabled={speakerActive}
                    icon={
                      <MusicGlyph
                        name={player.volume === 0 ? "volume-mute" : "volume-high"}
                        size={18}
                      />
                    }
                    onClick={() => setMusicVolume(player.volume > 0 ? 0 : audibleVolume.current)}
                  />
                  <Slider
                    value={player.volume}
                    min={0}
                    max={ceiling}
                    step={0.02}
                    onChange={setMusicVolume}
                    disabled={speakerActive}
                    ariaLabel={t("music.volume")}
                    className="block w-full"
                  />
                </div>
                <div className="studio-now-footer-actions">
                  <IconButton
                    label={t("Lyrics")}
                    aria-pressed={panelOpen && panel === "lyrics"}
                    data-on={(panelOpen && panel === "lyrics") || undefined}
                    icon={<MusicGlyph name="microphone" size={18} />}
                    onClick={() => openPanel("lyrics")}
                  />
                  <IconButton
                    label={t("music.now.next")}
                    aria-pressed={panelOpen && panel === "queue"}
                    data-on={(panelOpen && panel === "queue") || undefined}
                    icon={<MusicGlyph name="queue" size={18} />}
                    onClick={() => openPanel("queue")}
                  />
                  <IconButton
                    label={
                      speakerActive && speakerDevice
                        ? `${t("music.cast.title")} · ${speakerDevice.name}`
                        : t("music.cast.title")
                    }
                    data-on={speakerActive || undefined}
                    icon={
                      speakerActive && speakerDevice ? (
                        <span className="music-dock-device size-6">
                          <CastIcon device={speakerDevice} size={24} />
                        </span>
                      ) : (
                        <MusicGlyph name="speaker" size={18} />
                      )
                    }
                    onClick={onSpeakers}
                  />
                  <IconButton
                    label={t("music.audio.title")}
                    icon={<MusicGlyph name="audio-settings" size={18} />}
                    onClick={onAudio}
                  />
                </div>
              </div>
            </div>
          </div>

          {panelOpen && (
            <aside className="studio-now-panel" aria-label={t("music.now.details")}>
              <div className="studio-now-panel-head">
                <div
                  className="studio-now-pills"
                  role="tablist"
                  aria-label={t("music.now.details")}
                >
                  {pills.map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      role="tab"
                      aria-selected={!searching && panel === pill.id}
                      onClick={() => {
                        setSearching(false);
                        onPanel(pill.id);
                      }}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
                <IconButton
                  label={t("common.close")}
                  size="sm"
                  icon={<MusicGlyph name="close" size={16} />}
                  onClick={() => {
                    setSearching(false);
                    setPanelOpen(false);
                  }}
                />
              </div>
              <div
                key={searching ? "search" : panel}
                className="studio-now-panel-body"
                data-panel={searching ? "search" : panel}
                role="tabpanel"
              >
                {searching ? (
                  <MusicNowSearch onClose={() => setSearching(false)} />
                ) : panel === "lyrics" ? (
                  lyricsBody
                ) : panel === "history" ? (
                  <StudioNowHistory onArtist={(track) => onExplore("artist", undefined, track)} />
                ) : panel === "about" ? (
                  aboutBody
                ) : (
                  <>
                    <p className="studio-now-label">{t("music.queue.nowPlaying")}</p>
                    <div className="studio-now-row" data-current="1">
                      <span className="studio-now-row-main">
                        <span className="studio-now-row-art">
                          <Poster
                            src={display.artwork}
                            seed={current.id}
                            ratio="square"
                            className="w-full [--poster-radius:0px]"
                          />
                          <span className="studio-now-bars" data-paused={!playing || undefined}>
                            <i />
                            <i />
                            <i />
                          </span>
                        </span>
                        <span className="studio-now-row-copy">
                          <strong>{display.title}</strong>
                          <span>{display.artist}</span>
                        </span>
                      </span>
                      <IconButton
                        label={t(playing ? "music.pause" : "music.play")}
                        size="sm"
                        icon={<MusicGlyph name={playing ? "pause" : "play"} size={15} />}
                        onClick={toggleMusicPlayback}
                      />
                    </div>
                    <div className="studio-now-next-head">
                      <div>
                        <p>
                          {originName
                            ? t("studio.music.nextFrom", { name: originName })
                            : t("music.row.upNext")}
                        </p>
                        <span>
                          {t("studio.music.queueSummary", {
                            count: upcoming.length,
                            minutes: totalMinutes(upcoming),
                          })}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={!upcoming.length}
                        onClick={() => {
                          setMusicPriorityNext(null);
                          setMusicQueue(
                            player.queueIndex >= 0
                              ? player.queue.slice(0, player.queueIndex + 1)
                              : [],
                          );
                        }}
                      >
                        {t("Clear")}
                      </button>
                    </div>
                    {upNextBody}
                  </>
                )}
              </div>
              {!searching && panel === "queue" && (
                <div className="studio-now-panel-foot">
                  <div className="studio-now-autoplay">
                    <span className="studio-now-autoplay-icon" aria-hidden="true">
                      <InfinityIcon size={18} strokeWidth={1.75} />
                    </span>
                    <span className="studio-now-autoplay-copy">
                      <strong>{t("studio.music.autoplay")}</strong>
                      <span>{t("studio.music.autoplayHint")}</span>
                    </span>
                    <Toggle
                      checked={autoplay}
                      onChange={setPlaylistAutoplayEnabled}
                      label={t("music.autoplay.similar")}
                    />
                  </div>
                  <button
                    type="button"
                    className="studio-now-save"
                    disabled={!player.current}
                    onClick={() => setSaving(true)}
                  >
                    {t("studio.music.saveQueue")}
                  </button>
                </div>
              )}
            </aside>
          )}
        </div>
        {karaokeLayer}
      </section>
      {saving && <QueueSnapshotsDialog onClose={() => setSaving(false)} />}
    </>
  );
}
