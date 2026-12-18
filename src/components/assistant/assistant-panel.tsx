import { Maximize2, SquarePen, X } from "lucide-react";
import { IconButton, Tooltip } from "@/components/studio";
import { useT } from "@/lib/i18n";
import { AssistantBody } from "./assistant-body";
import { useChats } from "./chat-store";
import { setAssistantMode, startNewChat, useAssistantUi } from "./ui-store";

/**
 * The side panel the rail's sparkle opens. It does not cover the page or block it: the rest of
 * Harbor stays usable while it is open, so the assistant can open titles and pages beside it.
 */
export function AssistantPanel() {
  const t = useT();
  const { activeChatId } = useAssistantUi();
  const chats = useChats();
  const chat = activeChatId ? chats.find((c) => c.id === activeChatId) : undefined;

  return (
    <aside
      aria-label={t("Assistant")}
      data-assistant-root=""
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.defaultPrevented) return;
        // Menus and dialogs render in portals; their Escape closes only themselves.
        if (!e.currentTarget.contains(e.target as Node)) return;
        e.stopPropagation();
        setAssistantMode("closed");
      }}
      className="studio-anim-drawer-end fixed bottom-[var(--studio-dock-h,0px)] end-0 top-0 z-[54] flex w-[min(400px,calc(100vw-var(--studio-rail-w)-24px))] flex-col bg-surface pt-[var(--studio-bar-h)] shadow-[-16px_0_40px_-28px_rgba(0,0,0,0.6)]"
    >
      <header className="flex h-14 shrink-0 items-center gap-2 ps-4 pe-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13.5px] font-semibold leading-5 text-ink">
            {chat?.title ?? t("New chat")}
          </div>
          <div className="truncate text-[12px] leading-4 text-ink-muted">{t("Assistant")}</div>
        </div>
        <Tooltip label={t("New chat")} side="bottom">
          <IconButton
            label={t("New chat")}
            size="sm"
            icon={<SquarePen size={15} strokeWidth={1.75} />}
            onClick={startNewChat}
          />
        </Tooltip>
        <Tooltip label={t("Open full page")} side="bottom">
          <IconButton
            label={t("Open full page")}
            size="sm"
            icon={<Maximize2 size={15} strokeWidth={1.75} />}
            onClick={() => setAssistantMode("page")}
          />
        </Tooltip>
        <Tooltip label={t("common.close")} side="bottom">
          <IconButton
            label={t("common.close")}
            size="sm"
            icon={<X size={16} strokeWidth={1.75} />}
            onClick={() => setAssistantMode("closed")}
          />
        </Tooltip>
      </header>
      <AssistantBody variant="panel" />
    </aside>
  );
}
