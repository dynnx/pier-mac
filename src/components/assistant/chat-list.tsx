import { useMemo, useRef, useState } from "react";
import { MoreHorizontal, Pencil, SquarePen, Trash2 } from "lucide-react";
import { MenuItem, Popover, SearchField } from "@/components/studio";
import { useT } from "@/lib/i18n";
import {
  chatGroup,
  deleteChat,
  renameChat,
  useChats,
  type Chat,
  type ChatGroup,
} from "./chat-store";
import { setActiveChat, startNewChat, stopRun, useAssistantUi } from "./ui-store";

const GROUP_ORDER: ChatGroup[] = ["today", "yesterday", "week", "older"];

function ChatRow({ chat, active, running }: { chat: Chat; active: boolean; running: boolean }) {
  const t = useT();
  const moreRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(chat.title);

  if (renaming) {
    return (
      <input
        data-tv-text-field=""
        autoFocus
        value={name}
        aria-label={t("Rename chat")}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => {
          renameChat(chat.id, name);
          setRenaming(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            renameChat(chat.id, name);
            setRenaming(false);
          }
          if (e.key === "Escape") {
            e.stopPropagation();
            setRenaming(false);
          }
        }}
        className="h-8 w-full rounded-[var(--studio-radius-sm)] border border-edge bg-elevated px-2.5 text-[13px] text-ink outline-none"
      />
    );
  }

  return (
    <div
      className={`group/row relative flex h-8 items-center rounded-[var(--studio-radius-sm)] transition-colors duration-150 ${
        active
          ? "bg-[var(--studio-active)] text-ink"
          : "text-ink-muted hover:bg-[var(--studio-hover)] hover:text-ink"
      }`}
    >
      <button
        type="button"
        data-tv-nav-cell=""
        aria-current={active || undefined}
        onClick={() => setActiveChat(chat.id)}
        className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-[var(--studio-radius-sm)] ps-2.5 pe-8 text-start text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
      >
        {running && (
          <span
            aria-hidden
            className="studio-anim-badge h-1.5 w-1.5 shrink-0 rounded-full bg-ink"
          />
        )}
        <span className="truncate">{chat.title}</span>
      </button>
      <button
        ref={moreRef}
        type="button"
        aria-label={t("More options")}
        aria-haspopup="menu"
        aria-expanded={menu}
        onClick={() => setMenu((v) => !v)}
        className={`absolute end-1 grid h-6 w-6 place-items-center rounded-[var(--studio-radius-xs)] text-ink-muted transition-opacity hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 ${
          menu ? "opacity-100" : "opacity-0 group-hover/row:opacity-100"
        }`}
      >
        <MoreHorizontal size={14} strokeWidth={2} />
      </button>
      <Popover anchorRef={moreRef} open={menu} onClose={() => setMenu(false)} width={180}>
        <MenuItem
          icon={<Pencil size={14} strokeWidth={1.75} />}
          label={t("Rename")}
          onSelect={() => {
            setMenu(false);
            setName(chat.title);
            setRenaming(true);
          }}
        />
        <MenuItem
          icon={<Trash2 size={14} strokeWidth={1.75} />}
          label={t("common.delete")}
          danger
          onSelect={() => {
            setMenu(false);
            stopRun(chat.id);
            deleteChat(chat.id);
            if (active) startNewChat();
          }}
        />
      </Popover>
    </div>
  );
}

/** The chat history column of the full Assistant page. */
export function ChatList() {
  const t = useT();
  const chats = useChats();
  const { activeChatId, running } = useAssistantUi();
  const [query, setQuery] = useState("");

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? chats.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.messages.some((m) => m.text.toLowerCase().includes(q)),
        )
      : chats;
    const now = Date.now();
    const by = new Map<ChatGroup, Chat[]>();
    for (const c of list) {
      const g = chatGroup(c.updatedAt, now);
      by.set(g, [...(by.get(g) ?? []), c]);
    }
    return GROUP_ORDER.filter((g) => by.has(g)).map((g) => ({ group: g, chats: by.get(g) ?? [] }));
  }, [chats, query]);

  const groupLabel: Record<ChatGroup, string> = {
    today: t("Today"),
    yesterday: t("Yesterday"),
    week: t("Previous 7 days"),
    older: t("Older"),
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 px-3 pb-3" data-tv-nav-zone="">
      <button
        type="button"
        data-tv-nav-cell=""
        onClick={startNewChat}
        className="flex h-9 items-center gap-2.5 rounded-[var(--studio-radius-sm)] px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-[var(--studio-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
      >
        <SquarePen size={15} strokeWidth={1.75} />
        {t("New chat")}
      </button>
      <SearchField
        size="sm"
        value={query}
        onChange={setQuery}
        placeholder={t("Search chats")}
        label={t("Search chats")}
      />
      <div className="-mx-1 mt-1 min-h-0 flex-1 overflow-y-auto px-1">
        {groups.length === 0 ? (
          <p className="px-2.5 py-3 text-[12.5px] text-ink-subtle">
            {query ? t("No chats found") : t("Your chats will show up here.")}
          </p>
        ) : (
          groups.map(({ group, chats: list }) => (
            <div key={group} className="mb-3">
              <div className="px-2.5 pb-1 pt-2 text-[11.5px] font-medium text-ink-subtle">
                {groupLabel[group]}
              </div>
              <div className="flex flex-col gap-0.5">
                {list.map((c) => (
                  <ChatRow
                    key={c.id}
                    chat={c}
                    active={c.id === activeChatId}
                    running={running.has(c.id)}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
