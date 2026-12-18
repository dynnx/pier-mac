import { CircleCheck, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/studio";
import { deleteCollection, removeFromCollection } from "@/lib/collections";
import { useT } from "@/lib/i18n";
import { removeFromWatchlist } from "@/lib/watchlist";
import { updateMessage, type AssistantChange } from "./chat-store";

/** Reverts one applied change. Only the titles the assistant itself added are removed. */
function revert(change: AssistantChange): void {
  if (change.kind === "collection-created" && change.collectionId) {
    deleteCollection(change.collectionId);
  } else if (change.kind === "collection-added" && change.collectionId) {
    for (const item of change.items) removeFromCollection(change.collectionId, item.id);
  } else if (change.kind === "watchlist-added") {
    for (const item of change.items) removeFromWatchlist(item.id);
  }
}

/**
 * The personal changes the assistant applied right away (collections, watchlist), each with an
 * Undo button. Downloads and other changes still go through the confirmation card instead.
 */
export function ChangesCard({
  chatId,
  messageId,
  changes,
}: {
  chatId: string;
  messageId: string;
  changes: AssistantChange[];
}) {
  const t = useT();

  const undo = (change: AssistantChange) => {
    if (change.state !== "applied") return;
    revert(change);
    updateMessage(chatId, messageId, (m) => ({
      ...m,
      changes: m.changes?.map((c) => (c.id === change.id ? { ...c, state: "undone" } : c)),
    }));
  };

  const describe = (change: AssistantChange): string => {
    const titles = change.items.map((i) => i.name).join(", ");
    const name = change.collectionName ?? "";
    if (change.kind === "collection-created") {
      return titles
        ? `${t('Created the collection "{name}"', { name })}: ${titles}`
        : t('Created the collection "{name}"', { name });
    }
    if (change.kind === "collection-added")
      return t('Added to "{name}": {titles}', { name, titles });
    return t("Saved to your watchlist: {titles}", { titles });
  };

  return (
    <div className="studio-anim-fade-up flex flex-col divide-y divide-edge overflow-hidden rounded-[var(--studio-radius-lg)] border border-edge bg-surface">
      {changes.map((change) => {
        const undone = change.state === "undone";
        return (
          <div key={change.id} className="flex min-h-[48px] items-center gap-2.5 px-4 py-2.5">
            {undone ? (
              <RotateCcw size={14} strokeWidth={2} className="shrink-0 text-ink-subtle" />
            ) : (
              <CircleCheck size={14} strokeWidth={2} className="shrink-0 text-ink-muted" />
            )}
            <span
              className={`min-w-0 flex-1 text-[13px] leading-5 ${
                undone ? "text-ink-subtle line-through" : "text-ink"
              }`}
            >
              {describe(change)}
            </span>
            {undone ? (
              <span className="studio-anim-fade-in shrink-0 text-[12.5px] text-ink-subtle">
                {t("Undone")}
              </span>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0"
                icon={<Undo2 size={13} strokeWidth={2} />}
                onClick={() => undo(change)}
              >
                {t("Undo")}
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
