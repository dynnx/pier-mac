import { fetchManifestAt } from "@/lib/addon-store";
import { assertSafeUrl } from "@/lib/manga/plugins/host-http";
import { detectRepoKind } from "@/lib/plugins";
import { safeFetch } from "@/lib/safe-fetch";
import { coversOfPlugin, type LinkFound } from "./link-kind";
import { readAddonLink, type LinkFetch } from "./read-link";

const network: LinkFetch = {
  manifest: fetchManifestAt,
  json: async (url) => {
    const answer = await safeFetch(assertSafeUrl(url), {
      signal: AbortSignal.timeout(20_000),
    });
    if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
    const body = await answer.text();
    try {
      return JSON.parse(body.replace(/^\uFEFF/, ""));
    } catch {
      return undefined;
    }
  },
};

/** Reads a pasted link over the network. */
export async function lookUpAddonLink(raw: string): Promise<LinkFound> {
  const found = await readAddonLink(raw, network);
  if (found.goesTo !== "ask") return found;
  const { kind } = await detectRepoKind(found.url);
  return { ...found, goesTo: kind, covers: coversOfPlugin(kind, "harbor") };
}
