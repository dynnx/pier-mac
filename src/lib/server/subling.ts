import { detectByText } from "@/lib/subling/detect";
import type { EmbeddedCue, FetchReply, FetchRequest, MediaSource } from "@/lib/subling/native";
import { callServer, harborServer } from "./info";

/** What Subling asks of the Mac (lib/subling/native.ts), done by the server and this browser. */

const NEAR_SEC = 0.6;
const running = new Map<string, AbortController>();

const toBytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}

/** The way add-ons use: signed in, over the page's own connection, public addresses only. */
async function fetchOutside({ id, url, method, headers, body, redirect }: FetchRequest): Promise<FetchReply> {
  const send = harborServer()?.addonFetch;
  if (!send) throw new Error("The server can't be reached.");
  const stop = new AbortController();
  running.set(id, stop);
  try {
    const answer = await send({
      url,
      method,
      headers: { "user-agent": navigator.userAgent, ...headers },
      body: body ? toBytes(body) : null,
      redirect: redirect as RequestRedirect | undefined,
      timeoutMs: 60_000,
      limit: 32 * 1024 * 1024,
      signal: stop.signal,
    });
    const { "set-cookie": _cookies, ...shown } = answer.headers;
    return {
      status: answer.status,
      statusText: "",
      headers: Object.entries(shown),
      url: answer.url,
      redirected: answer.url !== url,
      body: toBase64(answer.bytes),
    };
  } finally {
    running.delete(id);
  }
}

/** The picture on screen, when it is the one that is asked for. */
function pictureOnScreen(time: number, maxW: number): string | null {
  const shown = [...document.querySelectorAll("video")].find(
    (v) => v.readyState >= 2 && v.videoWidth > 0 && Math.abs(v.currentTime - time) < NEAR_SEC,
  );
  if (!shown) return null;
  const scale = Math.min(1, maxW / shown.videoWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(shown.videoWidth * scale);
  canvas.height = Math.round(shown.videoHeight * scale);
  try {
    canvas.getContext("2d")?.drawImage(shown, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85).split(",")[1] || null;
  } catch {
    return null;
  }
}

export const serverSubling = {
  fetch: fetchOutside,
  abort: (id: string) => running.get(id)?.abort(),
  detect: detectByText,
  async frame({ url }: MediaSource, time: number, maxW: number): Promise<string> {
    const near = pictureOnScreen(time, maxW);
    if (near) return near;
    return (await callServer<{ data: string }>("/api/subling/frame", { url, time, maxW })).data;
  },
  async audio({ url }: MediaSource, start: number, end: number, track: number): Promise<string> {
    return (await callServer<{ data: string }>("/api/subling/audio", { url, start, end, track })).data;
  },
  async lines({ url }: MediaSource, track: number, from: number, length: number): Promise<EmbeddedCue[]> {
    return (await callServer<{ lines: EmbeddedCue[] }>("/api/subling/lines", { url, track, from, length })).lines;
  },
};
