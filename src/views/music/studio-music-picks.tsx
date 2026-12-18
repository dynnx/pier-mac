import { useMemo } from "react";
import { MusicCatalogRow } from "@/components/music/music-catalog-row";
import { useAppleLibrary } from "@/components/music/use-apple-library";
import { useT } from "@/lib/i18n";
import { APPLE_MUSIC } from "@/lib/music/apple-music";
import type { MusicCatalogItem, MusicCatalogRow as MusicCatalogRowData } from "@/lib/music/types";
import { classifyHomeRow } from "./music-home-rows";

const PICKS = 14;
const RECENT = 18;

type Open = (item: MusicCatalogItem, siblings: MusicCatalogItem[]) => void;

/** The newest albums from the Music app, so For You opens on the listener's own music. */
export function StudioAppleRecent({
  active,
  onOpen,
  onViewAll,
}: {
  active: boolean;
  onOpen: Open;
  onViewAll: () => void;
}) {
  const t = useT();
  const { rows } = useAppleLibrary(active);
  const items = useMemo(
    () =>
      rows
        .find((row) => row.id === `${APPLE_MUSIC}:albums`)
        ?.items.filter((item) => item.kind === "album")
        .slice(0, RECENT) ?? [],
    [rows],
  );
  if (items.length === 0) return null;
  return (
    <MusicCatalogRow
      row={{
        id: "studio:apple-recent",
        title: t("studio.music.sortAdded"),
        titleLiteral: true,
        source: "",
        layout: "covers",
        items,
      }}
      onOpen={(item) => onOpen(item, items)}
      onViewAll={onViewAll}
    />
  );
}

/** What the big rotating banner showed, as one plain row of covers. */
export function StudioMusicPicks({
  rows,
  loading,
  onOpen,
}: {
  rows: MusicCatalogRowData[];
  loading: boolean;
  onOpen: Open;
}) {
  const t = useT();
  const { items, lead } = useMemo(() => {
    const catalog = rows.filter((row) => row.source !== "local" && row.source !== APPLE_MUSIC);
    const charts = catalog.filter((row) => classifyHomeRow(row, []) === "charts");
    const all = [...charts, ...catalog.filter((row) => !charts.includes(row))].flatMap(
      (row) => row.items,
    );
    const seen = new Set<string>();
    return {
      lead: charts[0],
      items: [
        ...all.filter((item) => item.kind === "track"),
        ...all.filter((item) => item.kind === "album"),
      ]
        .filter((item) => !seen.has(item.id) && seen.add(item.id))
        .slice(0, PICKS),
    };
  }, [rows]);
  if (items.length === 0 && !loading) return null;
  const title = lead ? (lead.titleLiteral ? lead.title : t(lead.title)) : t("music.home.discover");
  return (
    <MusicCatalogRow
      row={{ id: "studio:picks", title, titleLiteral: true, source: "", layout: "covers", items }}
      status={items.length === 0 ? "loading" : "ready"}
      onOpen={(item) => onOpen(item, items)}
    />
  );
}
