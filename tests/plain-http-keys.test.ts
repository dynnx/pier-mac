// A page opened over plain http (Harbor Server at home) has no crypto.subtle. Everything here must
// give the very same answer there as on a secure page, or the devices stop recognising each other.
import assert from "node:assert/strict";
import { test } from "node:test";
import { hashProfilePassword, verifyProfilePassword } from "../src/lib/profile-password";
import { preparePlaylistKeys, playlistKey, playlistKeys } from "../src/lib/tv-link/playlist-key";

async function overPlainHttp<T>(work: () => Promise<T>): Promise<T> {
  const real = globalThis.crypto;
  const bare = { getRandomValues: real.getRandomValues.bind(real) };
  Object.defineProperty(globalThis, "crypto", { value: bare, configurable: true });
  try {
    return await work();
  } finally {
    Object.defineProperty(globalThis, "crypto", { value: real, configurable: true });
  }
}

test("a channel list gets the same key over plain http", async () => {
  const first = "tv.example.test\nsomeone";
  const http = await overPlainHttp(() => playlistKey(first));
  assert.match(http, /^[0-9a-f]{24}$/);
  const { webcrypto } = await import("node:crypto");
  const text = new TextEncoder();
  const base = await webcrypto.subtle.importKey("raw", text.encode(first), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await webcrypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: text.encode("harbor-playlist-1"), iterations: 100_000 },
    base,
    96,
  );
  assert.equal(http, Buffer.from(bits).toString("hex"));
});

test("preparing the keys of saved channel lists does not fail over plain http", async () => {
  const lists = [
    { id: "a", name: "A", kind: "m3u", url: "http://other.example.test/list.m3u?username=someone" },
  ] as never;
  await overPlainHttp(() => preparePlaylistKeys(lists));
  assert.equal(playlistKeys(lists)?.size, 1);
});

test("a profile PIN opens over plain http, and a wrong one does not", async () => {
  const saved = await hashProfilePassword("2468");
  assert.equal(await overPlainHttp(() => verifyProfilePassword("2468", saved)), true);
  assert.equal(await overPlainHttp(() => verifyProfilePassword("1357", saved)), false);
});
