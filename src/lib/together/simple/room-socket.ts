import { RoomBus, type BusOptions } from "./bus";
import { roomKeys } from "./code";
import { RoomHub, type RoomBackup } from "./hub";
import { scrub } from "./scrub";

/** What the room client needs of a connection; a WebSocket is one. */
export type RoomSocket = {
  readonly readyState: number;
  onopen: ((event: never) => unknown) | null;
  onmessage: ((event: MessageEvent) => unknown) | null;
  onclose: ((event: CloseEvent) => unknown) | null;
  onerror: ((event: never) => unknown) | null;
  send(data: string): void;
  close(): void;
};

/**
 * - start: open the room here;
 * - join: look for the room, and say so when there is none;
 * - back: return to a room this Harbor was in. If nobody is running it any more, run it.
 */
export type RoomMode = "start" | "join" | "back";

export const CLOSE_NO_ROOM = 4404;
export const CLOSE_OFFLINE = 4503;
const CLOSE_MOVED = 4001;

const BEACON_MS = 3_000;
const KNOCK_MS = 1_200;
const OFFLINE_MS = 12_000;
/** How long to look for a room before saying that there is none. */
const LOOK_MS = 8_000;
const LOOK_BACK_MS = 4_000;
/** Silence from the Harbor running the room: ask after the first, replace it after the second. */
const ASK_MS = 5_000;
const LOST_MS = 10_000;
const TURN_MS = 3_500;
const TICK_MS = 1_000;

const GUEST_SIGN_MS = 7_000;
// Pointers and drawings move many times a second. Sent together a few times a second they look the
// same, and the free servers are not flooded.
const LAZY_MS = 160;
const PROMPT_MS = 12;
const GAP_MS = 70;

type Wire = Record<string, unknown>;
/** From a guest: knocking, still here, or messages for the room. */
type Up = { k: "knock" } | { k: "here" } | { k: "up"; m: Wire[] };
/** From the Harbor running the room. `e` grows each time another one takes over. */
type Down =
  | { k: "hub"; e: number; s: RoomBackup }
  | { k: "down"; e: number; m: [string[] | null, Wire][] }
  | { k: "hand"; e: number; to: string; s: RoomBackup };

/** The last state of rooms left without meaning to, to go back to or to carry on. */
const kept = new Map<string, { epoch: number; backup: RoomBackup; ahead: number }>();

const lazy = (message: Wire) =>
  message.t === "cursor" || (message.t === "draw" && message.phase === "point");

export class SimpleRoomSocket implements RoomSocket {
  readyState = 0;
  onopen: ((event: never) => unknown) | null = null;
  onmessage: ((event: MessageEvent) => unknown) | null = null;
  onclose: ((event: CloseEvent) => unknown) | null = null;
  onerror: ((event: never) => unknown) | null = null;

  private bus: RoomBus | null = null;
  private hub: RoomHub | null = null;
  private hubId: string | null = null;
  private epoch = 0;
  private backup: RoomBackup | null = null;
  private heardHub = 0;
  private saidAt = 0;
  private helloAt = 0;
  private hello: Wire | null = null;
  private looking = true;
  private lookUntil = 0;
  private offlineSince = Date.now();
  private lastTick = Date.now();
  private lastKnock = 0;
  private lastBeacon = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private leaving = false;
  /** What this Harbor's own client said to the room it runs. */
  private own: Wire[] = [];

  private pendingUp: Wire[] = [];
  private pendingDown: { raw: string; to: Set<string>; message: Wire }[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private flushAt = 0;
  private lastFlush = 0;

  /** How far room time is ahead of this clock, measured from the room's own pings. */
  private ahead: number | null = null;
  private pingAt = 0;
  private bestTrip = Infinity;

  private readonly code: string;
  private readonly mode: RoomMode;
  private readonly clientId: string;

  constructor(code: string, mode: RoomMode, clientId: string, options: BusOptions = {}) {
    this.code = code;
    this.mode = mode;
    this.clientId = clientId;
    if (mode !== "back") kept.delete(code);
    roomKeys(code)
      .then((keys) => {
        if (this.readyState !== 0) return;
        this.offlineSince = this.lastTick = Date.now();
        this.bus = new RoomBus(
          keys,
          options,
          (lane, from, body) => {
            if (lane === "u") this.fromGuest(from, body as Up);
            else this.fromHub(from, body as Down);
          },
          (up) => this.online(up),
        );
        this.timer = setInterval(() => this.tick(), TICK_MS);
      })
      .catch(() => this.end(CLOSE_OFFLINE));
  }

  send(data: string): void {
    if (this.readyState !== 1 || !this.bus) return;
    const message = scrub(JSON.parse(data) as Wire);
    if (message.t === "hello") {
      this.helloAt = Date.now();
      this.hello = message;
    }
    if (message.t === "ping") this.pingAt = Date.now();
    if (message.t === "leave") this.leaving = true;
    if (this.hub) {
      this.own.push(message);
      if (this.leaving) this.drainOwn();
      else if (this.own.length === 1) queueMicrotask(() => this.drainOwn());
      return;
    }
    if (message.t === "cursor") this.pendingUp = this.pendingUp.filter((m) => m.t !== "cursor");
    this.pendingUp.push(message);
    this.schedule(lazy(message) ? LAZY_MS : PROMPT_MS);
  }

  private drainOwn(): void {
    const messages = this.own;
    this.own = [];
    if (this.bus) for (const message of messages) this.hub?.receive(this.bus.id, message);
  }

  /** Closing on purpose. Whoever is left carries the room on. */
  close(): void {
    if (this.readyState >= 2) return;
    const bus = this.bus;
    if (bus && this.hub) {
      this.drainOwn();
      if (!this.leaving) this.hub.dropped(bus.id);
      this.flush();
      const backup = this.hub.backup(true);
      const next = backup.p[0];
      if (next) bus.send("d", { k: "hand", e: this.epoch + 1, to: next[0], s: backup });
    } else this.flush();
    this.end(1000);
  }

  private online(up: boolean): void {
    const now = Date.now();
    if (!up) {
      this.offlineSince = now;
      return;
    }
    this.heardHub = now;
    if (this.hub) this.beacon();
    else if (this.mode === "start" && this.looking) this.runRoom(1, null);
    else {
      const turn = this.looking && this.mode === "back" ? this.turn() * TURN_MS : 0;
      this.lookUntil = now + (this.mode === "back" ? LOOK_BACK_MS : LOOK_MS) + turn;
      this.knock();
    }
  }

  private tick(): void {
    const bus = this.bus;
    if (!bus || this.readyState >= 2) return;
    const now = Date.now();
    const slept = now - this.lastTick > 6 * TICK_MS;
    this.lastTick = now;
    if (!bus.up) {
      if (now - this.offlineSince > OFFLINE_MS) this.end(CLOSE_OFFLINE);
      return;
    }
    if (this.hub) {
      if (slept) this.hub.forgiveAll();
      else this.hub.dropSilent();
      if (now - this.lastBeacon >= BEACON_MS) this.beacon();
      return;
    }
    if (slept) {
      this.heardHub = now;
      if (this.looking) this.lookUntil = Math.max(this.lookUntil, now + LOOK_BACK_MS);
      this.knock();
      return;
    }
    if (this.looking) {
      if (now < this.lookUntil) {
        if (now - this.lastKnock >= KNOCK_MS) this.knock();
      } else if (this.mode === "join") this.end(CLOSE_NO_ROOM);
      else {
        const last = kept.get(this.code);
        if (last) this.ahead = last.ahead;
        this.runRoom((last?.epoch ?? 0) + 1, last?.backup ?? null);
      }
      return;
    }
    const quiet = now - this.heardHub;
    if (quiet > LOST_MS + this.turn() * TURN_MS) this.runRoom(this.epoch + 1, this.backup);
    else if (quiet > ASK_MS) this.knock();
    else this.sign();
  }

  /** Whose turn it is to carry the room on: the one who has been here longest goes first. */
  private turn(): number {
    const backup = this.backup ?? kept.get(this.code)?.backup;
    const order = (backup?.p ?? []).filter(([peer]) => peer !== this.hubId);
    const me = order.findIndex(([, a]) => a.clientId === this.clientId);
    return me < 0 ? order.length : me;
  }

  private knock(): void {
    this.lastKnock = this.saidAt = Date.now();
    this.bus?.send("u", { k: "knock" } satisfies Up);
  }

  private sign(): void {
    if (Date.now() - this.saidAt < GUEST_SIGN_MS) return;
    this.saidAt = Date.now();
    this.bus?.send("u", { k: "here" } satisfies Up);
  }

  private beacon(): void {
    if (!this.hub) return;
    this.lastBeacon = Date.now();
    this.bus?.send("d", {
      k: "hub",
      e: this.epoch,
      s: this.hub.backup(),
    } satisfies Down);
  }

  // ── Running the room ───────────────────────────────────────────────────────────────────────────

  private runRoom(epoch: number, backup: RoomBackup | null): void {
    const bus = this.bus;
    if (!bus || this.hub) return;
    const before = this.hubId;
    this.epoch = epoch;
    this.hubId = bus.id;
    this.looking = false;
    bus.listen("u");
    // Someone returning under a new connection says hello again; the old one must not linger.
    const seed = backup && {
      ...backup,
      p: backup.p.filter(([peer, a]) => peer === bus.id || a.clientId !== this.clientId),
    };
    this.hub = new RoomHub(
      bus.id,
      (peer, message) => this.deliver(peer, message),
      (peer) => {
        if (peer === bus.id && !this.leaving) this.end(CLOSE_MOVED);
      },
      this.ahead ?? 0,
      seed,
    );
    // The copy may be from just before this Harbor came in. Nobody else would let it in.
    if (this.hello && !seed?.p.some(([peer]) => peer === bus.id))
      this.hub.receive(bus.id, this.hello);
    // What was on its way to the one that left is for this room now.
    const waiting = this.pendingUp;
    this.pendingUp = [];
    for (const message of waiting) this.hub.receive(bus.id, message);
    if (before && before !== bus.id) this.hub.dropped(before);
    this.beacon();
    this.open();
  }

  private fromGuest(from: string, body: Up): void {
    const hub = this.hub;
    if (!hub || !body || typeof body !== "object") return;
    hub.heard(from);
    if (body.k === "knock") this.beacon();
    else if (body.k === "up" && Array.isArray(body.m))
      for (const message of body.m.slice(0, 200)) {
        hub.receive(from, scrub(message));
        // Whoever carries the room on must know who came in and who left.
        if (message?.t === "hello" || message?.t === "leave") this.lastBeacon = 0;
      }
    // Timers sleep in a hidden window, messages do not: let them keep the room going.
    if (Date.now() - this.lastBeacon >= BEACON_MS) this.beacon();
  }

  private deliver(peer: string, message: Wire): void {
    if (peer === this.bus?.id) {
      queueMicrotask(() => this.receive(message));
      return;
    }
    const raw = JSON.stringify(message);
    const last = this.pendingDown.at(-1);
    if (last?.raw === raw && !last.to.has(peer)) last.to.add(peer);
    else {
      if (message.t === "cursor")
        this.pendingDown = this.pendingDown.filter(
          (p) => p.message.t !== "cursor" || p.message.from !== message.from,
        );
      this.pendingDown.push({ raw, to: new Set([peer]), message });
    }
    this.schedule(lazy(message) ? LAZY_MS : PROMPT_MS);
  }

  // ── Being a guest ──────────────────────────────────────────────────────────────────────────────

  private fromHub(from: string, body: Down): void {
    if (!body || typeof body !== "object" || typeof body.e !== "number") return;
    if (this.hub) {
      // Two run the same room after a split. The later one stays, and on a tie the smaller name.
      if (body.k === "hand") return;
      const bus = this.bus!;
      if (body.e > this.epoch || (body.e === this.epoch && from < bus.id)) this.end(CLOSE_MOVED);
      else if (body.k === "hub") this.beacon();
      return;
    }
    if (body.e < this.epoch) return;
    if (from !== this.hubId) {
      const tie = body.e === this.epoch && this.hubId !== null && this.hubId < from;
      if (tie && Date.now() - this.heardHub < LOST_MS) return;
      if (body.k !== "hub") return;
      this.hubId = from;
    }
    this.epoch = body.e;
    this.heardHub = Date.now();
    if (body.k === "down") {
      const me = this.bus!.id;
      if (this.readyState === 1 && Array.isArray(body.m))
        for (const [to, message] of body.m)
          if (to === null ? this.helloAt > 0 : to.includes(me)) this.receive(scrub(message));
      this.sign();
      return;
    }
    if (!body.s || !Array.isArray(body.s.p)) return;
    this.backup = body.s;
    if (body.k === "hand") {
      this.hubId = body.to;
      if (body.to === this.bus!.id) this.runRoom(body.e, body.s);
      return;
    }
    if (this.looking) {
      this.looking = false;
      this.open();
      return;
    }
    const known = body.s.p.some(([peer]) => peer === this.bus!.id);
    if (!known && this.helloAt > 0 && Date.now() - this.helloAt > ASK_MS) this.end(CLOSE_MOVED);
    else this.sign();
  }

  private receive(message: Wire): void {
    if (this.readyState !== 1) return;
    if (message.t === "pong" && typeof message.srvAt === "number" && this.pingAt > 0) {
      const now = Date.now();
      const trip = now - this.pingAt;
      if (trip <= this.bestTrip * 1.2) {
        this.bestTrip = Math.min(trip, this.bestTrip);
        this.ahead = Math.round(message.srvAt - (this.pingAt + trip / 2));
      }
      this.pingAt = 0;
    }
    this.onmessage?.({ data: JSON.stringify(message) } as MessageEvent);
  }

  // ── Sending in batches ─────────────────────────────────────────────────────────────────────────

  private schedule(wait: number): void {
    // A hidden window's timers can wait a whole minute; what matters must not.
    if (wait === PROMPT_MS && typeof document !== "undefined" && document.hidden) {
      queueMicrotask(() => this.flush());
      return;
    }
    const at = Math.max(Date.now() + wait, this.lastFlush + GAP_MS);
    if (this.flushTimer) {
      if (at >= this.flushAt) return;
      clearTimeout(this.flushTimer);
    }
    this.flushAt = at;
    this.flushTimer = setTimeout(() => this.flush(), at - Date.now());
  }

  private flush(): void {
    if (this.pendingUp.length === 0 && this.pendingDown.length === 0) return;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    this.lastFlush = Date.now();
    const bus = this.bus;
    if (!bus) return;
    if (this.hub) {
      const everyone = this.hub.peers.length - (this.hub.peers.includes(bus.id) ? 1 : 0);
      const batch = this.pendingDown;
      this.pendingDown = [];
      if (batch.length === 0) return;
      const entries = batch.map(({ to, message }): [string[] | null, Wire] => [
        to.size === everyone ? null : [...to],
        message,
      ]);
      bus.send("d", { k: "down", e: this.epoch, m: entries } satisfies Down);
    } else if (this.pendingUp.length > 0) {
      const batch = this.pendingUp;
      this.pendingUp = [];
      this.saidAt = Date.now();
      bus.send("u", { k: "up", m: batch } satisfies Up);
    }
  }

  private open(): void {
    if (this.readyState !== 0) return;
    this.readyState = 1;
    (this.onopen as ((event: unknown) => unknown) | null)?.({});
  }

  private end(code: number): void {
    if (this.readyState >= 2) return;
    this.readyState = 3;
    const backup = this.hub?.backup() ?? this.backup;
    if (!this.leaving && code !== CLOSE_NO_ROOM && backup)
      kept.set(this.code, {
        epoch: this.epoch,
        backup,
        ahead: this.ahead ?? 0,
      });
    if (this.timer) clearInterval(this.timer);
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.hub?.close();
    this.bus?.close();
    this.onclose?.({ code } as CloseEvent);
  }
}
