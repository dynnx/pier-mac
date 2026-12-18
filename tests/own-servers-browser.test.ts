import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { fakeServer } from "./_own-server-fake.ts";

const dom = new JSDOM("", { url: "http://harbor.home:8787/" });
Object.assign(globalThis, { window: dom.window, localStorage: dom.window.localStorage, location: dom.window.location });

/** Plays the part of the call through Harbor Server, which names the address it refused. */
let refuses = "";
const real = globalThis.fetch;
const asked: string[] = [];
const viaServer = ((input: RequestInfo | URL, init?: RequestInit) => {
  asked.push(String(input));
  if (refuses)
    return Promise.reject(
      Object.assign(new TypeError(`${refuses} is inside the home network. Add it to HARBOR_ALLOW_HOSTS to allow it.`), { blocked: true }),
    );
  return real(input, init);
}) as typeof fetch;
globalThis.fetch = viaServer;
(dom.window as any).fetch = viaServer;

const { testOwnServer, saveTestedServer, problemText, problemValues } = await import("../src/lib/own-servers/connect.ts");
const { makeAudiobookshelfClient } = await import("../src/lib/own-servers/audiobookshelf.ts");
const { errorForFailure, problemOf } = await import("../src/lib/own-servers/errors.ts");
const { ownServerSecret, saveOwnServerSecret } = await import("../src/lib/own-servers/store.ts");
const { serverImages } = await import("../src/lib/server/image.ts");
const images = serverImages(viaServer, () => assert.fail("a picture of one's own went the way of an add-on"));
globalThis.__HARBOR_SERVER__ = { page: "p", version: "1", ffmpeg: true, images };
const { needsImageProxy } = await import("../src/lib/remote-image-proxy.ts");

const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const komga = () =>
  fakeServer(({ path, headers }) => {
    if (headers["x-api-key"] !== "the-key") return { status: 401, json: {} };
    if (path.endsWith("/thumbnail")) return { bytes: picture, type: "image/png" };
    return { json: { content: [], totalElements: 0, id: "u", email: "me", roles: [] } };
  });

test("a server the owner has not listed yet says exactly what to add", async () => {
  for (const [address, host, entry] of [
    ["http://192.168.1.20:25600", "192.168.1.20", "192.168.1.20:25600"],
    ["http://nas.local", "nas.local", "nas.local:80"],
    ["https://[fd00::5]/komga", "fd00::5", "[fd00::5]:443"],
  ]) {
    refuses = host;
    const error = await testOwnServer({ kind: "komga", name: "", address, auth: "key", secret: "the-key" }).then(
      () => assert.fail("was let in"),
      (cause) => cause,
    );
    refuses = "";
    assert.equal(problemOf(error), "not-listed");
    assert.equal(problemValues(error, "komga").address, entry);
    assert.match(problemText("not-listed", "komga", "key"), /\{address\}.*HARBOR_ALLOW_HOSTS/);
    assert.match(problemText("wrong-login", "audiobookshelf", "saved"), /Sign in again/);
    assert.ok(!String(error.message).includes("the-key"));
  }
});

test("a redirect to another address at home does not ask to list the first one", () => {
  const blocked = Object.assign(new TypeError("10.0.0.1 is inside the home network. Add it to HARBOR_ALLOW_HOSTS to allow it."), { blocked: true });
  assert.equal(errorForFailure("http://books.example/feed", blocked).problem, "moved");
  assert.equal(errorForFailure("http://books.example/feed", new TypeError("gone")).problem, "unreachable");
});

test("covers behind a sign-in are fetched with it, and the address stays clean", async () => {
  const fake = await komga();
  saveTestedServer({
    server: { id: "own-komga-x", kind: "komga", name: "K", baseUrl: fake.url, auth: "key" },
    secret: "the-key",
  });
  const cover = `${fake.url}/api/v1/series/S1/thumbnail`;
  assert.equal(images.wants(cover), true);
  assert.equal(needsImageProxy(cover), true);
  assert.equal(images.wants("https://images.example/a.png"), false);
  asked.length = 0;
  const image = await images.fetch(cover, 5_000, 1_000);
  assert.deepEqual([image.ok, image.headers["content-type"], [...image.bytes]], [true, "image/png", [...picture]]);
  assert.deepEqual(asked, [cover]);
  await assert.rejects(images.fetch(cover, 5_000, 2), /size limit/);
});

test("a sign-in that is about to end is renewed before it does", async () => {
  const jwt = (seconds: number) => `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds }))}.s`;
  const long = jwt(3600);
  const fake = await fakeServer(({ path }) =>
    path === "/auth/refresh" ? { json: { user: { id: "u", username: "me", accessToken: long, refreshToken: "r2" } } } : undefined,
  );
  const server = saveTestedServer({
    server: { id: "own-abs-x", kind: "audiobookshelf", name: "A", baseUrl: fake.url, auth: "key" },
    secret: JSON.stringify({ access: jwt(60), refresh: "r1" }),
  });
  const client = makeAudiobookshelfClient(server);
  assert.deepEqual(await client.freshHeaders(), { Authorization: `Bearer ${long}` });
  assert.deepEqual(JSON.parse(ownServerSecret(server.id)!), { access: long, refresh: "r2" });
  await client.freshHeaders();
  assert.equal(fake.count("/auth/refresh"), 1);
  saveOwnServerSecret(server.id, "a-key-that-lasts");
  assert.deepEqual(await client.freshHeaders(), { Authorization: "Bearer a-key-that-lasts" });
  assert.equal(fake.count("/auth/refresh"), 1);
});
