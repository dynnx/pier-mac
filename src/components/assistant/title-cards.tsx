import { PosterCard, staggerStyle } from "@/components/studio";
import { useT } from "@/lib/i18n";
import type { TitleRef } from "./chat-store";

/** Poster cards under an answer, for the titles the assistant pointed to. */
export function TitleCards({
  titles,
  onOpen,
  compact,
}: {
  titles: TitleRef[];
  onOpen: (t: TitleRef) => void;
  compact: boolean;
}) {
  const t = useT();
  if (titles.length === 0) return null;
  return (
    <div
      data-tv-nav-zone=""
      className="studio-stagger -mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]"
    >
      {titles.slice(0, 12).map((title, i) => {
        const kind = title.type === "series" ? t("Series") : t("Movie");
        return (
          <div
            key={title.id}
            className={`studio-anim-fade-up shrink-0 ${compact ? "w-[112px]" : "w-[124px]"}`}
            style={staggerStyle(i)}
          >
            <PosterCard
              title={title.name}
              subtitle={title.year ? `${title.year}, ${kind}` : kind}
              image={title.poster}
              onOpen={() => onOpen(title)}
            />
          </div>
        );
      })}
    </div>
  );
}
