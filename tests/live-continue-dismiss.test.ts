import assert from "node:assert/strict";
import test from "node:test";
import {
  channelPlayCount,
  dismissRecentChannel,
  recentChannels,
  recordChannelPlay,
  topChannels,
} from "../src/lib/iptv/channel-stats.ts";

const channel = (id: string) => ({
  id: `src::${id}`,
  tvgId: null,
  name: id,
  logo: null,
  group: null,
  url: `https://example.test/${id}`,
  catchupSource: null,
  durationSec: null,
  attrs: {},
});
const recent = () => recentChannels(9).map((stat) => stat.name);

test("a removed channel leaves Continue watching, keeps its count, and returns when watched", () => {
  recordChannelPlay(channel("news"));
  recordChannelPlay(channel("sport"));
  assert.deepEqual(recent().sort(), ["news", "sport"]);
  dismissRecentChannel("src::news");
  assert.deepEqual(recent(), ["sport"]);
  assert.equal(channelPlayCount("src::news"), 1);
  assert.equal(topChannels(9).length, 2);
  recordChannelPlay(channel("news"));
  assert.ok(recent().includes("news"));
});
