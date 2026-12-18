// What a stream needs besides its address. The installed app has a relay of its own for this; here
// the server fetches every stream, so the player hands these on together with the address.
export type StreamNeeds = {
  headers?: Record<string, string>;
  /** Sound that comes from an address of its own. */
  audio?: { url: string; headers: Record<string, string> };
  /** From an add-on: the server only looks for it on public addresses. */
  addon?: boolean;
};

const MAX = 3_000;
const needs = new Map<string, StreamNeeds>();

export function noteStream(url: string, more: StreamNeeds): void {
  const known = { ...needs.get(url), ...more };
  needs.delete(url);
  needs.set(url, known);
  if (needs.size > MAX) needs.delete(needs.keys().next().value!);
}

export const streamNeeds = (url: string): StreamNeeds | undefined => needs.get(url);
