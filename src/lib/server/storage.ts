// Stands in for the browser's localStorage. The app reads from memory, and every change goes to
// the server, one name at a time, so any browser that signs in has the same Harbor.
import { callServer } from "./info";
import { mergeText } from "./merge";

export type Items = Record<string, [rev: number, value: string]>;
export type Change = { name: string; rev: number; value: string | null };
type Result = { ok: true; rev: number } | { ok: false; rev: number; value: string | null } | { error: string };

const SAVE_AFTER_MS = 300;
/** A page that closes may only send this much. */
const CLOSING_LIMIT = 60_000;

/** These say which device this is, or only save a download, so each browser keeps its own. */
const OWN =
  /^harbor\.(together\.clientId|listen-together\.clientId|theme-client-id|tvlink\.(identity\.v1|id|on)$|nuvio\.sync_client_id|lan\.hosttrust|startup|plex-auth\.device|retro\.active-session)|^harbor\.(?!nuvio)[\w.-]*cache/i;
/** The app keeps these in memory and writes them whole, so an old copy can come back later. */
const HELD = /^harbor\.(settings|secrets)/;
const PROFILES = "harbor.profiles.v1";
const ACTIVE = "harbor.server.active-profile";

/** Every save of the settings carries its time, which alone is no change. */
const unstamped = (value: string | null) => value?.replace(/"_savedAt":\d+,?/, "") ?? null;

type Saved = { rev: number; value: string | null };

export class ServerStorage {
  private own: Storage;
  private page: string;
  private values = new Map<string, string>();
  /** What the server has, as far as this page knows. */
  private saved = new Map<string, Saved>();
  /** Values the app may still hold in memory while the server has a newer one. */
  private before = new Map<string, string | null>();
  private waiting = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private sending: Promise<void> | null = null;
  private fails = 0;
  rev = 0;
  /** The page is going away, so there is no time to wait for more changes. */
  closing = false;
  /** Settings changed in another browser since this page loaded them. */
  settingsMoved = false;
  onTrouble: (text: string | null) => void = () => {};
  onChange: (name: string, old: string | null, value: string | null) => void = () => {};

  constructor(own: Storage, page: string) {
    this.own = own;
    this.page = page;
  }

  fill(rev: number, items: Items): void {
    this.rev = rev;
    for (const [name, [itemRev, value]] of Object.entries(items)) {
      this.saved.set(name, { rev: itemRev, value });
      this.values.set(name, this.local(name, value));
    }
  }

  /** Reads everything again after the connection was gone for a while. */
  refill(rev: number, items: Items): void {
    for (const [name, saved] of this.saved)
      if (!(name in items) && saved.value !== null) this.remote({ name, rev, value: null });
    for (const [name, [itemRev, value]] of Object.entries(items))
      this.remote({ name, rev: itemRev, value });
    this.rev = Math.max(this.rev, rev);
  }

  remote({ name, rev, value }: Change): void {
    this.rev = Math.max(this.rev, rev);
    const known = this.saved.get(name);
    if (known && known.rev >= rev) return;
    const old = this.values.get(name) ?? null;
    const base = known?.value ?? null;
    const next = value === null ? null : this.local(name, value);
    this.saved.set(name, { rev, value });
    if (base === value) return;
    const mine = this.waiting.has(name) ? mergeText(base, old, next) : next;
    if (!this.before.has(name)) this.before.set(name, old);
    this.put(name, mine);
    if (HELD.test(name) && unstamped(mine) !== unstamped(old)) this.settingsMoved = true;
    if (mine !== old) this.onChange(name, old, mine);
  }

  get(name: string): string | null {
    if (OWN.test(name)) return this.own.getItem(name);
    if (!HELD.test(name)) this.before.delete(name);
    return this.values.get(name) ?? null;
  }

  set(name: string, value: string | null): void {
    if (OWN.test(name)) {
      if (value === null) this.own.removeItem(name);
      else this.own.setItem(name, value);
      return;
    }
    let next = value;
    if (this.before.has(name)) {
      next = mergeText(this.before.get(name) ?? null, value, this.values.get(name) ?? null);
      if (next === value) this.before.delete(name);
      else this.before.set(name, value);
    }
    if (next === (this.values.get(name) ?? null)) return;
    if (name === PROFILES && next !== null) this.noteActive(next);
    this.put(name, next);
    this.waiting.add(name);
    if (this.closing) this.flush([name]);
    else this.plan(SAVE_AFTER_MS);
  }

  names(): string[] {
    const own: string[] = [];
    for (let i = 0; i < this.own.length; i += 1) {
      const name = this.own.key(i);
      if (name && OWN.test(name)) own.push(name);
    }
    return [...this.values.keys(), ...own];
  }

  private put(name: string, value: string | null): void {
    if (value === null) this.values.delete(name);
    else this.values.set(name, value);
  }

  /** Who is watching is up to each browser: the TV room and the kitchen can differ. */
  private local(name: string, value: string): string {
    if (name !== PROFILES) return value;
    const active = this.own.getItem(ACTIVE);
    if (!active) return value;
    try {
      const state = JSON.parse(value);
      if (!state.profiles?.some((p: { id?: string }) => p.id === active)) return value;
      return JSON.stringify({ ...state, activeId: active });
    } catch {
      return value;
    }
  }

  private noteActive(value: string): void {
    try {
      const active = JSON.parse(value).activeId;
      if (typeof active === "string") this.own.setItem(ACTIVE, active);
    } catch {
      /* the next write has it */
    }
  }

  private plan(ms: number): void {
    if (this.timer !== undefined || this.sending) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.save();
    }, ms);
  }

  /** Sends what is waiting. Resolves when the server has it, or when it could not be reached. */
  async save(): Promise<void> {
    if (this.sending) return this.sending;
    if (!this.waiting.size) return;
    this.sending = this.send().finally(() => {
      this.sending = null;
      if (this.waiting.size) this.plan(this.fails ? Math.min(30_000, 1000 * 2 ** this.fails) : 0);
    });
    return this.sending;
  }

  private writes(names: string[]) {
    return names.map((name) => ({
      name,
      value: this.values.get(name) ?? null,
      base: this.saved.get(name)?.rev ?? 0,
    }));
  }

  private async send(): Promise<void> {
    const writes = this.writes([...this.waiting].slice(0, 500));
    let results: Result[];
    try {
      ({ results } = await callServer<{ results: Result[] }>("/api/store", { from: this.page, writes }));
    } catch {
      this.fails += 1;
      if (this.fails > 1) this.onTrouble("The server can't be reached. Changes are not saved yet.");
      return;
    }
    this.fails = 0;
    this.onTrouble(null);
    writes.forEach(({ name, value }, i) => {
      const result = results[i];
      if ("error" in result) {
        this.waiting.delete(name);
        this.onTrouble(`Not saved: ${result.error}`);
        return;
      }
      if (result.ok) {
        const known = this.saved.get(name);
        if (!known || known.rev < result.rev) this.saved.set(name, { rev: result.rev, value });
        this.rev = Math.max(this.rev, result.rev);
        if ((this.values.get(name) ?? null) === value) this.waiting.delete(name);
        return;
      }
      // Another browser was first. Join both and send the result with the next round.
      this.remote({ name, rev: result.rev, value: result.value });
      if ((this.values.get(name) ?? null) === result.value) this.waiting.delete(name);
    });
  }

  /** The page is closing: send what fits without waiting for an answer. */
  flush(names: string[] = [...this.waiting]): void {
    let room = CLOSING_LIMIT;
    const small: object[] = [];
    const big: object[] = [];
    for (const write of this.writes(names)) {
      const size = JSON.stringify(write).length * 2;
      if (size < room) {
        room -= size;
        small.push(write);
      } else big.push(write);
    }
    for (const [writes, keepalive] of [[small, true], [big, false]] as const) {
      if (!writes.length) continue;
      void window
        .fetch("/api/store", {
          method: "POST",
          headers: { "x-harbor": "1", "content-type": "application/json" },
          body: JSON.stringify({ from: this.page, writes }),
          keepalive,
        })
        .catch(() => {});
    }
  }

}

/** The object the app sees as `localStorage`. */
export function asLocalStorage(store: ServerStorage): Storage {
  const methods: Record<string, unknown> = {
    getItem: (name: string) => store.get(String(name)),
    setItem: (name: string, value: string) => store.set(String(name), String(value)),
    removeItem: (name: string) => store.set(String(name), null),
    key: (index: number) => store.names()[index] ?? null,
    clear: () => store.names().forEach((name) => store.set(name, null)),
  };
  return new Proxy(Object.create(Storage.prototype) as Storage, {
    get(_target, name) {
      if (typeof name !== "string") return undefined;
      if (name === "length") return store.names().length;
      return methods[name] ?? store.get(name) ?? undefined;
    },
    set(_target, name, value) {
      if (typeof name === "string") store.set(name, String(value));
      return true;
    },
    has: (_target, name) =>
      typeof name === "string" && (name in methods || name === "length" || store.get(name) !== null),
    deleteProperty(_target, name) {
      if (typeof name === "string") store.set(name, null);
      return true;
    },
    ownKeys: () => store.names(),
    getOwnPropertyDescriptor(_target, name) {
      const value = typeof name === "string" ? store.get(name) : null;
      return value === null
        ? undefined
        : { value, writable: true, enumerable: true, configurable: true };
    },
  });
}
