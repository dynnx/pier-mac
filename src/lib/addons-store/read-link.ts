import { parseAddonUrl } from "@/lib/addon-store";
import { soraLinkTarget } from "@/lib/addon-formats/sora";
import { isLocalNetworkUrl } from "@/lib/local-network";
import { normalizeRepoUrl } from "@/lib/streams/plugins/manifest";
import { cleanLink } from "@/lib/addon-formats/grayjay/config";
import { LinkError, readAddonJson, type LinkFound } from "./link-kind";

/** The two ways out to the network, handed in so that this can be tested without one. */
export type LinkFetch = {
  /** Public https addresses only. Rejects when there is no answer, and resolves to undefined when
   * the answer isn't JSON. */
  json: (url: string) => Promise<unknown>;
  /** A Stremio manifest, which may also be on this computer or the home network. */
  manifest: (url: string) => Promise<unknown>;
};

export type LinkPlan = {
  /** Only a Stremio add-on may sit at a plain http or home address. */
  only: "stremio" | "site" | null;
  addresses: string[];
};

/** Where to look for a pasted link, best guess first. */
export function planLink(raw: string): LinkPlan {
  const link = raw.trim().replace(/^[<"'(]+|[>"')]+$/g, "");
  if (!link) throw new LinkError("empty");
  if (/\s/.test(link)) throw new LinkError("bad-link");
  if (/^stremio:\/\//i.test(link)) {
    const read = parseAddonUrl(`https://${link.slice("stremio://".length)}`);
    if (read.kind === "error") throw new LinkError("bad-link");
    const url = isLocalNetworkUrl(read.url) ? read.url.replace(/^https:/, "http:") : read.url;
    return { only: "stremio", addresses: [url] };
  }
  if (/^grayjay:\/\//i.test(link)) {
    const url = cleanLink(link);
    if (!url) throw new LinkError("bad-link");
    return { only: "site", addresses: [url] };
  }
  const sora = soraLinkTarget(link);
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(sora ?? link)?.[1].toLowerCase();
  if (scheme && scheme !== "http" && scheme !== "https") throw new LinkError("app-link");
  const full = scheme ? (sora ?? link) : `https://${link}`;
  let address: URL;
  try {
    address = new URL(full);
  } catch {
    throw new LinkError("bad-link");
  }
  if (!address.hostname.includes(".") && !isLocalNetworkUrl(full)) throw new LinkError("bad-link");
  const stremio = parseAddonUrl(full);
  if (address.protocol === "http:" || isLocalNetworkUrl(full)) {
    if (stremio.kind === "error") throw new LinkError("bad-link");
    return { only: "stremio", addresses: [stremio.url] };
  }
  if (/\.json$/i.test(address.pathname)) return { only: null, addresses: [normalizeRepoUrl(full)] };
  const addresses = [...(stremio.kind === "ok" ? [stremio.url] : []), normalizeRepoUrl(full), full];
  return { only: null, addresses: [...new Set(addresses)] };
}

/** Reads a pasted link and says what it is. Nothing is added, saved or run. */
export async function readAddonLink(raw: string, get: LinkFetch): Promise<LinkFound> {
  const plan = planLink(raw);
  let problem = new LinkError("no-answer");
  for (const url of plan.addresses) {
    let json: unknown;
    try {
      json = await (plan.only === "stremio" ? get.manifest(url) : get.json(url));
    } catch {
      continue;
    }
    try {
      const found = readAddonJson(json, url);
      if (plan.only === "stremio" && found.goesTo !== "stremio") throw new LinkError("unknown");
      if (found.lists.length && found.family === "seanime") return await readLists(found, get);
      return found;
    } catch (error) {
      if (!(error instanceof LinkError)) throw error;
      problem = error;
      if (error.problem !== "unknown") break;
    }
  }
  throw problem;
}

const MOST_LISTS = 40;

/** A Seanime repository only names the manifests in it, so what they are for has to be read. */
async function readLists(found: LinkFound, get: LinkFetch): Promise<LinkFound> {
  const read = await Promise.all(
    found.lists.slice(0, MOST_LISTS).map(async (url) => {
      try {
        return readAddonJson(await get.json(url), url);
      } catch {
        return null;
      }
    }),
  );
  const good = read.filter((part): part is LinkFound => part?.family === "seanime");
  if (!good.length) throw new LinkError("cannot-run");
  return {
    ...found,
    covers: [...new Set(good.flatMap((part) => part.covers))],
    entries: good.flatMap((part) => part.entries),
  };
}
