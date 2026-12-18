import { useSyncExternalStore } from "react";
import { activeProfileId } from "@/lib/active-profile-id";
import { randomUuid } from "@/lib/uuid";

/**
 * Assistant chats, kept per profile in this device's localStorage only. Nothing here is synced
 * or uploaded; the only network traffic is the model call to the provider the user set up.
 */

export type StepStatus = "running" | "done" | "error";

export type AssistantStep = {
  id: string;
  /** Already translated when it was recorded, so old chats keep their wording. */
  label: string;
  status: StepStatus;
  detail?: string;
};

export type TitleRef = {
  id: string;
  type: "movie" | "series";
  name: string;
  poster?: string;
  year?: string;
};

export type LinkTarget =
  | "collections"
  | "downloads"
  | "library"
  | "settings-ai"
  | "discover"
  | "home"
  | "music"
  | "games"
  | "live"
  | "sports"
  | "anime"
  | "manga"
  | "ebook"
  | "subling"
  | "calendar";

export type DownloadAction = {
  kind: "download";
  id: string;
  title: TitleRef;
  season?: number;
  episode?: number;
  state: "pending" | "working" | "started" | "dismissed" | "failed";
  error?: string;
};

export type AssistantAction = DownloadAction;

/**
 * A personal change the assistant applied right away (collections, watchlist). The chat shows
 * it with an Undo button, so a misread request is one click to revert.
 */
export type AssistantChange = {
  id: string;
  kind: "collection-created" | "collection-added" | "watchlist-added";
  collectionId?: string;
  collectionName?: string;
  /** Only the titles this change really added, so Undo never removes older entries. */
  items: { id: string; name: string }[];
  state: "applied" | "undone";
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: number;
  steps?: AssistantStep[];
  titles?: TitleRef[];
  links?: LinkTarget[];
  action?: AssistantAction;
  changes?: AssistantChange[];
  status?: "working" | "done" | "stopped" | "error";
  error?: string;
};

export type Chat = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
};

const KEY_PREFIX = "harbor.assistant.chats.v1.";
const MAX_CHATS = 60;
const MAX_MESSAGES = 120;

type Snapshot = { profileId: string; chats: Chat[] };

let snapshot: Snapshot | null = null;
const listeners = new Set<() => void>();

function storageKey(profileId: string): string {
  return `${KEY_PREFIX}${profileId}`;
}

function isChat(value: unknown): value is Chat {
  if (!value || typeof value !== "object") return false;
  const c = value as Partial<Chat>;
  return typeof c.id === "string" && typeof c.title === "string" && Array.isArray(c.messages);
}

function load(profileId: string): Chat[] {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(profileId)) || "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    // A reply that was still running when the app closed can never finish now.
    return raw.filter(isChat).map((chat) => ({
      ...chat,
      messages: chat.messages.map((m) =>
        m.status === "working"
          ? {
              ...m,
              status: "stopped" as const,
              steps: m.steps?.map((s) =>
                s.status === "running" ? { ...s, status: "error" as const } : s,
              ),
            }
          : m,
      ),
    }));
  } catch {
    return [];
  }
}

function current(): Snapshot {
  const profileId = activeProfileId();
  if (!snapshot || snapshot.profileId !== profileId) {
    snapshot = { profileId, chats: load(profileId) };
  }
  return snapshot;
}

function commit(chats: Chat[]): void {
  const { profileId } = current();
  const trimmed = [...chats]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_CHATS)
    .map((c) =>
      c.messages.length > MAX_MESSAGES ? { ...c, messages: c.messages.slice(-MAX_MESSAGES) } : c,
    );
  snapshot = { profileId, chats: trimmed };
  try {
    localStorage.setItem(storageKey(profileId), JSON.stringify(trimmed));
  } catch {
    void 0;
  }
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const getChats = () => current().chats;

export function useChats(): Chat[] {
  return useSyncExternalStore(subscribe, getChats, getChats);
}

export function readChat(id: string | null): Chat | null {
  if (!id) return null;
  return current().chats.find((c) => c.id === id) ?? null;
}

export function newId(): string {
  return randomUuid();
}

export function createChat(firstMessage: ChatMessage): Chat {
  const now = Date.now();
  const title = firstMessage.text.replace(/\s+/g, " ").trim().slice(0, 80);
  const chat: Chat = {
    id: newId(),
    title,
    createdAt: now,
    updatedAt: now,
    messages: [firstMessage],
  };
  commit([chat, ...current().chats]);
  return chat;
}

export function appendMessage(chatId: string, message: ChatMessage): void {
  commit(
    current().chats.map((c) =>
      c.id === chatId ? { ...c, updatedAt: Date.now(), messages: [...c.messages, message] } : c,
    ),
  );
}

export function updateMessage(
  chatId: string,
  messageId: string,
  patch: (m: ChatMessage) => ChatMessage,
): void {
  commit(
    current().chats.map((c) =>
      c.id === chatId
        ? { ...c, messages: c.messages.map((m) => (m.id === messageId ? patch(m) : m)) }
        : c,
    ),
  );
}

/** Drops every message after `messageId` (used by retry and edit). */
export function truncateAfter(chatId: string, messageId: string, inclusive = false): void {
  commit(
    current().chats.map((c) => {
      if (c.id !== chatId) return c;
      const i = c.messages.findIndex((m) => m.id === messageId);
      if (i < 0) return c;
      return { ...c, messages: c.messages.slice(0, inclusive ? i : i + 1) };
    }),
  );
}

export function renameChat(chatId: string, title: string): void {
  const clean = title.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!clean) return;
  commit(current().chats.map((c) => (c.id === chatId ? { ...c, title: clean } : c)));
}

export function deleteChat(chatId: string): void {
  commit(current().chats.filter((c) => c.id !== chatId));
}

export function deleteAllChats(): void {
  commit([]);
}

export type ChatGroup = "today" | "yesterday" | "week" | "older";

export function chatGroup(at: number, now = Date.now()): ChatGroup {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const day = 864e5;
  if (at >= start.getTime()) return "today";
  if (at >= start.getTime() - day) return "yesterday";
  if (at >= start.getTime() - 6 * day) return "week";
  return "older";
}
