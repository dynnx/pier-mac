import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "@/components/icons/music-icons";
import { useT } from "@/lib/i18n";
import { APPLE_MUSIC, isAppleMusicError } from "@/lib/music/apple-music";
import { catalogPlaylistPage } from "@/lib/music/catalog";
import { useMusicPlayback } from "@/lib/music/use-music-playback";
import { useSessionState } from "@/lib/session-state";
import type {
  MusicCatalogItem,
  MusicCatalogRow as MusicCatalogRowData,
  MusicTrack,
} from "@/lib/music/types";
import { MusicCatalogRow } from "./music-catalog-row";
import { LibraryTrackList } from "./music-library-parts";
import { StudioMusicGrid, StudioMusicGridSkeleton } from "./studio-music-grid";
import { StudioMusicMenu } from "./studio-music-menu";
import { useMusicSourcePicker } from "./music-source-picker";
import { registerMusicCatalogOrigin } from "@/lib/music/playback-origin";
import type { AppleLibraryStatus } from "./use-apple-library";

type Section = "recent" | "playlists" | "artists" | "albums" | "songs";
type Sort = "added" | "title" | "artist" | "album";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "recent", label: "studio.music.sortAdded" },
  { id: "playlists", label: "music.playlists" },
  { id: "artists", label: "music.library.artists" },
  { id: "albums", label: "music.library.albums" },
  { id: "songs", label: "music.explore.lane.songs" },
];
const SORT_LABEL: Record<Sort, string> = {
  added: "studio.music.sortAdded",
  title: "music.playlistTools.title",
  artist: "studio.music.kindArtist",
  album: "music.playlistTools.album",
};
const ALL_SONGS = `${APPLE_MUSIC}:playlist:library`;
/** About three lines of covers on a wide window. */
const RECENT_LIMIT = 24;

const text = (item: MusicCatalogItem) =>
  item.kind === "track" || item.kind === "album"
    ? `${item.title} ${item.artist}`
    : `${item.name} ${item.subtitle ?? ""}`;
const fold = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const compare = (left: string, right: string) =>
  left.localeCompare(right, undefined, { sensitivity: "base", numeric: true });

/** The Music app's library, laid out the way the Music app lays it out. */
export function StudioAppleLibrary({
  rows,
  status,
  error,
  revision,
  onRefresh,
  onOpen,
}: {
  rows: MusicCatalogRowData[];
  status: AppleLibraryStatus;
  error: string;
  revision: number;
  onRefresh: () => void;
  onOpen: (item: MusicCatalogItem, siblings: MusicCatalogItem[]) => void;
}) {
  const t = useT();
  const [section, setSection] = useSessionState<Section>("music.apple.section", "recent");
  const [sorts, setSorts] = useSessionState<Partial<Record<Section, Sort>>>(
    "music.apple.sorts",
    {},
  );
  const [query, setQuery] = useState("");
  const itemsOf = (kind: string) =>
    rows.find((row) => row.id === `${APPLE_MUSIC}:${kind}`)?.items ?? [];
  const favorites = rows.find((row) => row.id === `${APPLE_MUSIC}:favorites`);
  const albums = itemsOf("albums");
  const sort = sorts[section] ?? (section === "albums" ? "title" : "added");
  const needle = fold(query.trim());

  const shown = useMemo(() => {
    if (section === "songs") return [];
    if (section === "recent") return albums.slice(0, RECENT_LIMIT);
    // The whole library is a playlist to the Music app, but here it is the Songs page.
    let items = itemsOf(section).filter((item) => item.id !== ALL_SONGS);
    if (needle) items = items.filter((item) => fold(text(item)).includes(needle));
    if (section === "albums" && sort !== "added")
      items = [...items].sort((left, right) =>
        left.kind === "album" && right.kind === "album"
          ? compare(
              sort === "artist" ? `${left.artist} ${left.title}` : left.title,
              sort === "artist" ? `${right.artist} ${right.title}` : right.title,
            )
          : 0,
      );
    return items;
  }, [rows, section, needle, sort]);

  const sortable: Sort[] =
    section === "songs"
      ? ["added", "title", "artist", "album"]
      : section === "albums"
        ? ["added", "title", "artist"]
        : [];
  const loading = (status === "loading" || status === "idle") && rows.length === 0;

  if (status === "error" && rows.length === 0)
    return (
      <div className="studio-music-message">
        <p role="alert">
          {isAppleMusicError(error) ? t(error) : error || t("music.appleMusic.failed")}
        </p>
        <button type="button" className="studio-music-button" onClick={onRefresh}>
          {t("common.retry")}
        </button>
      </div>
    );
  return (
    <section aria-label={t("music.appleMusic.title")} className="studio-music-library">
      <div className="studio-music-bar">
        <nav className="studio-music-chips" aria-label={t("music.appleMusic.title")}>
          {SECTIONS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              data-apple-section={`${APPLE_MUSIC}:${id}`}
              aria-current={section === id ? "page" : undefined}
              onClick={() => {
                setSection(id);
                setQuery("");
              }}
            >
              {t(label)}
            </button>
          ))}
        </nav>
        {section !== "recent" && (
          <div className="studio-music-tools">
            <label className="studio-music-filter">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={query}
                maxLength={200}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t("music.lab.filter")}
                placeholder={t("music.lab.filter")}
              />
              {query && (
                <button
                  type="button"
                  aria-label={t("music.search.clear")}
                  onClick={() => setQuery("")}
                >
                  <X size={15} />
                </button>
              )}
            </label>
            {sortable.length > 0 && (
              <StudioMusicMenu
                label={t("music.sort.label")}
                trigger={t(SORT_LABEL[sort])}
                width={200}
                entries={sortable.map((id) => ({
                  id,
                  label: t(SORT_LABEL[id]),
                  checked: sort === id,
                  onSelect: () => setSorts((current) => ({ ...current, [section]: id })),
                }))}
              />
            )}
          </div>
        )}
      </div>

      {status === "ready" && albums.length === 0 && itemsOf("recent").length === 0 ? (
        <div className="studio-music-message">
          <p>{t("music.appleMusic.empty")}</p>
        </div>
      ) : section === "songs" ? (
        <AppleSongs revision={revision} albums={albums} needle={needle} sort={sort} />
      ) : loading ? (
        <StudioMusicGridSkeleton round={section === "artists"} />
      ) : (
        <StudioMusicGrid
          key={section}
          items={shown}
          onOpen={onOpen}
          subtitleFor={(item) =>
            item.kind === "playlist" && typeof item.trackCount === "number"
              ? t("music.card.trackCount", { count: item.trackCount })
              : undefined
          }
          empty={<p className="studio-music-note">{t("music.searchEmpty")}</p>}
        />
      )}
      {section === "recent" && favorites && favorites.items.length > 0 && (
        <MusicCatalogRow
          row={{ ...favorites, title: t("studio.music.sortFavorites"), titleLiteral: true }}
          status="ready"
          onOpen={(item) => onOpen(item, favorites.items)}
          playable
        />
      )}
      {!loading && <p className="studio-music-footnote">{t("music.appleMusic.audio")}</p>}
    </section>
  );
}

function AppleSongs({
  revision,
  albums,
  needle,
  sort,
}: {
  revision: number;
  albums: MusicCatalogItem[];
  needle: string;
  sort: Sort;
}) {
  const t = useT();
  const { likedTracks } = useMusicPlayback();
  const { openSourcePicker } = useMusicSourcePicker();
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const run = useRef(0);
  const likedIds = useMemo(() => likedTracks.map((track) => track.id), [likedTracks]);

  useEffect(() => {
    const id = ++run.current;
    setStatus("loading");
    void (async () => {
      const all: MusicTrack[] = [];
      let cursor: string | null = null;
      do {
        const page = await catalogPlaylistPage(
          { id: ALL_SONGS, connectorId: APPLE_MUSIC, name: "", artwork: [] },
          cursor,
        );
        if (id !== run.current) return;
        all.push(
          ...page.items.filter(
            (item): item is Extract<MusicCatalogItem, { kind: "track" }> => item.kind === "track",
          ),
        );
        // The first page is up at once; the rest fills in behind it.
        setTracks([...all]);
        cursor = page.nextCursor && page.nextCursor !== cursor ? page.nextCursor : null;
      } while (cursor);
      setStatus("ready");
    })().catch(() => {
      if (id === run.current) setStatus("error");
    });
    return () => {
      run.current += 1;
    };
  }, [revision, attempt]);

  // Covers arrive with the albums, so a song read earlier picks its cover up from there.
  const covers = useMemo(() => {
    const map = new Map<string, string>();
    for (const album of albums)
      if (album.kind === "album" && album.artwork) {
        map.set(`${fold(album.title)}|${fold(album.artist)}`, album.artwork);
        if (!map.has(fold(album.title))) map.set(fold(album.title), album.artwork);
      }
    return map;
  }, [albums]);

  const shown = useMemo(() => {
    let list = tracks.map((track) => {
      if (track.artwork || !track.album) return track;
      const artwork =
        covers.get(`${fold(track.album)}|${fold(track.artist)}`) ?? covers.get(fold(track.album));
      return artwork ? { ...track, artwork } : track;
    });
    if (needle)
      list = list.filter((track) =>
        fold(`${track.title} ${track.artist} ${track.album ?? ""}`).includes(needle),
      );
    if (sort !== "added") {
      const key = (track: MusicTrack) =>
        sort === "title"
          ? track.title
          : sort === "artist"
            ? `${track.artist} ${track.album ?? ""}`
            : `${track.album ?? ""} ${track.artist}`;
      list = [...list].sort((left, right) => compare(key(left), key(right)));
    }
    return list;
  }, [tracks, covers, needle, sort]);

  if (status === "error" && tracks.length === 0)
    return (
      <div className="studio-music-message">
        <p role="alert">{t("music.appleMusic.failed")}</p>
        <button
          type="button"
          className="studio-music-button"
          onClick={() => setAttempt((value) => value + 1)}
        >
          {t("common.retry")}
        </button>
      </div>
    );
  if (tracks.length === 0 && status === "loading") return <StudioMusicGridSkeleton />;
  return (
    <LibraryTrackList
      title=""
      subtitle=""
      view="compact"
      tracks={shown}
      likedIds={likedIds}
      selectedPlaylist={null}
      showControls={false}
      emptyCopy={t(needle ? "music.searchEmpty" : "music.appleMusic.empty")}
      onPlay={(track, queue) => {
        registerMusicCatalogOrigin(
          {
            kind: "playlist",
            id: ALL_SONGS,
            connectorId: APPLE_MUSIC,
            name: t("music.appleMusic.title"),
            artwork: [],
          },
          queue,
        );
        openSourcePicker(track, queue);
      }}
    />
  );
}
