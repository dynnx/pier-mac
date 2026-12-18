import type { RoomMode, RoomSocket } from "./room-socket";
import { CLOSE_NO_ROOM, CLOSE_OFFLINE, SimpleRoomSocket } from "./room-socket";

export type { RoomMode, RoomSocket };
export { generateSimpleCode, isSimpleCode, showCode, SIMPLE_CODE_LENGTH } from "./code";

export const NO_ROOM = "There is no room with this code. Check it with your friend and try again.";
export const CANNOT_CONNECT = "Could not connect. Check your internet and try again.";
export const NEEDS_LINK = "This code needs the invite link too. Ask your friend to send it.";

export function openSimpleRoom(code: string, mode: RoomMode, clientId: string): RoomSocket {
  return new SimpleRoomSocket(code, mode, clientId);
}

/** Why a room did not open, for closings there is no point in trying again right away. */
export function simpleRoomProblem(closeCode: number): string | null {
  if (closeCode === CLOSE_NO_ROOM) return NO_ROOM;
  return closeCode === CLOSE_OFFLINE ? CANNOT_CONNECT : null;
}
