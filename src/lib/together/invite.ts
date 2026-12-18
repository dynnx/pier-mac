import { isListenRoomCode } from "@/lib/listen-together/room";
import { ROOM_CODE_LENGTH } from "./protocol";
import { HARBOR_RELAY_BASE } from "@/lib/config/endpoints";
import { migratePublicRelayUrl } from "./relay-version";
import { isSimpleCode, showCode } from "./simple/code";

const RELAY_PARAM = "harbor-relay";
const SESSION_PARAM = "harbor-session";
const ROOM_PARAM = "harbor-room";
/** The whole invite to a simple room: harbor://together?code=ABCD-EFGH */
const CODE_PARAM = "code";
/**
 * The page a friend without Harbor can join on, once there is one online. The code goes behind the
 * "#", so the place that hosts the page never gets to see it.
 */
export const GUEST_PAGE: string = "https://dynnx.github.io/harbor-together/";

export type ParsedInvite = {
  /** Empty for a simple room, which needs no relay. */
  relayUrl: string;
  roomCode: string;
  sessionId?: string;
};

export const WEB_JOIN_BASE = HARBOR_RELAY_BASE;

// Native launch URLs can arrive before the Together provider has mounted.
function inviteChannel() {
  let pending: ParsedInvite | null = null;
  const listeners = new Set<(invite: ParsedInvite) => void>();
  return {
    emit(invite: ParsedInvite) {
      if (!listeners.size) pending = invite;
      else listeners.forEach((listener) => listener(invite));
    },
    subscribe(listener: (invite: ParsedInvite) => void): () => void {
      listeners.add(listener);
      const invite = pending;
      pending = null;
      if (invite) listener(invite);
      return () => listeners.delete(listener);
    },
  };
}

const watchInvites = inviteChannel();
const listenInvites = inviteChannel();
export const onTogetherInvite = watchInvites.subscribe;
export const onListenInvite = listenInvites.subscribe;

export function emitTogetherInvite(invite: ParsedInvite): void {
  const channel = isListenRoomCode(invite.roomCode) ? listenInvites : watchInvites;
  channel.emit(invite);
}

function simpleInvite(code: string | null): ParsedInvite | null {
  const roomCode = (code ?? "").replace(/[\s-]/g, "").toUpperCase();
  return isSimpleCode(roomCode) ? { relayUrl: "", roomCode } : null;
}

/** Invites to simple rooms: the harbor: link, or the page for friends without Harbor. */
export function parseSimpleInvite(input: string): ParsedInvite | null {
  const text = input.trim();
  if (GUEST_PAGE && text.startsWith(`${GUEST_PAGE}#`))
    return simpleInvite(text.slice(GUEST_PAGE.length + 1));
  const link = /^harbor:\/\/together\/?\?code=([A-Za-z0-9-]{8,12})$/i.exec(text);
  return link ? simpleInvite(link[1]) : null;
}

export function parseInviteParams(params: URLSearchParams): ParsedInvite | null {
  if (params.getAll(RELAY_PARAM).length !== 1 || params.getAll(ROOM_PARAM).length !== 1)
    return null;
  const relay = migratePublicRelayUrl(params.get(RELAY_PARAM)?.trim() ?? "");
  const roomRaw = params.get(ROOM_PARAM)?.trim();
  if (!relay || !roomRaw) return null;
  const room = roomRaw.toUpperCase();
  if ((room.length !== ROOM_CODE_LENGTH && !isListenRoomCode(room)) || /[^A-Z0-9]/.test(room))
    return null;
  try {
    const url = new URL(relay);
    if (
      !["ws:", "wss:"].includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password ||
      url.hash
    )
      return null;
  } catch {
    return null;
  }
  const sessions = params.getAll(SESSION_PARAM);
  if (sessions.length) {
    const [sessionId] = sessions;
    if (
      sessions.length !== 1 ||
      !isListenRoomCode(room) ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(sessionId)
    )
      return null;
    return { relayUrl: relay, roomCode: room, sessionId };
  }
  return { relayUrl: relay, roomCode: room };
}

export function parseTogetherDeepLink(input: string): ParsedInvite | null {
  const simple = parseSimpleInvite(input);
  if (simple) return simple;
  try {
    const url = new URL(input);
    if (
      url.protocol !== "harbor:" ||
      url.hostname !== "together" ||
      (url.pathname && url.pathname !== "/")
    )
      return null;
    if (url.username || url.password || url.port || url.hash) return null;
    return parseInviteParams(url.searchParams);
  } catch {
    return null;
  }
}

export function buildInviteUrl(
  relayUrl: string,
  roomCode: string,
  origin?: string,
  sessionId?: string,
): string {
  if (isSimpleCode(roomCode))
    return GUEST_PAGE
      ? `${GUEST_PAGE}#${showCode(roomCode)}`
      : `harbor://together?${CODE_PARAM}=${showCode(roomCode)}`;
  const local =
    typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window)
      ? window.location.origin
      : WEB_JOIN_BASE;
  const base = origin ?? local;
  const params = new URLSearchParams();
  params.set(RELAY_PARAM, relayUrl);
  params.set(ROOM_PARAM, roomCode.toUpperCase());
  if (sessionId) params.set(SESSION_PARAM, sessionId);
  return `${base}/?${params.toString()}`;
}

export function parseInviteFromLocation(): ParsedInvite | null {
  if (typeof window === "undefined") return null;
  return parseInviteParams(new URLSearchParams(window.location.search));
}

export function clearInviteParams(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.delete(RELAY_PARAM);
  url.searchParams.delete(ROOM_PARAM);
  url.searchParams.delete(SESSION_PARAM);
  window.history.replaceState(null, "", url.toString());
}
