import { useMemo } from "react";
import { staggerStyle } from "@/components/studio";
import { useT } from "@/lib/i18n";
import { useViewActions } from "@/lib/view";
import { useRunner } from "./assistant-context";
import { useChats } from "./chat-store";
import { ChatThread, type ThreadActions } from "./chat-thread";
import { Composer } from "./composer";
import { SetupState } from "./setup-state";
import { requestComposerFocus, setDraft, startNewChat, stopRun, useAssistantUi } from "./ui-store";

function Footnote({ running }: { running: boolean }) {
  const t = useT();
  return (
    <p className="px-2 pt-2 text-center text-[11.5px] leading-[1.45] text-ink-subtle">
      {running
        ? t("Wait for the current reply to finish.")
        : t("Harbor applies personal changes right away. Other changes need your confirmation.")}
    </p>
  );
}

function Suggestions({ compact }: { compact: boolean }) {
  const t = useT();
  const { send } = useRunner();
  const items = [
    {
      label: t("Find something new"),
      run: () => send(t("Find me something new to watch based on what I like.")),
    },
    {
      label: t("Create a collection"),
      run: () => {
        setDraft(t("Create a collection called "));
        requestComposerFocus();
      },
    },
    {
      label: t("Check my downloads"),
      run: () => send(t("Check my downloads")),
    },
    {
      label: t("Help organize my library"),
      run: () => send(t("Help me organize my library into collections.")),
    },
  ];
  return (
    <div
      data-tv-nav-zone=""
      className={`studio-stagger flex flex-wrap gap-2 ${compact ? "justify-start" : "justify-center"}`}
    >
      {items.map((item, i) => (
        <button
          key={item.label}
          type="button"
          data-tv-nav-cell=""
          onClick={item.run}
          style={staggerStyle(i + 2)}
          className="studio-anim-fade-up inline-flex h-8 items-center rounded-full bg-elevated px-3.5 text-[12.5px] text-ink transition-colors duration-150 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Everything below the header, shared by the side panel and the full page: the setup state,
 * the empty hero with suggestions, or the chat with the composer under it.
 */
export function AssistantBody({ variant }: { variant: "panel" | "page" }) {
  const t = useT();
  const runner = useRunner();
  const { openPicker } = useViewActions();
  const { activeChatId, running } = useAssistantUi();
  const chats = useChats();
  const chat = useMemo(
    () => (activeChatId ? (chats.find((c) => c.id === activeChatId) ?? null) : null),
    [chats, activeChatId],
  );
  const compact = variant === "panel";
  const busy = chat ? running.has(chat.id) : false;
  const { model } = runner;

  const actions: ThreadActions = useMemo(
    () => ({
      openTitle: runner.openTitle,
      openLink: runner.openPage,
      chooseSource: (meta, episode) => openPicker(meta, episode, { intent: "download" }),
      retry: (userMessageId) => {
        if (activeChatId) runner.retry(activeChatId, userMessageId);
      },
      edit: (userMessageId, text) => {
        if (activeChatId) runner.edit(activeChatId, userMessageId, text);
      },
    }),
    [runner, openPicker, activeChatId],
  );

  const composer = (
    <Composer
      model={model}
      running={busy}
      onSend={runner.send}
      onStop={() => chat && stopRun(chat.id)}
      onNewChat={startNewChat}
      onOpenAiSettings={() => runner.openPage("settings-ai")}
      autoFocus={!chat}
    />
  );

  if (!model.ready) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto px-6">
        <SetupState compact={compact} onOpenSettings={() => runner.openPage("settings-ai")} />
      </div>
    );
  }

  if (!chat || chat.messages.length === 0) {
    return (
      <div
        className={`flex min-h-0 flex-1 flex-col ${compact ? "px-4 pb-4" : "items-center justify-center px-8 pb-16"}`}
      >
        <div
          className={`flex w-full flex-col ${
            compact ? "min-h-0 flex-1 justify-end gap-5" : "max-w-[740px] gap-6"
          }`}
        >
          <div
            className={`studio-stagger flex flex-col gap-1.5 ${compact ? "mb-auto pt-[18vh]" : "items-center text-center"}`}
          >
            <h1
              className={`studio-anim-fade-up font-semibold tracking-[-0.01em] text-ink ${
                compact ? "text-[18px]" : "text-[length:var(--studio-text-title)]"
              }`}
              style={staggerStyle(0)}
            >
              {t("What would you like help with?")}
            </h1>
            <p
              className="studio-anim-fade-up max-w-[520px] text-[13.5px] leading-[1.55] text-ink-muted"
              style={staggerStyle(1)}
            >
              {t(
                "Find something to watch, sort your library into collections, or check on your downloads.",
              )}
            </p>
          </div>
          {compact ? (
            <>
              <Suggestions compact />
              <div>
                {composer}
                <Footnote running={false} />
              </div>
            </>
          ) : (
            <>
              <div className="studio-anim-fade-up w-full" style={staggerStyle(2)}>
                {composer}
              </div>
              <Suggestions compact={false} />
              <Footnote running={false} />
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        data-assistant-scroll=""
        className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]"
      >
        <div className={`mx-auto w-full ${compact ? "px-4 py-4" : "max-w-[760px] px-8 py-8"}`}>
          <ChatThread
            chat={chat}
            busy={busy}
            compact={compact}
            serviceName={model.serviceName}
            actions={actions}
          />
        </div>
      </div>
      <div
        className={`mx-auto w-full shrink-0 ${compact ? "px-4 pb-3" : "max-w-[760px] px-8 pb-5"}`}
      >
        {composer}
        <Footnote running={busy} />
      </div>
    </div>
  );
}
