import { pageHeadersFor } from "@/lib/manga/plugins/adapter";
import { hasPageWork } from "@/lib/manga/plugins/page-work";
import {
  isSuwayomiServerUrl,
  serverImageRequest,
  suwayomiAuthFor,
} from "@/lib/manga/sources/suwayomi/auth-registry";
import type { AddonFetch } from "./info";

export type ServerImage = {
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  bytes: Uint8Array<ArrayBuffer>;
};

export type ServerImages = {
  wants: (url: string) => boolean;
  fetch: (
    url: string,
    timeoutMs: number,
    limit: number,
    extra?: Record<string, string>,
  ) => Promise<ServerImage>;
};

/**
 * Two kinds of picture can't be an ordinary <img>. One from an add-on's site may need headers, or
 * come in pieces the add-on puts together: it goes the way of the add-on's other calls.
 *
 * A picture on one of the person's own servers needs a sign-in, and an <img> can't send one. In the
 * server version it is asked for like any other call, so the sign-in never becomes part of an address.
 * `send` is kept from the start: the flipbook puts its own fetch in front of it, and that one asks here.
 */
export function serverImages(send: typeof fetch, addon: AddonFetch): ServerImages {
  const own = (url: string) => suwayomiAuthFor(url) !== undefined;
  return {
    wants: (url) => own(url) || pageHeadersFor(url) !== undefined || hasPageWork(url),
    fetch: async (url, timeoutMs, limit, extra) => {
      if (own(url) || isSuwayomiServerUrl(url))
        return fetchServerImage(send, url, timeoutMs, limit, extra);
      return addon({ url, headers: withHeaders(extra, pageHeadersFor(url)), timeoutMs, limit });
    },
  };
}

/** The same name in another case is the same header, and the source's own value wins. */
function withHeaders(...sets: (Record<string, string> | undefined)[]): Record<string, string> {
  const out = new Map<string, [string, string]>();
  for (const set of sets)
    for (const [name, value] of Object.entries(set ?? {}))
      out.set(name.toLowerCase(), [name, value]);
  return Object.fromEntries(out.values());
}

async function fetchServerImage(
  send: typeof fetch,
  url: string,
  timeoutMs: number,
  limit: number,
  extra: Record<string, string> = {},
): Promise<ServerImage> {
  const asked = serverImageRequest(url);
  const stop = new AbortController();
  const timer = setTimeout(
    () => stop.abort(new DOMException("The picture took too long.", "TimeoutError")),
    timeoutMs,
  );
  try {
    const answer = await send(asked.url, {
      headers: { ...extra, ...asked.headers },
      signal: stop.signal,
    });
    const parts: Uint8Array[] = [];
    let size = 0;
    const reader = answer.body?.getReader();
    while (reader) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        void reader.cancel();
        throw new Error("response size limit exceeded");
      }
      parts.push(value);
    }
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
      bytes.set(part, at);
      at += part.length;
    }
    return {
      status: answer.status,
      ok: answer.ok,
      headers: Object.fromEntries(answer.headers),
      bytes,
    };
  } finally {
    clearTimeout(timer);
  }
}
