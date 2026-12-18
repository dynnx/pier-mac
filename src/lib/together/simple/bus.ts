import { type Lane, type RoomKeys, seal, unseal } from "./code";
import { MessageServer, type OpenWebSocket } from "./mqtt";

/**
 * Free message servers anyone may use without an account. They are run by companies as a public
 * service with no promise that they stay up, so every message goes through all of them at once and
 * the first copy to arrive counts. A room works as long as both sides reach one of them.
 */
export const MESSAGE_SERVERS = [
  "wss://broker.hivemq.com:8884/mqtt",
  "wss://broker.emqx.io:8084/mqtt",
];

/** How long a message waits for one sent before it that has not arrived yet. */
const GAP_MS = 500;
const FORGET_MS = 10 * 60_000;

export type BusOptions = { servers?: string[]; openWebSocket?: OpenWebSocket };
/** f: who sent it, n: its place in what they sent on this lane, b: the message. */
type Frame = { f: string; n: number; b: unknown };
type Sender = {
  next: number;
  early: Map<number, unknown>;
  timer: ReturnType<typeof setTimeout> | null;
  at: number;
};

export function randomId(): string {
  return [...crypto.getRandomValues(new Uint8Array(8))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Sends and receives a room's sealed messages: each one once, and in order per sender. */
export class RoomBus {
  readonly id = randomId();
  private servers: MessageServer[];
  private sent: Record<Lane, number> = { u: 0, d: 0 };
  private senders = new Map<string, Sender>();
  private wasUp = false;
  private closed = false;

  private readonly keys: RoomKeys;
  private readonly onMessage: (lane: Lane, from: string, body: unknown) => void;
  private readonly onChange: (up: boolean) => void;

  constructor(
    keys: RoomKeys,
    options: BusOptions,
    onMessage: (lane: Lane, from: string, body: unknown) => void,
    onChange: (up: boolean) => void,
  ) {
    this.keys = keys;
    this.onMessage = onMessage;
    this.onChange = onChange;
    const open: OpenWebSocket =
      options.openWebSocket ?? ((url, protocol) => new WebSocket(url, protocol));
    this.servers = (options.servers ?? MESSAGE_SERVERS).map(
      (url) =>
        new MessageServer(
          url,
          open,
          (topic, body) => this.receive(topic, body),
          () => this.changed(),
        ),
    );
    this.listen("d");
  }

  get up(): boolean {
    return this.servers.some((s) => s.up);
  }

  listen(lane: Lane): void {
    for (const s of this.servers) s.subscribe(`${this.keys.topic}/${lane}`);
  }

  send(lane: Lane, body: unknown): void {
    const frame: Frame = { f: this.id, n: this.sent[lane], b: body };
    this.sent[lane] += 1;
    const sealed = seal(this.keys, lane, frame);
    for (const s of this.servers) s.publish(`${this.keys.topic}/${lane}`, sealed);
  }

  close(): void {
    this.closed = true;
    for (const s of this.senders.values()) if (s.timer) clearTimeout(s.timer);
    this.senders.clear();
    for (const s of this.servers) s.close();
  }

  private changed(): void {
    if (this.closed || this.up === this.wasUp) return;
    this.wasUp = this.up;
    this.onChange(this.wasUp);
  }

  private receive(topic: string, bytes: Uint8Array): void {
    if (this.closed) return;
    const lane = topic.endsWith("/u") ? "u" : "d";
    const frame = unseal(this.keys, lane, bytes) as Frame | null;
    if (!frame || typeof frame.f !== "string" || !Number.isInteger(frame.n)) return;
    if (frame.f === this.id) return;
    const key = `${lane}${frame.f}`;
    let sender = this.senders.get(key);
    if (!sender) {
      this.forget();
      sender = { next: frame.n, early: new Map(), timer: null, at: 0 };
      this.senders.set(key, sender);
    }
    sender.at = Date.now();
    if (frame.n < sender.next || sender.early.has(frame.n)) return;
    sender.early.set(frame.n, frame.b);
    this.deliver(lane, frame.f, sender);
  }

  private deliver(lane: Lane, from: string, sender: Sender): void {
    while (sender.early.has(sender.next)) {
      const body = sender.early.get(sender.next);
      sender.early.delete(sender.next);
      sender.next += 1;
      this.onMessage(lane, from, body);
      if (this.closed) return;
    }
    if (sender.timer) clearTimeout(sender.timer);
    sender.timer = null;
    if (sender.early.size === 0) return;
    // One is missing. Another server may still bring it; if not, go on without it.
    sender.timer = setTimeout(() => {
      sender.timer = null;
      sender.next = Math.min(...sender.early.keys());
      this.deliver(lane, from, sender);
    }, GAP_MS);
  }

  private forget(): void {
    const old = Date.now() - FORGET_MS;
    for (const [key, s] of this.senders) if (s.at < old && !s.timer) this.senders.delete(key);
  }
}
