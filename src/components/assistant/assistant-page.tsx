import { useRef, useState } from "react";
import { Minimize2, PanelLeft, Settings2, SlidersHorizontal, Trash2, X } from "lucide-react";
import {
  Button,
  Dialog,
  IconButton,
  MenuItem,
  MenuSeparator,
  Popover,
  Tooltip,
} from "@/components/studio";
import { useT } from "@/lib/i18n";
import { useRunner } from "./assistant-context";
import { AssistantBody } from "./assistant-body";
import { ChatList } from "./chat-list";
import { deleteAllChats, useChats } from "./chat-store";
import {
  setAssistantMode,
  setListCollapsed,
  startNewChat,
  stopRun,
  useAssistantUi,
} from "./ui-store";

/** The full Assistant page: chat history on the left, the chat in the middle. */
export function AssistantPage() {
  const t = useT();
  const runner = useRunner();
  const { listCollapsed, running } = useAssistantUi();
  const chats = useChats();
  const menuRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const { model } = runner;

  return (
    <section
      aria-label={t("Assistant")}
      data-assistant-root=""
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.defaultPrevented) return;
        // Menus and dialogs render in portals; their Escape closes only themselves.
        if (!e.currentTarget.contains(e.target as Node)) return;
        e.stopPropagation();
        setAssistantMode("closed");
      }}
      className="studio-anim-fade-in fixed bottom-[var(--studio-dock-h,0px)] end-0 start-0 top-0 z-[54] flex bg-canvas ps-[var(--studio-rail-w)] pt-[var(--studio-bar-h)]"
    >
      {!listCollapsed && (
        <div className="studio-anim-drawer flex w-[248px] shrink-0 flex-col pt-3">
          <ChatList />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header data-tauri-drag-region className="flex h-14 shrink-0 items-center gap-2 px-4">
          <Tooltip label={listCollapsed ? t("Show chats") : t("Hide chats")} side="bottom">
            <IconButton
              label={listCollapsed ? t("Show chats") : t("Hide chats")}
              size="sm"
              icon={<PanelLeft size={16} strokeWidth={1.75} />}
              onClick={() => setListCollapsed(!listCollapsed)}
            />
          </Tooltip>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-semibold leading-5 text-ink">
              {t("Assistant")}
            </div>
            {model.ready && (
              <div className="truncate text-[12px] leading-4 text-ink-muted">
                {t("{model} via {service}", {
                  model: model.modelLabel,
                  service: model.serviceName,
                })}
              </div>
            )}
          </div>
          <Tooltip label={t("Assistant options")} side="bottom">
            <IconButton
              ref={menuRef}
              label={t("Assistant options")}
              size="sm"
              aria-haspopup="menu"
              aria-expanded={menu}
              icon={<SlidersHorizontal size={15} strokeWidth={1.75} />}
              onClick={() => setMenu((v) => !v)}
            />
          </Tooltip>
          <Popover anchorRef={menuRef} open={menu} onClose={() => setMenu(false)} width={230}>
            <MenuItem
              icon={<Settings2 size={15} strokeWidth={1.75} />}
              label={t("AI settings")}
              onSelect={() => {
                setMenu(false);
                runner.openPage("settings-ai");
              }}
            />
            <MenuItem
              icon={<Minimize2 size={15} strokeWidth={1.75} />}
              label={t("Open as side panel")}
              onSelect={() => {
                setMenu(false);
                setAssistantMode("panel");
              }}
            />
            <MenuSeparator />
            <MenuItem
              icon={<Trash2 size={15} strokeWidth={1.75} />}
              label={t("Delete all chats")}
              danger
              disabled={chats.length === 0}
              onSelect={() => {
                setMenu(false);
                setConfirmClear(true);
              }}
            />
          </Popover>
          <Tooltip label={t("common.close")} side="bottom">
            <IconButton
              label={t("common.close")}
              size="sm"
              icon={<X size={16} strokeWidth={1.75} />}
              onClick={() => setAssistantMode("closed")}
            />
          </Tooltip>
        </header>
        <AssistantBody variant="page" />
      </div>
      {confirmClear && (
        <Dialog
          onClose={() => setConfirmClear(false)}
          title={t("Delete all chats?")}
          description={t("This removes every assistant chat on this device. It cannot be undone.")}
          width={400}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmClear(false)}>
                {t("common.cancel")}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  for (const id of running) stopRun(id);
                  deleteAllChats();
                  startNewChat();
                  setConfirmClear(false);
                }}
              >
                {t("Delete all")}
              </Button>
            </>
          }
        />
      )}
    </section>
  );
}
