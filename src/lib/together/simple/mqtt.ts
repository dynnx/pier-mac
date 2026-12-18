// The smallest MQTT 3.1.1 client that does the job over a WebSocket: connect, subscribe, publish
// at most once, keep alive, and come back by itself after a drop.

const KEEP_ALIVE_S = 45;
const PING_MS = 15_000;
const SILENCE_MS = 35_000;
const CONNECT_MS = 8_000;
const RETRY_MS = [800, 2_000, 5_000, 10_000, 20_000];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function text(value: string): Uint8Array {
  const body = encoder.encode(value);
  const out = new Uint8Array(2 + body.length);
  out[0] = body.length >> 8;
  out[1] = body.length & 255;
  out.set(body, 2);
  return out;
}

function packet(head: number, ...parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((n, p) => n + p.length, 0);
  const lead = [head];
  let left = size;
  do {
    const digit = left % 128;
    left = Math.floor(left / 128);
    lead.push(left > 0 ? digit | 128 : digit);
  } while (left > 0);
  const out = new Uint8Array(lead.length + size);
  out.set(lead);
  let at = lead.length;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export type OpenWebSocket = (url: string, protocol: string) => WebSocket;

export class MessageServer {
  up = false;
  private ws: WebSocket | null = null;
  private topics = new Set<string>();
  private buffer = new Uint8Array(0);
  private closed = false;
  private tries = 0;
  private heard = 0;
  private packetId = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private giveUp: ReturnType<typeof setTimeout> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  private readonly url: string;
  private readonly open: OpenWebSocket;
  private readonly onMessage: (topic: string, body: Uint8Array) => void;
  private readonly onChange: () => void;

  constructor(
    url: string,
    open: OpenWebSocket,
    onMessage: (topic: string, body: Uint8Array) => void,
    onChange: () => void,
  ) {
    this.url = url;
    this.open = open;
    this.onMessage = onMessage;
    this.onChange = onChange;
    this.connect();
  }

  subscribe(topic: string): void {
    this.topics.add(topic);
    if (this.up) this.ask([topic]);
  }

  publish(topic: string, body: Uint8Array): boolean {
    if (!this.up) return false;
    return this.write(packet(0x30, text(topic), body));
  }

  close(): void {
    this.closed = true;
    if (this.retry) clearTimeout(this.retry);
    if (this.up) this.write(packet(0xe0));
    this.drop();
  }

  private ask(topics: string[]): void {
    this.packetId = (this.packetId % 65_535) + 1;
    const id = new Uint8Array([this.packetId >> 8, this.packetId & 255]);
    this.write(packet(0x82, id, ...topics.flatMap((t) => [text(t), new Uint8Array([0])])));
  }

  private write(bytes: Uint8Array): boolean {
    if (this.ws?.readyState !== 1) return false;
    try {
      this.ws.send(bytes as Uint8Array<ArrayBuffer>);
      return true;
    } catch {
      return false;
    }
  }

  private connect(): void {
    this.retry = null;
    if (this.closed) return;
    let ws: WebSocket;
    try {
      ws = this.open(this.url, "mqtt");
    } catch {
      this.again();
      return;
    }
    this.ws = ws;
    this.buffer = new Uint8Array(0);
    ws.binaryType = "arraybuffer";
    this.giveUp = setTimeout(() => this.lost(ws), CONNECT_MS);
    ws.onopen = () => {
      if (this.ws !== ws) return;
      const id = [...crypto.getRandomValues(new Uint8Array(10))]
        .map((b) => (b % 36).toString(36))
        .join("");
      const flags = new Uint8Array([4, 2, 0, KEEP_ALIVE_S]);
      this.write(packet(0x10, text("MQTT"), flags, text(id)));
    };
    ws.onmessage = (event) => {
      if (this.ws !== ws || !(event.data instanceof ArrayBuffer)) return;
      this.heard = Date.now();
      this.read(new Uint8Array(event.data));
    };
    ws.onclose = () => this.lost(ws);
    ws.onerror = () => this.lost(ws);
  }

  private read(chunk: Uint8Array): void {
    let data = chunk;
    if (this.buffer.length > 0) {
      data = new Uint8Array(this.buffer.length + chunk.length);
      data.set(this.buffer);
      data.set(chunk, this.buffer.length);
    }
    for (;;) {
      let size = 0;
      let at = 1;
      let more = true;
      while (more && at <= 4 && at < data.length) {
        size += (data[at] & 127) * 128 ** (at - 1);
        more = (data[at] & 128) !== 0;
        at += 1;
      }
      if (more || data.length < at + size) break;
      this.handle(data[0], data.subarray(at, at + size));
      data = data.subarray(at + size);
    }
    this.buffer = data.slice();
  }

  private handle(head: number, body: Uint8Array): void {
    const kind = head >> 4;
    if (kind === 2) {
      if (body[1] !== 0) {
        if (this.ws) this.lost(this.ws);
        return;
      }
      this.ask([...this.topics]);
    } else if (kind === 9) {
      if (this.up) return;
      // Ready only once subscribed: an answer that comes before that would be missed.
      this.up = true;
      this.tries = 0;
      if (this.giveUp) clearTimeout(this.giveUp);
      this.timer = setInterval(() => this.beat(), PING_MS);
      this.onChange();
    } else if (kind === 3) {
      const length = (body[0] << 8) | body[1];
      const skip = (head & 6) === 0 ? 0 : 2;
      const start = 2 + length + skip;
      if (body.length < start) return;
      this.onMessage(decoder.decode(body.subarray(2, 2 + length)), body.slice(start));
    }
  }

  private beat(): void {
    if (Date.now() - this.heard > SILENCE_MS && this.ws) this.lost(this.ws);
    else this.write(packet(0xc0));
  }

  private lost(ws: WebSocket): void {
    if (this.ws !== ws) return;
    this.drop();
    this.again();
  }

  private drop(): void {
    const ws = this.ws;
    const was = this.up;
    this.ws = null;
    this.up = false;
    if (this.giveUp) clearTimeout(this.giveUp);
    if (this.timer) clearInterval(this.timer);
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      try {
        ws.close();
      } catch {
        /* already closed */
      }
    }
    if (was && !this.closed) this.onChange();
  }

  private again(): void {
    if (this.closed || this.retry) return;
    const wait = RETRY_MS[Math.min(this.tries, RETRY_MS.length - 1)];
    this.tries += 1;
    this.retry = setTimeout(() => this.connect(), wait);
  }
}
