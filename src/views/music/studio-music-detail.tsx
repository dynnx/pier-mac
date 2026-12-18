import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useT, useUiLanguage } from "@/lib/i18n";
import { loadMusicReleaseMetadata, type MusicReleaseDetails } from "@/lib/music/release-metadata";
import { musicSourceLink } from "@/lib/music/source-link";
import type { MusicCatalogItem, MusicTrack } from "@/lib/music/types";
import { requestMusicGenre, requestMusicLabel } from "@/lib/music/navigation";
import { labelForRelease } from "@/lib/music/label-metadata";
import { MusicServiceLogo } from "@/components/music/music-service-logo";

/** Release facts for a catalog item, keyed so a stale answer never shows on the next page. */
function useReleaseDetails(item: MusicCatalogItem): MusicReleaseDetails | null {
  const { id, kind, connectorId } = item;
  const key = `${connectorId ?? ""}:${kind}:${id}`;
  const [result, setResult] = useState<{ key: string; details: MusicReleaseDetails | null } | null>(
    null,
  );
  useEffect(() => {
    const controller = new AbortController();
    void loadMusicReleaseMetadata({ id, kind, connectorId }, controller.signal)
      .then((details) => {
        if (!controller.signal.aborted) setResult({ key, details });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, details: null });
      });
    return () => controller.abort();
  }, [id, kind, connectorId, key]);
  return result?.key === key ? result.details : null;
}

function totalLength(tracks: readonly MusicTrack[], language: string): string | null {
  const seconds = tracks.reduce((sum, track) => sum + (track.durationSeconds || 0), 0);
  if (!seconds) return null;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60)
    return new Intl.NumberFormat(language, { style: "unit", unit: "minute" }).format(minutes);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const hourText = new Intl.NumberFormat(language, { style: "unit", unit: "hour" }).format(hours);
  return rest
    ? `${hourText} ${new Intl.NumberFormat(language, { style: "unit", unit: "minute" }).format(rest)}`
    : hourText;
}

/** The "About" card beside a Studio album: release date, label, genre, length and source. */
export function StudioAlbumAbout({
  item,
  tracks,
  loading,
}: {
  item: MusicCatalogItem;
  tracks: readonly MusicTrack[];
  loading: boolean;
}) {
  const t = useT();
  const language = useUiLanguage();
  const details = useReleaseDetails(item);
  const source = musicSourceLink(item);
  const length = totalLength(tracks, language);
  const label = details?.recordLabel;
  const rows: { id: string; label: string; value: ReactNode }[] = [];
  if (details?.releaseDate)
    rows.push({
      id: "date",
      label: t("music.metadata.releaseDate"),
      value: new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" }).format(
        new Date(`${details.releaseDate}T00:00:00.000Z`),
      ),
    });
  if (label)
    rows.push({
      id: "label",
      label: t("music.metadata.recordLabel"),
      value: (
        <button
          type="button"
          onClick={() => {
            void labelForRelease(
              item.kind === "album" ? item.artist : "",
              item.kind === "album" ? item.title : "",
              label,
            )
              .then((found) => {
                if (found) requestMusicLabel(found.id, found.name);
              })
              .catch(() => {});
          }}
        >
          {label}
        </button>
      ),
    });
  if (details?.genres.length)
    rows.push({
      id: "genre",
      label: t("music.metadata.genres"),
      value: (
        <span className="studio-album-about-genres">
          {details.genres.map((genre) => (
            <button key={genre} type="button" onClick={() => requestMusicGenre(genre)}>
              {genre}
            </button>
          ))}
        </span>
      ),
    });
  if (!loading && tracks.length)
    rows.push({
      id: "tracks",
      label: t("music.search.tracks"),
      value: t("music.trackCount", { count: tracks.length }),
    });
  if (length) rows.push({ id: "length", label: t("studio.music.length"), value: length });
  if (source)
    rows.push({
      id: "source",
      label: t("studio.music.source"),
      value: (
        <a href={source.url} target="_blank" rel="noreferrer" className="studio-album-about-source">
          <MusicServiceLogo source={item.connectorId ?? ""} size={14} />
          {source.name}
        </a>
      ),
    });
  if (!rows.length) return null;
  return (
    <aside className="studio-album-about" aria-label={t("studio.music.details")}>
      <dl>
        {rows.map((row) => (
          <div key={row.id}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

/** Credits for a Studio album: the release's contributors, then every artist on its tracks. */
export function StudioAlbumCredits({
  item,
  tracks,
  onArtist,
}: {
  item: MusicCatalogItem;
  tracks: readonly MusicTrack[];
  onArtist: (name: string, track?: MusicTrack) => void;
}) {
  const t = useT();
  const details = useReleaseDetails(item);
  const performers = useMemo(() => {
    const counts = new Map<string, { count: number; track: MusicTrack }>();
    for (const track of tracks) {
      const name = track.artist.trim();
      if (!name) continue;
      const entry = counts.get(name);
      if (entry) entry.count += 1;
      else counts.set(name, { count: 1, track });
    }
    return [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
  }, [tracks]);
  const contributors = details?.contributors ?? [];
  if (!contributors.length && !performers.length)
    return <p className="studio-album-empty">{t("studio.music.creditsEmpty")}</p>;
  return (
    <div className="studio-album-credits">
      {contributors.length > 0 && (
        <section>
          <h3>{t("music.metadata.contributors")}</h3>
          <ul>
            {contributors.map((name) => (
              <li key={name}>
                <button type="button" onClick={() => onArtist(name)}>
                  <span className="studio-album-credit-avatar" aria-hidden="true">
                    {name.slice(0, 1).toLocaleUpperCase()}
                  </span>
                  <strong>{name}</strong>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {performers.length > 0 && (
        <section>
          <h3>{t("studio.music.trackArtists")}</h3>
          <ul>
            {performers.map(([name, entry]) => (
              <li key={name}>
                <button type="button" onClick={() => onArtist(name, entry.track)}>
                  <span className="studio-album-credit-avatar" aria-hidden="true">
                    {name.slice(0, 1).toLocaleUpperCase()}
                  </span>
                  <strong>{name}</strong>
                  <span>{t("music.trackCount", { count: entry.count })}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
