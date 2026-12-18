import type { MusicTrack } from "./types";

export const APPLE_MUSIC = "applemusic";
/** Sent by the native side when covers that were missing from a shelf have been copied over. */
export const APPLE_MUSIC_COVERS_EVENT = "music://apple-music-covers";

const ERROR_PREFIX = "music.appleMusic.";
const SETUP_ERRORS = ["permission", "missing", "notConnected"].map((key) => ERROR_PREFIX + key);

/** The Music app decodes these songs itself, so nothing that needs the audio can work on them. */
export function isAppleMusicTrack(track: Pick<MusicTrack, "connectorId"> | null | undefined) {
  return track?.connectorId === APPLE_MUSIC;
}

/** Native Apple Music failures are translation keys rather than sentences. */
export function isAppleMusicError(message: string | null | undefined): boolean {
  return message?.startsWith(ERROR_PREFIX) ?? false;
}

/** Failures every other song would hit too, so moving on to the next one cannot help. */
export function needsAppleMusicSetup(message: string | null | undefined): boolean {
  return SETUP_ERRORS.includes(message ?? "");
}
