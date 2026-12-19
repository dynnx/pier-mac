// An iPhone as the remote of this page. The server takes the phone's calls (its src/remote.js) and
// hands them to the page used last. The page answers with the same router as Pier on a Mac.
import { readActiveProfileIdentity } from "@/lib/profiles";
import { linkDevices, reloadLinkDevices, takeLinkDevices } from "@/lib/tv-link/devices";
import type { LinkAnswer, LinkDevice, LinkRequest } from "@/lib/tv-link/types";
import { linkIdentity } from "@/lib/tv-link/vault";
import { harborServer } from "./info";

type Message =
  | ({ t: "remote-request" } & LinkRequest)
  | { t: "remote-state"; name: string; announced: boolean; addresses: string[]; phones: LinkDevice[] }
  | { t: "remote-code"; code: string | null; device?: string }
  | { t: "remote-paired"; id: number; name: string }
  | { t: "remote-hello" };

export type PageRemote = {
  send: (message: Record<string, unknown>) => void;
  hear: (message: Message) => void;
};

export type ServerLinkOptions = {
  route: (request: LinkRequest) => Promise<LinkAnswer>;
  onCode?: (code: { code: string; device: string } | null) => void;
  onPaired?: (name: string) => void;
};

/** Pressing and pointing move this page to the front of the line, but not for every pixel. */
const ACTIVE_EVERY_MS = 3_000;

type Place = { name: string; announced: boolean; addresses: string[] };
let place: Place | null = null;
const listeners = new Set<() => void>();

export const serverRemotePlace = () => place;
export function subscribeServerRemote(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function startOnServer(options: ServerLinkOptions, on: (place: Place) => void): () => void {
  const remote = harborServer()?.remote;
  if (!remote) return () => {};
  let profile = "";
  const say = (active: boolean) => {
    profile = readActiveProfileIdentity()?.id ?? "";
    remote.send({ t: "remote", on: true, profile, active });
  };
  const reply = (id: number, { status, body }: LinkAnswer) =>
    remote.send({ t: "remote-answer", id, status, body: JSON.stringify(body) });

  remote.hear = (message) => {
    if (message.t === "remote-hello") say(!document.hidden);
    else if (message.t === "remote-state") {
      const { name, announced, addresses, phones } = message;
      takeLinkDevices(phones);
      place = { name, announced, addresses };
      on(place);
      listeners.forEach((fn) => fn());
    } else if (message.t === "remote-code")
      options.onCode?.(message.code ? { code: message.code, device: message.device ?? "iPhone" } : null);
    else if (message.t === "remote-paired") {
      options.onPaired?.(message.name);
      // Over plain http a page can't make a key. Channel lists and keys then stay out of it.
      const key = window.isSecureContext ? linkIdentity().then((own) => own.publicKey) : Promise.resolve(null);
      void key.catch(() => null).then((own) => reply(message.id, { status: 200, body: own ? { key: own } : {} }));
    } else if (message.t === "remote-request")
      options.route(message).then(
        (given) => reply(message.id, given),
        (error) => {
          console.warn("[tv-link] request failed", error);
          reply(message.id, { status: 500, body: { error: "failed" } });
        },
      );
  };

  let last = Date.now();
  const active = () => {
    if (document.hidden || Date.now() - last < ACTIVE_EVERY_MS) return;
    last = Date.now();
    remote.send({ t: "remote-active" });
  };
  // Phones paired in another tab, and a profile changed in this one, both arrive by storage.
  const stored = (event: StorageEvent) => {
    if (event.key === "harbor.tvlink.devices.v1") reloadLinkDevices();
  };
  const watch = window.setInterval(() => {
    if ((readActiveProfileIdentity()?.id ?? "") !== profile) say(!document.hidden);
  }, 1000);
  const signs = ["pointerdown", "keydown", "focus", "visibilitychange"] as const;
  for (const sign of signs) window.addEventListener(sign, active, true);
  window.addEventListener("storage", stored);
  say(!document.hidden);

  return () => {
    window.clearInterval(watch);
    for (const sign of signs) window.removeEventListener(sign, active, true);
    window.removeEventListener("storage", stored);
    remote.hear = () => {};
    remote.send({ t: "remote", on: false, profile });
    place = null;
    listeners.forEach((fn) => fn());
  };
}

/** The server keeps who may call. The list in Settings follows it. */
export function forgetOnServer(id: string): void {
  if (linkDevices().some((device) => device.id === id))
    harborServer()?.remote?.send({ t: "remote-forget", id });
}

/** What to type on the iPhone: the address this page was opened with, if a phone can open it too. */
export function addressForPhone(at: Pick<Location, "protocol" | "hostname" | "port">, addresses: string[]): string | null {
  const here = /^(localhost|127\.|\[?::1)/.test(at.hostname) || at.hostname.endsWith(".localhost");
  // The app calls the server over plain http.
  if (at.protocol !== "http:" || here) return addresses[0] ?? null;
  return `${at.hostname}:${at.port || "80"}`;
}

/**
 * Browsers slow the clock of a page nobody looks at to one tick a minute, and a phone gives up
 * before that. A worker's clock keeps going.
 */
export function steadySleep(): { sleep: (ms: number) => Promise<void>; stop: () => void } {
  const waiting = new Map<number, () => void>();
  let worker: Worker | null = null;
  let last = 0;
  try {
    const code = "onmessage=({data:[id,ms]})=>setTimeout(()=>postMessage(id),ms)";
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = ({ data }) => {
      waiting.get(data)?.();
      waiting.delete(data);
    };
    worker.onerror = () => {
      worker = null;
      waiting.forEach((done) => done());
      waiting.clear();
    };
  } catch {
    worker = null;
  }
  return {
    sleep: (ms) =>
      new Promise((done) => {
        if (!worker) return void setTimeout(done, ms);
        last += 1;
        waiting.set(last, done);
        worker.postMessage([last, ms]);
      }),
    stop: () => {
      worker?.terminate();
      worker = null;
      waiting.forEach((done) => done());
      waiting.clear();
    },
  };
}
