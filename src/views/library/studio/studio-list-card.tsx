import { Layers, ListVideo, Pencil, Trash2 } from "lucide-react";
import { Poster, posterPlate } from "@/components/poster";
import { sharedLists, type CustomList, type ListStore } from "@/lib/custom-lists";
import { useContextTarget } from "@/lib/context-menu";
import { useT } from "@/lib/i18n";
import { captureMembershipProfile, isMembershipProfileCurrent } from "@/lib/membership-operations";

/**
 * A 2×2 mosaic of the first four posters, or the list's own cover when it has one.
 * Empty slots fall back to the list's colour plate so a short list still reads as a cover.
 */
export function ListMosaic({ list, className = "" }: { list: CustomList; className?: string }) {
  const covers = list.items.slice(0, 4);
  if (list.coverImage)
    return (
      <div className={`overflow-hidden bg-elevated ${className}`}>
        <img src={list.coverImage} alt="" className="h-full w-full object-cover" />
      </div>
    );
  if (covers.length === 0)
    return (
      <div
        className={`grid place-items-center text-white/70 ${className}`}
        style={{ background: posterPlate(list.id) }}
      >
        <Layers size={26} strokeWidth={1.6} aria-hidden />
      </div>
    );
  return (
    <div
      className={`grid grid-cols-2 grid-rows-2 gap-px overflow-hidden bg-canvas ${className}`}
      style={{ background: posterPlate(list.id) }}
    >
      {Array.from({ length: 4 }, (_, i) => {
        const it = covers[i];
        return (
          <div key={it?.id ?? `empty-${i}`} className="relative min-h-0 overflow-hidden">
            {it && (
              <Poster
                src={it.poster}
                seed={it.id}
                ratio="portrait"
                className="!h-full !w-full !rounded-none object-cover"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The Studio look of a list on My Lists: square mosaic, name, grey count. */
export function StudioListCard({
  list,
  store = sharedLists,
  onOpen,
  onManage,
}: {
  list: CustomList;
  store?: ListStore;
  onOpen?: (id: string) => void;
  onManage?: (id: string, action: "rename" | "delete") => void;
}) {
  const t = useT();
  const count = list.items.length;
  // Same right-click actions as the classic list card.
  const contextRef = useContextTarget<HTMLButtonElement>(() => {
    const profile = captureMembershipProfile();
    return {
      kind: "actions",
      id: `list:${store.storageKey}:${list.id}`,
      label: list.name,
      isValid: () =>
        isMembershipProfileCurrent(profile) &&
        store.readLists().some((entry) => entry.id === list.id),
      actions: () => [
        {
          id: `list:open:${list.id}`,
          icon: <ListVideo size={16} />,
          label: t("Open list"),
          disabled: !onOpen,
          run: () => onOpen?.(list.id),
          restoreFocus: false,
          group: "list",
        },
        ...(onManage
          ? [
              {
                id: `list:rename:${list.id}`,
                icon: <Pencil size={16} />,
                label: t("Rename list"),
                run: () => onManage(list.id, "rename"),
                restoreFocus: false,
                group: "list",
              },
              {
                id: `list:delete:${list.id}`,
                icon: <Trash2 size={16} />,
                label: t("Delete list"),
                run: () => onManage(list.id, "delete"),
                restoreFocus: false,
                danger: true,
                group: "remove",
              },
            ]
          : []),
      ],
    };
  });
  return (
    <button
      ref={contextRef}
      type="button"
      onClick={() => onOpen?.(list.id)}
      className="studio-card group block w-full min-w-0 text-start outline-none"
    >
      <ListMosaic
        list={list}
        className="studio-card-media aspect-square w-full rounded-[var(--studio-radius-lg)] group-focus-visible:ring-2 group-focus-visible:ring-ink"
      />
      <span className="mt-2.5 block truncate text-[14px] font-medium leading-5 text-ink">
        {list.name}
      </span>
      <span className="block truncate text-[12.5px] leading-5 text-ink-muted">
        {count === 1 ? t("1 item") : t("{n} items", { n: count })}
      </span>
    </button>
  );
}
