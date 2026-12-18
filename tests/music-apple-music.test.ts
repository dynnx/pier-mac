import assert from "node:assert/strict";
import test from "node:test";
import { needsAppleMusicSetup } from "../src/lib/music/apple-music";
import { musicProviderSearch, musicRecoveryKey, musicSourceName } from "../src/lib/music/recovery";
import { shouldResolvePreferredSource } from "../src/lib/music/source-version";
import type { MusicTrack } from "../src/lib/music/types";

const track: MusicTrack = {
  id: "applemusic:0123456789ABCDEF",
  connectorId: "applemusic",
  title: "Song",
  artist: "Artist",
  artwork: "",
  durationSeconds: 180,
  durationLabel: "3:00",
};

test("an Apple Music failure keeps its own explanation", () => {
  const error = "music.appleMusic.wontStart";
  assert.equal(musicRecoveryKey(error, track), error);
  assert.equal(musicSourceName(track), "Apple Music");
  assert.equal(musicProviderSearch(track), "https://music.apple.com/search?term=Song%20Artist");
});

test("an Apple Music song stays in Music instead of moving to the preferred service", () => {
  assert.equal(shouldResolvePreferredSource(track, "youtube", false, false), false);
  assert.equal(
    shouldResolvePreferredSource({ ...track, connectorId: "deezer" }, "youtube", false, false),
    true,
  );
});

test("only failures that would stop every song count as setup", () => {
  assert.equal(needsAppleMusicSetup("music.appleMusic.permission"), true);
  assert.equal(needsAppleMusicSetup("music.appleMusic.wontStart"), false);
  assert.equal(needsAppleMusicSetup(null), false);
});
