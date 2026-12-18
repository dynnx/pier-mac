import { useCallback, useEffect, useRef } from "react";
import { useSidebarNavigation } from "@/chrome/context-page-navigation";
import { NAV_ITEMS, type NavItem } from "@/chrome/nav-items";
import { visibleNavigation, type NavigationPolicy } from "@/chrome/navigation-policy";
import { useAuth } from "@/lib/auth";
import type { Meta } from "@/lib/cinemeta";
import { useContinueWatching } from "@/lib/continue-watching";
import { t } from "@/lib/i18n";
import { useView, type View } from "@/lib/view";
import {
  appendMessage,
  createChat,
  newId,
  readChat,
  truncateAfter,
  updateMessage,
  type AssistantAction,
  type AssistantChange,
  type AssistantStep,
  type ChatMessage,
  type LinkTarget,
  type TitleRef,
} from "./chat-store";
import { AssistantError, chatCompletion, type ToolCall, type WireMessage } from "./model-client";
import {
  ASSISTANT_PAGES,
  librarySnapshot,
  runTool,
  toolLabel,
  toolSpecsFor,
  type ToolContext,
} from "./tools";
import { beginRun, endRun, setActiveChat, setAssistantMode, assistantUi } from "./ui-store";
import { useAssistantModel } from "./use-assistant-model";

const MAX_ROUNDS = 6;
const HISTORY_MESSAGES = 16;

const PAGE_VIEW: Partial<Record<LinkTarget, View>> = {
  home: "home",
  library: "library",
  collections: "collections-hub",
  downloads: "downloads",
  discover: "discover",
  music: "music",
  games: "games",
  live: "live",
  sports: "sports",
  anime: "anime",
  manga: "manga",
  ebook: "ebook",
  subling: "subling",
  calendar: "calendar",
};

/**
 * Whether this profile may open a page, by the same rules the menu uses: pages the menu hides
 * (kids profiles, parental hidden tabs, features not installed) are off, and PIN-gated pages stay
 * locked until the PIN is entered from the menu.
 */
function pageAccess(
  page: LinkTarget,
  items: NavItem[],
  policy: NavigationPolicy,
): "ok" | "hidden" | "locked" {
  const view: View | undefined = page === "settings-ai" ? "settings" : PAGE_VIEW[page];
  if (!view) return "hidden";
  if (!NAV_ITEMS.some((item) => item.view === view)) return policy.kid ? "hidden" : "ok";
  const entry = visibleNavigation(items, policy).find((item) => item.view === view);
  if (!entry) return "hidden";
  return entry.pinGated && policy.locked ? "locked" : "ok";
}

function systemPrompt(extra?: string): string {
  const now = new Date();
  return [
    "You are the assistant inside Harbor, a media app for movies, series, anime, live TV, music, games, manga and books.",
    "Help the user find things to watch and keep their library organised. Answer briefly and plainly, in the language the user writes in.",
    "Use the tools to read the user's own data instead of guessing. Never invent titles that are in their library.",
    "Personal changes (collections, watchlist) apply right away. Downloads never start on their own: prepare_download shows the user a card to confirm, so say it is waiting for their confirmation.",
    "When you recommend or mention specific titles, call show_titles so the user sees posters. Wrap title names in your text in **double asterisks**.",
    "Only open pages or titles when the user asks you to go somewhere.",
    `Today is ${now.toDateString()}.`,
    extra ?? "",
  ]
    .filter(Boolean)
    .join("\n");
}

function historyFor(chatId: string, upToId: string): WireMessage[] {
  const chat = readChat(chatId);
  if (!chat) return [];
  const out: WireMessage[] = [];
  for (const m of chat.messages) {
    if (m.id === upToId) break;
    const text = m.text.trim();
    if (!text) continue;
    out.push({ role: m.role, content: text.slice(0, 4000) });
  }
  return out.slice(-HISTORY_MESSAGES);
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw || "{}") as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function errorText(kind: string | undefined, serviceName: string): string {
  switch (kind) {
    case "auth":
      return t("{service} did not accept your key. Check it in Settings, AI.", {
        service: serviceName,
      });
    case "credits":
      return t("Your {service} account is out of credits. Pick a free model or add credits.", {
        service: serviceName,
      });
    case "model":
      return t("That model is not available right now. Pick another one.");
    case "too-big":
      return t("This chat got too long for the model. Start a new chat.");
    case "rate":
      return t("{service} is busy or your limit was reached. Wait a moment and try again.", {
        service: serviceName,
      });
    case "empty":
      return t("The model sent back an empty answer. Try again.");
    case "network":
      return t("Could not reach {service}. Check your connection.", { service: serviceName });
    default:
      return t("Something went wrong. Try again.");
  }
}

/**
 * Sends messages and runs the tool loop. Everything goes to the provider set in Settings; the
 * tools only read and change Harbor data on this device.
 */
export function useAssistantRunner() {
  const model = useAssistantModel();
  const { authKey } = useAuth();
  const continueWatching = useContinueWatching(undefined, 30);
  const { setView, openSettings, openMeta } = useView();
  const { items: navItems, policy: navPolicy } = useSidebarNavigation();

  const live = useRef({
    model,
    authKey,
    continueWatching,
    setView,
    openSettings,
    openMeta,
    navItems,
    navPolicy,
  });
  useEffect(() => {
    live.current = {
      model,
      authKey,
      continueWatching,
      setView,
      openSettings,
      openMeta,
      navItems,
      navPolicy,
    };
  });

  /** Leaves the full page for the side panel, so the user sees where they went. */
  const openPage = useCallback((page: LinkTarget): string | null => {
    const {
      setView: go,
      openSettings: settings,
      navItems: items,
      navPolicy: policy,
    } = live.current;
    const access = pageAccess(page, items, policy);
    if (access === "hidden") return "That page is not available on this profile.";
    if (access === "locked")
      return "That page is locked with the parental PIN. The user can open it from the menu.";
    if (page === "settings-ai") settings("library", "ai");
    else {
      const v = PAGE_VIEW[page];
      if (v) go(v);
    }
    if (assistantUi().mode === "page") setAssistantMode("panel");
    return null;
  }, []);

  const openTitle = useCallback((meta: Meta) => {
    live.current.openMeta(meta);
    if (assistantUi().mode === "page") setAssistantMode("panel");
  }, []);

  const run = useCallback(
    async (chatId: string, replyId: string) => {
      const { model: m } = live.current;
      const controller = beginRun(chatId);
      const signal = controller.signal;
      const patch = (fn: (msg: ChatMessage) => ChatMessage) => updateMessage(chatId, replyId, fn);

      const ctx: ToolContext = {
        authKey: live.current.authKey ?? null,
        continueWatching: live.current.continueWatching,
        signal,
        openMeta: openTitle,
        openPage,
        addTitles: (titles: TitleRef[]) =>
          patch((msg) => {
            const have = new Set((msg.titles ?? []).map((x) => x.id));
            return {
              ...msg,
              titles: [...(msg.titles ?? []), ...titles.filter((x) => !have.has(x.id))],
            };
          }),
        addLink: (link: LinkTarget) =>
          patch((msg) =>
            msg.links?.includes(link) ? msg : { ...msg, links: [...(msg.links ?? []), link] },
          ),
        setAction: (action: AssistantAction) => patch((msg) => ({ ...msg, action })),
        addChange: (change: AssistantChange) =>
          patch((msg) => ({ ...msg, changes: [...(msg.changes ?? []), change] })),
      };

      const addStep = (label: string): string => {
        const id = newId();
        const step: AssistantStep = { id, label, status: "running" };
        patch((msg) => ({ ...msg, steps: [...(msg.steps ?? []), step] }));
        return id;
      };
      const finishStep = (id: string, label: string, ok: boolean) =>
        patch((msg) => ({
          ...msg,
          steps: msg.steps?.map((s) =>
            s.id === id ? { ...s, label, status: ok ? "done" : "error" } : s,
          ),
        }));

      const history = historyFor(chatId, replyId);
      let useTools = true;
      let wire: WireMessage[] = [{ role: "system", content: systemPrompt() }, ...history];

      try {
        for (let round = 0; round < MAX_ROUNDS; round++) {
          let reply: { content: string; toolCalls: ToolCall[] };
          try {
            reply = await chatCompletion({
              service: m.service,
              apiKey: m.apiKey,
              model: m.model,
              messages: wire,
              tools: useTools
                ? toolSpecsFor(
                    ASSISTANT_PAGES.filter(
                      (page) =>
                        pageAccess(page, live.current.navItems, live.current.navPolicy) === "ok",
                    ),
                  )
                : undefined,
              signal,
            });
          } catch (error) {
            if (useTools && error instanceof AssistantError && error.kind === "no-tools") {
              // This model cannot use tools: answer from a short summary of the library instead.
              useTools = false;
              const snapshot = await librarySnapshot(ctx);
              wire = [
                {
                  role: "system",
                  content: systemPrompt(
                    `You cannot use tools with this model. The user's data right now:\n${snapshot}`,
                  ),
                },
                ...history,
              ];
              round -= 1;
              continue;
            }
            throw error;
          }
          if (signal.aborted) throw new DOMException("aborted", "AbortError");
          if (reply.toolCalls.length === 0 || !useTools || round === MAX_ROUNDS - 1) {
            const text = reply.content.trim() || t("Done.");
            patch((msg) => ({ ...msg, text, status: "done" }));
            return;
          }
          wire = [
            ...wire,
            { role: "assistant", content: reply.content || null, tool_calls: reply.toolCalls },
          ];
          for (const call of reply.toolCalls) {
            const args = parseArgs(call.function.arguments);
            const stepId = addStep(toolLabel(call.function.name, args, "running"));
            let result: unknown;
            let ok = true;
            try {
              result = await runTool(call.function.name, args, ctx);
              if (result && typeof result === "object" && "error" in result) ok = false;
            } catch (error) {
              if (signal.aborted) throw error;
              ok = false;
              result = { error: String(error).slice(0, 200) };
            }
            finishStep(stepId, toolLabel(call.function.name, args, "done"), ok);
            wire.push({
              role: "tool",
              tool_call_id: call.id,
              content: JSON.stringify(result ?? null).slice(0, 12000),
            });
          }
        }
      } catch (error) {
        if (signal.aborted) {
          patch((msg) => ({
            ...msg,
            status: "stopped",
            steps: msg.steps?.map((s) => (s.status === "running" ? { ...s, status: "error" } : s)),
          }));
          return;
        }
        const kind = error instanceof AssistantError ? error.kind : "status";
        patch((msg) => ({
          ...msg,
          status: "error",
          error: kind,
          steps: msg.steps?.map((s) => (s.status === "running" ? { ...s, status: "error" } : s)),
        }));
      } finally {
        endRun(chatId, controller);
      }
    },
    [openPage, openTitle],
  );

  const send = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || !live.current.model.ready) return;
      const userMsg: ChatMessage = { id: newId(), role: "user", text: clean, at: Date.now() };
      let chatId = assistantUi().activeChatId;
      if (chatId && readChat(chatId)) {
        if (assistantUi().running.has(chatId)) return;
        appendMessage(chatId, userMsg);
      } else {
        chatId = createChat(userMsg).id;
        setActiveChat(chatId);
      }
      const reply: ChatMessage = {
        id: newId(),
        role: "assistant",
        text: "",
        at: Date.now(),
        status: "working",
        steps: [],
      };
      appendMessage(chatId, reply);
      void run(chatId, reply.id);
    },
    [run],
  );

  /** Runs the answer to `userMessageId` again, dropping everything after it. */
  const retry = useCallback(
    (chatId: string, userMessageId: string) => {
      if (assistantUi().running.has(chatId) || !live.current.model.ready) return;
      truncateAfter(chatId, userMessageId);
      const reply: ChatMessage = {
        id: newId(),
        role: "assistant",
        text: "",
        at: Date.now(),
        status: "working",
        steps: [],
      };
      appendMessage(chatId, reply);
      void run(chatId, reply.id);
    },
    [run],
  );

  /** Replaces a user message with new text and answers again. */
  const edit = useCallback(
    (chatId: string, userMessageId: string, text: string) => {
      const clean = text.trim();
      if (!clean || assistantUi().running.has(chatId)) return;
      updateMessage(chatId, userMessageId, (msg) => ({ ...msg, text: clean, at: Date.now() }));
      retry(chatId, userMessageId);
    },
    [retry],
  );

  return { send, retry, edit, model, openPage, openTitle };
}
