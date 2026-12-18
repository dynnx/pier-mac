import assert from "node:assert/strict";
import { createHash, createSign, generateKeyPairSync } from "node:crypto";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { useSandboxWorker } from "./fixtures/sandbox-worker.mjs";

const dom = new JSDOM("", { url: "http://harbor.home:8787/" });
Object.assign(globalThis, { window: dom.window, localStorage: dom.window.localStorage, location: dom.window.location });

/** Plays the server's end of the page's one connection. */
type Asked = { id: number; url: string; method: string; headers: Record<string, string>; redirect: string; addon?: object; body: string };
type Answer = { status?: number; headers?: [string, string][]; body?: Uint8Array | string; url?: string; error?: string };
let answer: (asked: Asked) => Answer;
const seen: Asked[] = [];
const cancelled: number[] = [];
class FakeSocket {
  static OPEN = 1;
  readyState = 1;
  binaryType = "";
  onopen?: () => void;
  onmessage?: (event: { data: string | ArrayBuffer }) => void;
  constructor() {
    setTimeout(() => this.onopen?.());
  }
  send(message: Uint8Array | string) {
    if (typeof message === "string") return void cancelled.push(JSON.parse(message).id);
    const size = new DataView(message.buffer).getUint32(0);
    const asked: Asked = {
      ...JSON.parse(new TextDecoder().decode(message.subarray(4, 4 + size))),
      body: new TextDecoder().decode(message.subarray(4 + size)),
    };
    seen.push(asked);
    const given = answer(asked);
    if (given.error === "silence") return;
    const say = (value: object) => this.onmessage?.({ data: JSON.stringify({ id: asked.id, ...value }) });
    setTimeout(() => {
      if (given.error) return say({ t: "error", message: given.error });
      say({ t: "head", status: given.status ?? 200, headers: given.headers ?? [], url: given.url ?? asked.url });
      const bytes = typeof given.body === "string" ? new TextEncoder().encode(given.body) : (given.body ?? new Uint8Array());
      const part = new Uint8Array(4 + bytes.length);
      new DataView(part.buffer).setUint32(0, asked.id);
      part.set(bytes, 4);
      this.onmessage?.({ data: part.buffer });
      say({ t: "end" });
    });
  }
}
Object.assign(globalThis, { WebSocket: FakeSocket });

const { ServerSocket, addonFetch } = await import("../src/lib/server/socket.ts");
const { serverImages } = await import("../src/lib/server/image.ts");
const { streamNeeds, noteStream } = await import("../src/lib/server/streams.ts");
const { safeFetchBase64 } = await import("../src/lib/safe-fetch.ts");
const { runPluginHttp, runPluginGrpc } = await import("../src/lib/manga/plugins/host-http.ts");
const { registerServerPageHeaders } = await import("../src/lib/manga/plugins/adapter.ts");
const { setPageWork } = await import("../src/lib/manga/plugins/page-work.ts");
const { needsImageProxy } = await import("../src/lib/remote-image-proxy.ts");
const { registerStreamProxy, unregisterStreamProxy } = await import("../src/lib/stream-proxy.ts");
const { fetchStreamRepoManifest } = await import("../src/lib/streams/plugins/repos.ts");
const { rsaSha512Valid } = await import("../src/lib/video-sites/rsa.ts");
const { checkSignature } = await import("../src/lib/video-sites/signature.ts");
const { sha256Hex } = await import("../src/lib/digest.ts");

const { CRYPTO_PRELUDE } = await import("../src/lib/manga/sources/mangayomi/prelude/crypto.ts");
const { idsForHttp } = await import("../src/lib/server/ids.ts");
const { readTypeScript } = await import("../src/lib/manga/seanime/typescript.ts");

const socket = new ServerSocket("p", "t");
socket.connect();
const ask = addonFetch(socket);
const never = (() => assert.fail("went the way of an ordinary call")) as unknown as typeof fetch;
const onServer = () => {
  globalThis.__HARBOR_SERVER__ = { page: "p", version: "1", ffmpeg: true, addonFetch: ask, images: serverImages(never, ask) };
  (dom.window as any).__HARBOR_SERVER__ = globalThis.__HARBOR_SERVER__;
};
const inPlainBrowser = () => {
  globalThis.__HARBOR_SERVER__ = undefined;
  delete (dom.window as any).__HARBOR_SERVER__;
};

test("an add-on's call names its limits, and gets every header, also the cookies", async () => {
  onServer();
  answer = () => ({
    status: 302,
    headers: [["Location", "https://b.example/"], ["Set-Cookie", "a=1\nb=2"]],
    body: new Uint8Array([0, 255, 128]),
  });
  const got = await ask({ url: "https://a.example/x", method: "post", body: "hi", headers: { Referer: "https://a.example/" }, redirect: "manual", timeoutMs: 3000, limit: 77 });
  const asked = seen.at(-1)!;
  assert.deepEqual(asked.addon, { limit: 77, timeout: 3000 });
  assert.deepEqual([asked.method, asked.redirect, asked.body, asked.headers.Referer], ["POST", "manual", "hi", "https://a.example/"]);
  assert.deepEqual([got.status, got.ok, got.headers], [302, false, { location: "https://b.example/", "set-cookie": "a=1\nb=2" }]);
  assert.deepEqual([...got.bytes], [0, 255, 128]);
  answer = () => ({ error: "The answer is too big." });
  await assert.rejects(ask({ url: "https://a.example/", timeoutMs: 3000, limit: 1 }), /too big/);
});

test("stopping a call tells the server", async () => {
  onServer();
  answer = () => ({ error: "silence" });
  const stop = new AbortController();
  const call = ask({ url: "https://a.example/slow", timeoutMs: 3000, limit: 9, signal: stop.signal });
  setTimeout(() => stop.abort(), 5);
  await assert.rejects(call, { name: "AbortError" });
  assert.equal(cancelled.at(-1), seen.at(-1)!.id);
});

test("pictures and Grayjay's calls arrive as bytes on the server, and nowhere else on the web", async () => {
  inPlainBrowser();
  assert.equal(safeFetchBase64("https://a.example/i.png", {}), null);
  onServer();
  answer = () => ({ headers: [["content-type", "image/png"]], body: new Uint8Array([137, 80, 255]) });
  const got = await safeFetchBase64("https://a.example/i.png", { headers: { "x-harbor-public-network-only": "1", Origin: "https://a.example" } }, 2000, 500);
  assert.equal(got!.body, Buffer.from([137, 80, 255]).toString("base64"));
  assert.deepEqual(seen.at(-1)!.addon, { limit: 500, timeout: 2000 });
  assert.equal(seen.at(-1)!.headers.Origin, "https://a.example");
});

test("a worker's call goes through the server and never to an address at home", async () => {
  onServer();
  answer = () => ({ body: "page", url: "https://a.example/final", headers: [["content-type", "text/html"], ["set-cookie", "s=1"]] });
  const got = await runPluginHttp("https://a.example/list", { headers: { Referer: "https://a.example/" } });
  assert.deepEqual([got.body, got.url, got.status], ["page", "https://a.example/final", 200]);
  assert.ok(seen.at(-1)!.addon);
  const before = seen.length;
  for (const url of ["http://192.168.1.1/", "http://127.0.0.1:8787/api/session", "http://localhost/", "file:///etc/passwd"])
    await assert.rejects(runPluginHttp(url, {}));
  assert.equal(seen.length, before);
});

test("plain gRPC says why it can't work here", async () => {
  onServer();
  const before = seen.length;
  await assert.rejects(runPluginGrpc("https://a.example/Svc/Get", "", { mode: "grpc" }), /HTTP\/2/);
  assert.equal(seen.length, before);
});

test("a page with headers or work of its own is fetched for the person, others stay ordinary pictures", async () => {
  onServer();
  registerServerPageHeaders("https://img.example/1.jpg", { Referer: "https://a.example/" });
  setPageWork("https://img.example/2.jpg", { kind: "none" } as never);
  assert.equal(needsImageProxy("https://img.example/1.jpg"), true);
  assert.equal(needsImageProxy("https://img.example/2.jpg"), true);
  assert.equal(needsImageProxy("https://img.example/3.jpg"), false);
  answer = () => ({ body: new Uint8Array([1]) });
  await globalThis.__HARBOR_SERVER__!.images!.fetch("https://img.example/1.jpg", 1000, 50, { referer: "https://else.example/", Accept: "image/*" });
  assert.deepEqual(seen.at(-1)!.headers, { Referer: "https://a.example/", Accept: "image/*" });
  assert.deepEqual(seen.at(-1)!.addon, { limit: 50, timeout: 1000 });
  inPlainBrowser();
  assert.equal(needsImageProxy("https://img.example/1.jpg"), false);
});

test("a stream keeps its headers, and stays marked as an add-on's", async () => {
  onServer();
  noteStream("https://v.example/a.mp4", { addon: true });
  const proxied = await registerStreamProxy("https://v.example/a.mp4", { Referer: "https://a.example/" });
  assert.equal(proxied.url, "https://v.example/a.mp4");
  assert.deepEqual(streamNeeds("https://v.example/a.mp4"), { addon: true, headers: { Referer: "https://a.example/" } });
  await unregisterStreamProxy(proxied.sessionId);
  await assert.rejects(registerStreamProxy("https://v.example/a.mp4", {}, { transcode: true } as never), /already converts/);
});

test("a CloudStream repository is refused in the browser, with the reason", async () => {
  onServer();
  const real = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ name: "Cloud", manifestVersion: 1, pluginLists: ["https://c.example/plugins.json"] }))) as typeof fetch;
  (dom.window as any).fetch = globalThis.fetch;
  try {
    await assert.rejects(fetchStreamRepoManifest("https://c.example/repo.json"), { code: "desktop-only" });
  } finally {
    globalThis.fetch = real;
  }
});

test("without the browser's own crypto, signatures and hashes are still checked", async () => {
  const text = "source.enable = () => {};\n";
  const own = Object.getOwnPropertyDescriptor(globalThis, "crypto")!;
  for (const modulusLength of [1024, 2048, 4096]) {
    const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength });
    const spki = new Uint8Array(publicKey.export({ type: "spki", format: "der" }));
    const mark = new Uint8Array(createSign("RSA-SHA512").update(text).sign(privateKey));
    assert.equal(rsaSha512Valid(spki, mark, text), true);
    assert.equal(rsaSha512Valid(spki, mark, `${text} `), false);
    const bent = mark.slice();
    bent[9] ^= 1;
    assert.equal(rsaSha512Valid(spki, bent, text), false);
    assert.equal(rsaSha512Valid(spki, mark.slice(1), text), false);
    const other = new Uint8Array(createSign("RSA-SHA256").update(text).sign(privateKey));
    assert.equal(rsaSha512Valid(spki, other, text), false);
    const key = Buffer.from(spki).toString("base64");
    Object.defineProperty(globalThis, "crypto", { configurable: true, value: {} });
    try {
      assert.equal(await checkSignature(text, Buffer.from(mark).toString("base64"), key), "valid");
      assert.equal(await checkSignature("evil()", Buffer.from(mark).toString("base64"), key), "invalid");
      assert.equal(await checkSignature(text, Buffer.from(mark).toString("base64"), "bm90IGEga2V5"), "invalid");
      assert.equal(await sha256Hex(text), createHash("sha256").update(text).digest("hex"));
    } finally {
      Object.defineProperty(globalThis, "crypto", own);
    }
    assert.equal(await sha256Hex(text), createHash("sha256").update(text).digest("hex"));
  }
});

test("TypeScript is read inside the add-on worker, because the page may not start code from text", async () => {
  const real = globalThis.Function;
  const done = useSandboxWorker();
  onServer();
  globalThis.Function = (() => assert.fail("started code in the page")) as unknown as FunctionConstructor;
  try {
    const code = await readTypeScript('class P { base: string = "x"; async find(id: string): Promise<number[]> { return [1]; } }');
    assert.doesNotMatch(code, /: ?(string|Promise)/);
    assert.match(code, /base = "x"/);
    await assert.rejects(readTypeScript("class {{{"));
  } finally {
    globalThis.Function = real;
    done();
  }
});

test("Mangayomi's helpers read and write the same text on a plain http address", async () => {
  const helpers = (subtle?: SubtleCrypto) =>
    new Function("crypto", `${CRYPTO_PRELUDE}; return { seal: encryptAESCryptoJS, open: decryptAESCryptoJS };`)({
      getRandomValues: (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes),
      subtle,
    }) as Record<"seal" | "open", (text: string, pass: string) => Promise<string>>;
  const [plain, secure] = [helpers(), helpers(crypto.subtle)];
  const text = "https://cdn.test/page-1.png \u00e9\u6f2b";
  assert.equal(await secure.open(await plain.seal(text, "pass"), "pass"), text);
  assert.equal(await plain.open(await secure.seal(text, "pass"), "pass"), text);
  await assert.rejects(plain.open("AAAA", "pass"));
});

test("a page on plain http still gets ids", () => {
  const real = crypto.randomUUID;
  Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
  try {
    idsForHttp();
    assert.match(crypto.randomUUID(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.notEqual(crypto.randomUUID(), crypto.randomUUID());
  } finally {
    Object.defineProperty(crypto, "randomUUID", { value: real, configurable: true });
  }
});

test("a page the site calls a PNG is shown when it is really a JPEG, but a web page is not", async (t) => {
  const { chapterImageBlob } = await import("../src/views/manga/manga-reader/chapter-image-cache.ts");
  const before = globalThis.__HARBOR_SERVER__;
  t.after(() => {
    globalThis.__HARBOR_SERVER__ = before;
  });
  let bytes = new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1]);
  globalThis.__HARBOR_SERVER__ = {
    images: {
      wants: () => true,
      fetch: async () => ({ status: 200, ok: true, headers: { "content-type": "image/png" }, bytes }),
    },
  } as unknown as typeof globalThis.__HARBOR_SERVER__;
  const page = await chapterImageBlob("https://pages.example/1.png");
  assert.equal(page.type, "image/jpeg");
  bytes = new Uint8Array(new TextEncoder().encode("<!doctype html><p>Not a picture</p>"));
  await assert.rejects(chapterImageBlob("https://pages.example/2.png"), { kind: "invalid" });
});
