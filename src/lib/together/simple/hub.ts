// @ts-expect-error The relay is plain JavaScript; what is used of it is described by `RelayRoom`.
import { Room as Relay } from "../../../../src-tauri/relay/worker.js";
import { scrub } from "./scrub";

// The Harbor that starts a simple room also runs it. The rules of a room (who is host, what happens
// when someone drops, who may send what) are the relay's own code, so a simple room and a room on a
// relay behave alike. Here that code gets what Cloudflare would give it: sockets, a small store and
// an alarm, all in memory.

type Attachment = { clientId: string; name: string; joinedAt: number } & Record<string, unknown>;
type RelayPeer = Attachment & { avatar: string | null };
type RelayRoom = {
  peers: Map<PeerSocket, RelayPeer>;
  onMessage(socket: PeerSocket, message: unknown): void;
  webSocketClose(socket: PeerSocket, code: number): void;
  alarm(): Promise<void>;
  scheduleAlarm(): void;
  syncState: unknown;
  hostClientId: string | null;
  started: boolean;
  syncStateAt: number | null;
  away: Map<string, { until: number } & Record<string, unknown>>;
};

/**
 * Enough of a room for another Harbor to carry it on: sent along all the time, so that the room
 * survives when the one running it goes away without a word. Times are in room time.
 */
export type RoomBackup = {
  /** syncState, hostClientId, started, syncStateAt */
  y: unknown;
  h: string | null;
  s: boolean;
  a: number | null;
  /** Everyone, oldest first: their connection and what the relay remembers of them. */
  p: [string, Attachment][];
  /** The relay's `away` list: people who dropped and may come back. */
  w: [string, { until: number } & Record<string, unknown>][];
  /** Pictures by connection; only when the room is handed over on purpose. */
  v?: Record<string, string>;
};

const CLOCK_FIELDS = ["srvAt", "observedAt", "at", "activeAt"];
/** A connection that said nothing for this long has dropped. */
export const PEER_SILENCE_MS = 24_000;

class PeerSocket {
  heard = Date.now();
  attachment: Attachment | null = null;
  readonly peer: string;
  private readonly hub: RoomHub;

  constructor(peer: string, hub: RoomHub) {
    this.peer = peer;
    this.hub = hub;
  }
  send(payload: string): void {
    this.hub.out(this.peer, payload);
  }
  close(): void {
    this.hub.forget(this.peer);
  }
  serializeAttachment(value: Attachment): void {
    this.attachment = value;
  }
  deserializeAttachment(): Attachment | null {
    return this.attachment;
  }
}

export class RoomHub {
  private room: RelayRoom;
  private store = new Map<string, unknown>();
  private sockets = new Map<string, PeerSocket>();
  private alarm: ReturnType<typeof setTimeout> | null = null;
  private waiting: (() => void)[] | null = [];
  private closed = false;

  private readonly self: string;
  private readonly deliver: (peer: string, message: Record<string, unknown>) => void;
  private readonly onForget: (peer: string) => void;
  /** How far room time is ahead of this computer's clock. */
  private readonly ahead: number;

  constructor(
    self: string,
    deliver: (peer: string, message: Record<string, unknown>) => void,
    onForget: (peer: string) => void,
    ahead = 0,
    backup: RoomBackup | null = null,
  ) {
    this.self = self;
    this.deliver = deliver;
    this.onForget = onForget;
    this.ahead = ahead;
    if (backup) {
      this.store.set("syncState", backup.y ?? null);
      this.store.set("hostClientId", backup.h);
      this.store.set("started", backup.s);
      if (backup.a != null) this.store.set("syncStateAt", backup.a - ahead);
      if (backup.w?.length)
        this.store.set(
          "away",
          backup.w.map(([id, e]) => [id, { ...e, until: e.until - ahead }]),
        );
      for (const [peer, attachment] of backup.p) {
        const socket = new PeerSocket(peer, this);
        socket.attachment = {
          ...attachment,
          joinedAt: attachment.joinedAt - ahead,
        };
        this.sockets.set(peer, socket);
      }
    }
    let ready: Promise<void> = Promise.resolve();
    this.room = new Relay({
      getWebSockets: () => [...this.sockets.values()],
      acceptWebSocket: () => {},
      blockConcurrencyWhile: (fn: () => Promise<void>) => {
        ready = fn();
      },
      storage: {
        get: async (keys: string[]) =>
          new Map(keys.filter((k) => this.store.has(k)).map((k) => [k, this.store.get(k)])),
        put: (key: string, value: unknown) => void this.store.set(key, value),
        delete: (key: string) => void this.store.delete(key),
        setAlarm: (at: number) => this.setAlarm(at),
        deleteAlarm: () => this.setAlarm(null),
      },
    }) as RelayRoom;
    for (const [socket, peer] of this.room.peers) peer.avatar = backup?.v?.[socket.peer] ?? null;
    void ready.then(() => {
      const queue = this.waiting ?? [];
      this.waiting = null;
      for (const run of queue) run();
      if (backup?.w?.length && !this.closed) this.room.scheduleAlarm();
    });
  }

  get peers(): string[] {
    return [...this.sockets.keys()];
  }

  /** The room starts a moment after it is made; what comes before that waits its turn. */
  private run(work: () => void): void {
    if (this.closed) return;
    if (this.waiting) this.waiting.push(work);
    else work();
  }

  receive(peer: string, message: unknown): void {
    this.run(() => {
      if (!message || typeof message !== "object") return;
      let socket = this.sockets.get(peer);
      if (!socket) {
        // Only a hello opens a connection; anything else is from someone already gone.
        if ((message as { t?: unknown }).t !== "hello") return;
        socket = new PeerSocket(peer, this);
        this.sockets.set(peer, socket);
      }
      socket.heard = Date.now();
      this.room.onMessage(socket, message);
    });
  }

  heard(peer: string): void {
    const socket = this.sockets.get(peer);
    if (socket) socket.heard = Date.now();
  }

  /** The connection broke: the room waits for this person a little before it moves on. */
  dropped(peer: string): void {
    this.run(() => {
      const socket = this.sockets.get(peer);
      if (!socket) return;
      this.sockets.delete(peer);
      this.room.webSocketClose(socket, 1006);
    });
  }

  dropSilent(): void {
    const old = Date.now() - PEER_SILENCE_MS;
    for (const [peer, socket] of this.sockets)
      if (peer !== this.self && socket.heard < old) this.dropped(peer);
  }

  /** After this computer slept, nobody can be blamed for not having been heard. */
  forgiveAll(): void {
    for (const socket of this.sockets.values()) socket.heard = Date.now();
  }

  out(peer: string, payload: string): void {
    const message = JSON.parse(payload) as Record<string, unknown>;
    for (const field of CLOCK_FIELDS)
      if (typeof message[field] === "number") message[field] = message[field] + this.ahead;
    this.deliver(peer, message);
  }

  forget(peer: string): void {
    if (this.sockets.delete(peer)) this.onForget(peer);
  }

  backup(withPictures = false): RoomBackup {
    const live = this.room;
    const people = [...this.sockets.values()]
      .filter((s) => s.attachment)
      .sort((a, b) => a.attachment!.joinedAt - b.attachment!.joinedAt);
    const pictures: Record<string, string> = {};
    if (withPictures)
      for (const s of people) {
        const avatar = this.room.peers.get(s)?.avatar;
        if (avatar) pictures[s.peer] = avatar;
      }
    return {
      y: scrub(live.syncState) ?? null,
      h: live.hostClientId,
      s: live.started,
      a: live.syncStateAt == null ? null : live.syncStateAt + this.ahead,
      p: people.map((s) => [
        s.peer,
        { ...s.attachment!, joinedAt: s.attachment!.joinedAt + this.ahead },
      ]),
      w: [...live.away].map(([id, e]) => [id, { ...e, until: e.until + this.ahead }]),
      ...(withPictures && { v: pictures }),
    };
  }

  close(): void {
    this.closed = true;
    this.setAlarm(null);
  }

  private setAlarm(at: number | null): void {
    if (this.alarm) clearTimeout(this.alarm);
    this.alarm = null;
    if (at == null || this.closed) return;
    this.alarm = setTimeout(
      () => {
        this.alarm = null;
        void this.room.alarm();
      },
      Math.max(0, at - Date.now()),
    );
  }
}
