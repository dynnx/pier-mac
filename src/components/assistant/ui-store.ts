import { useSyncExternalStore } from "react";

export type AssistantMode = "closed" | "panel" | "page";

type UiState = {
  mode: AssistantMode;
  activeChatId: string | null;
  listCollapsed: boolean;
  draft: string;
  /** Chats with a reply in flight. */
  running: ReadonlySet<string>;
  /** Bumped to ask the composer to take focus (suggestion chips, new chat). */
  focusTick: number;
};

let state: UiState = {
  mode: "closed",
  activeChatId: null,
  listCollapsed: false,
  draft: "",
  running: new Set(),
  focusTick: 0,
};

const listeners = new Set<() => void>();
const controllers = new Map<string, AbortController>();

function set(patch: Partial<UiState>): void {
  state = { ...state, ...patch };
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const get = () => state;

export function useAssistantUi(): UiState {
  return useSyncExternalStore(subscribe, get, get);
}

export function assistantUi(): UiState {
  return state;
}

export function setAssistantMode(mode: AssistantMode): void {
  if (state.mode !== mode) set({ mode });
}

export function toggleAssistant(): void {
  set({ mode: state.mode === "closed" ? "panel" : "closed" });
}

export function setActiveChat(id: string | null): void {
  set({ activeChatId: id });
}

export function startNewChat(): void {
  set({ activeChatId: null, draft: "", focusTick: state.focusTick + 1 });
}

export function setDraft(draft: string): void {
  set({ draft });
}

export function requestComposerFocus(): void {
  set({ focusTick: state.focusTick + 1 });
}

export function setListCollapsed(listCollapsed: boolean): void {
  set({ listCollapsed });
}

/** Registers a running reply. Returns its signal; a newer run in the same chat aborts this one. */
export function beginRun(chatId: string): AbortController {
  controllers.get(chatId)?.abort();
  const controller = new AbortController();
  controllers.set(chatId, controller);
  set({ running: new Set([...state.running, chatId]) });
  return controller;
}

export function endRun(chatId: string, controller: AbortController): void {
  if (controllers.get(chatId) !== controller) return;
  controllers.delete(chatId);
  const next = new Set(state.running);
  next.delete(chatId);
  set({ running: next });
}

export function stopRun(chatId: string): void {
  controllers.get(chatId)?.abort();
}

const MODEL_KEY = "harbor.assistant.model.v1";

export function readAssistantModel(): string {
  try {
    return localStorage.getItem(MODEL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeAssistantModel(id: string): void {
  try {
    localStorage.setItem(MODEL_KEY, id);
  } catch {
    void 0;
  }
  for (const fn of listeners) fn();
}

export function useAssistantModelOverride(): string {
  return useSyncExternalStore(subscribe, readAssistantModel, readAssistantModel);
}
