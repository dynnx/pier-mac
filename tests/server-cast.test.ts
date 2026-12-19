import assert from "node:assert/strict";
import test, { afterEach, beforeEach } from "node:test";
import { castLoad, castStatus, discoverCastDevices } from "../src/lib/cast";
import { provideCastCues } from "../src/lib/server/cast";
import { noteStream } from "../src/lib/server/streams";

type Call = { path: string; body: Record<string, unknown> | null };
let calls: Call[] = [];
let answer: (path: string) => { status?: number; body: unknown } = () => ({ body: {} });
const before = globalThis.window;

beforeEach(() => {
  calls = [];
  const fetch = async (path: string, init?: RequestInit) => {
    calls.push({ path, body: init?.body ? JSON.parse(String(init.body)) : null });
    const { status = 200, body } = answer(path);
    return new Response(JSON.stringify(body), { status });
  };
  const server = { page: "p", version: "1", ffmpeg: true };
  (globalThis as { window?: unknown }).window = { __HARBOR_SERVER__: server, fetch };
});
afterEach(() => {
  (globalThis as { window?: unknown }).window = before;
});

const tv = { host: "192.168.1.20", port: 8009, deviceId: "chromecast:1" };

test("the server gets the device by its id, with what the stream needs", async () => {
  answer = () => ({ body: { stream: "direct", subtitles: "ok" } });
  const url = "https://example.com/film.mkv";
  noteStream(url, { headers: { referer: "https://example.com/" }, addon: true });
  const given = await castLoad({ ...tv, url, startTimeSec: 61, audioTrackOrdinal: 1 });
  assert.equal(given.ok, true);
  const [{ path, body }] = calls;
  assert.equal(path, "/api/cast/load");
  assert.equal(body?.device, "chromecast:1");
  assert.equal(body?.at, 61);
  assert.equal(body?.audioTrack, 1);
  assert.equal(body?.addon, true);
  assert.deepEqual(body?.headers, { referer: "https://example.com/" });
  assert.equal("host" in (body ?? {}), false);
});

test("an outside subtitle goes along as its lines, never as its address", async () => {
  answer = () => ({ body: { stream: "direct", subtitles: "ok" } });
  const cues = [{ start: 1, end: 2, text: "Hi" }];
  const stop = provideCastCues(async (url) => (url === "https://subs.example/a" ? cues : []));
  const subtitle = { kind: "external", url: "https://subs.example/a", off: false } as const;
  await castLoad({ ...tv, url: "https://example.com/a.mp4", subtitle });
  assert.deepEqual(calls[0].body?.cues, cues);
  assert.equal(JSON.stringify(calls[0].body).includes("subs.example"), false);
  const missing = await castLoad({
    ...tv,
    url: "https://example.com/a.mp4",
    subtitle: { ...subtitle, url: "https://subs.example/gone" },
  });
  assert.match(missing.info?.note ?? "", /without subtitles/);
  stop();
});

test("the server's own words reach the viewer, and a lost search is an empty list", async () => {
  answer = () => ({ status: 502, body: { error: "The TV did not answer." } });
  assert.deepEqual(await castLoad({ ...tv, url: "https://example.com/a.mp4" }), {
    ok: false,
    error: "The TV did not answer.",
  });
  assert.deepEqual(await discoverCastDevices(), []);
  answer = () => ({ body: { status: null } });
  assert.equal(await castStatus(), null);
});
