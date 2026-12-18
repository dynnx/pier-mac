import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { MusicArtistCard } from "./music-artist-card";
import { MusicCoverCard } from "./music-cover-card";
import { useMusicItemMenu } from "./music-item-menu";
import { useMusicCatalogPlayback } from "./use-music-catalog-playback";
import { ScrollRootContext } from "@/components/row";
import type { MusicCatalogItem } from "@/lib/music/types";

const STEP = 60;

/** A wall of square covers (or round artists) that grows as it is scrolled. */
export function StudioMusicGrid({
  items,
  onOpen,
  empty,
  subtitleFor,
}: {
  items: MusicCatalogItem[];
  onOpen: (item: MusicCatalogItem, siblings: MusicCatalogItem[]) => void;
  empty?: ReactNode;
  subtitleFor?: (item: MusicCatalogItem) => string | undefined;
}) {
  const playback = useMusicCatalogPlayback();
  const play = (item: MusicCatalogItem) => void playback.play(item, items);
  const menu = useMusicItemMenu({ onPlay: play, onOpen: (item) => onOpen(item, items) });
  const [shown, setShown] = useState(STEP);
  const end = useRef<HTMLDivElement>(null);
  const root = useContext(ScrollRootContext);
  const more = shown < items.length;

  useEffect(() => {
    const element = end.current;
    if (!element || !more) return;
    const scroller = root && "current" in root ? root.current : root;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setShown((value) => value + STEP);
      },
      { root: scroller ?? null, rootMargin: "900px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [more, root, shown]);

  if (items.length === 0) return <>{empty}</>;
  return (
    <>
      {playback.error && (
        <p role="alert" className="studio-music-note">
          {playback.error}
        </p>
      )}
      <div className="studio-music-grid">
        {items
          .slice(0, shown)
          .map((item, index) =>
            item.kind === "artist" ? (
              <MusicArtistCard
                key={`${item.connectorId}:${item.id}`}
                artist={item}
                subtitle={subtitleFor?.(item)}
                onOpen={() => onOpen(item, items)}
                onMenu={(event) => menu.open(item, index, event)}
              />
            ) : (
              <MusicCoverCard
                key={`${item.connectorId}:${item.id}`}
                item={item}
                subtitle={subtitleFor?.(item)}
                badge={null}
                playing={playback.pending?.id === item.id}
                onPlay={() => play(item)}
                onOpen={() => onOpen(item, items)}
                onMenu={(event) => menu.open(item, index, event)}
              />
            ),
          )}
      </div>
      {more && <div ref={end} aria-hidden="true" className="h-px" />}
      {menu.menu}
    </>
  );
}

export function StudioMusicGridSkeleton({ round = false }: { round?: boolean }) {
  return (
    <div className="studio-music-grid" aria-hidden="true">
      {Array.from({ length: 12 }, (_, index) => (
        <div key={index} className="studio-music-ghost" data-round={round || undefined}>
          <span />
          <i />
          <i />
        </div>
      ))}
    </div>
  );
}
