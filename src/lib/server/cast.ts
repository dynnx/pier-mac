// Casting in the server version. The server finds the televisions and talks to them; this page only
// says which one, which video and where to start.
import type { CastDeviceInfo, CastStatus, CastSubInfo, CastVolume } from "@/lib/cast";
import { callServer } from "./info";
import { streamNeeds } from "./streams";

export type ServerCastDevice = CastDeviceInfo & {
  /** Typed in by someone, so it can be taken off the list again. */
  added?: boolean;
};

export type ServerCastList = {
  devices: ServerCastDevice[];
  /** The server looked around the home. Off when its owner turned that off. */
  searched: boolean;
  /** The server runs in Docker, where a search often finds nothing. */
  container: boolean;
};

export type CastCue = { start: number; end: number; text: string };

/** The lines of a subtitle the player has, by the address the player knows it by. */
type CueSource = (url: string) => Promise<CastCue[]>;
let cueSource: CueSource | null = null;

export function provideCastCues(source: CueSource): () => void {
  cueSource = source;
  return () => {
    if (cueSource === source) cueSource = null;
  };
}

let list: ServerCastList = { devices: [], searched: true, container: false };
export const lastServerCastList = (): ServerCastList => list;

export async function serverCastDevices(): Promise<ServerCastDevice[]> {
  list = await callServer<ServerCastList>("/api/cast/devices");
  return list.devices;
}

export async function addCastScreen(address: string): Promise<void> {
  await callServer("/api/cast/add", { address });
}

export async function removeCastScreen(id: string): Promise<void> {
  await callServer("/api/cast/remove", { id });
}

export async function serverCastLoad(opts: {
  deviceId?: string;
  url: string;
  headers?: Record<string, string>;
  title?: string;
  poster?: string;
  startTimeSec?: number;
  live?: boolean;
  audioTrackOrdinal?: number;
  subtitle?: CastSubInfo | null;
}): Promise<{ stream: string; summary: null; note?: string }> {
  const needs = streamNeeds(opts.url);
  const sub = opts.subtitle && !opts.subtitle.off ? opts.subtitle : null;
  let cues: CastCue[] | undefined;
  let note: string | undefined;
  if (sub?.kind === "external" && sub.url) {
    cues = await cueSource?.(sub.url).catch(() => undefined);
    if (!cues?.length) {
      cues = undefined;
      note = "The TV plays without subtitles: that subtitle could not be read.";
    }
  }
  const answer = await callServer<{ stream: string; subtitles?: "ok" | "missing" }>(
    "/api/cast/load",
    {
      device: opts.deviceId,
      url: opts.url,
      headers: opts.headers ?? needs?.headers,
      audio: needs?.audio,
      addon: needs?.addon,
      live: opts.live === true,
      title: opts.title,
      poster: opts.poster,
      at: opts.startTimeSec ?? 0,
      audioTrack: opts.audioTrackOrdinal,
      subtitleTrack: sub?.kind === "embedded" ? sub.src_index : undefined,
      cues,
      subtitleName: sub?.name,
    },
  );
  if (answer.subtitles === "missing") {
    note = "This kind of TV can't show the subtitles inside a file. Add a subtitle from a site instead.";
  }
  return { stream: answer.stream, summary: null, note };
}

const say = async (what: string, body: object = {}): Promise<void> => {
  await callServer(`/api/cast/${what}`, body);
};

export const serverCastPlay = () => say("play");
export const serverCastPause = () => say("pause");
export const serverCastStop = () => say("stop");
export const serverCastSeek = (at: number) => say("seek", { at });

export const serverCastVolume = (level?: number, muted?: boolean) =>
  callServer<CastVolume>("/api/cast/volume", { level, muted });

export const serverCastStatus = async (): Promise<CastStatus | null> =>
  (await callServer<{ status: CastStatus | null }>("/api/cast/status")).status;

/** Other Pier apps on the Wi-Fi, found by the server. */
export const serverHarbors = () =>
  callServer<{ name: string; harbors: unknown }>("/api/cast/harbors");

export const askServerHarbor = (
  message: { host: string; port: number; method: string; path: string; token: string; body: string },
) => callServer<{ status: number; body: string }>("/api/cast/harbors/ask", message);
