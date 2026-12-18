import type { ServerSocket } from "./socket";

/** The dev server's way of reaching another site, which parts of the app ask for by name. */
const DEV_PATH = /^\/api-proxy\/([a-z0-9.-]+)(\/.*)?$/i;
/** Sits behind a check that refuses servers but lets a browser at home through. */
const ASK_DIRECTLY = new Set(["torrentio.strem.fun"]);

function elsewhere(input: string): URL | null {
  let url: URL;
  try {
    url = new URL(input, location.href);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.origin !== location.origin) return url;
  const dev = DEV_PATH.exec(url.pathname);
  return dev ? new URL(`https://${dev[1]}${dev[2] ?? "/"}${url.search}`) : null;
}

function headersFor(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, name) => {
    if (name === "x-harbor-auth") out.authorization = value;
    else if (!name.startsWith("x-harbor")) out[name] = value;
  });
  return out;
}

/**
 * Sends the app's calls to other sites through the server, and leaves its own files alone.
 * With `once`, a call that got no answer is never repeated.
 */
export function serverFetch(native: typeof fetch, socket: ServerSocket, once = false): typeof fetch {
  return async (input, init) => {
    const asked = input instanceof Request ? input : null;
    const url = elsewhere(asked ? asked.url : String(input));
    if (!url) return native(input, init);
    const method = (init?.method ?? asked?.method ?? "GET").toUpperCase();
    const signal = init?.signal ?? asked?.signal;
    if (ASK_DIRECTLY.has(url.hostname) && method === "GET") {
      try {
        const answer = await native(url, { signal });
        if (answer.ok) return answer;
      } catch (error) {
        if (signal?.aborted) throw error;
      }
    }
    const headers = new Headers(init?.headers ?? asked?.headers);
    let body = new Uint8Array();
    if (method !== "GET" && method !== "HEAD" && (init?.body ?? asked?.body)) {
      // Response knows how to write every kind of body down, and which type to call it.
      const written = init?.body ? new Response(init.body) : asked!.clone();
      const type = written.headers.get("content-type");
      if (type && !headers.has("content-type")) headers.set("content-type", type);
      body = new Uint8Array(await written.arrayBuffer());
    }
    return socket.fetch({
      url: url.href,
      method,
      headers: headersFor(headers),
      body,
      redirect: init?.redirect ?? asked?.redirect ?? "follow",
      signal,
      once,
    });
  };
}
