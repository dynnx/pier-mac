// A browser plays no sound in a page nobody has clicked yet. When an iPhone starts a video there,
// the page asks for that one click instead of playing silently or stopping by itself.
import { harborServer } from "./info";

let held: HTMLVideoElement | null = null;
const listeners = new Set<() => void>();

function hold(video: HTMLVideoElement | null): void {
  if (held === video) return;
  held = video;
  listeners.forEach((fn) => fn());
}

export const heldVideo = () => held;
export function subscribeHeldVideo(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** True when the video has to wait for a click, and the page now asks for it. */
export function waitsForClick(error: unknown, video: HTMLVideoElement): boolean {
  if (!harborServer() || (error as Error | null)?.name !== "NotAllowedError") return false;
  if (navigator.userActivation?.hasBeenActive) return false;
  const free = () => {
    for (const sign of ["playing", "emptied", "error"]) video.removeEventListener(sign, free);
    if (held === video) hold(null);
  };
  for (const sign of ["playing", "emptied", "error"]) video.addEventListener(sign, free);
  hold(video);
  return true;
}
