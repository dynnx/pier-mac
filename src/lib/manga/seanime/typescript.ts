import { harborServer } from "@/lib/server/info";
import { PluginWorker } from "../plugins/worker-host";
import { stripTypes } from "./compose";

const TIMEOUT_MS = 30_000;

/** An extension's TypeScript as plain JavaScript. The extension's code is only read here, not run. */
export async function readTypeScript(code: string): Promise<string> {
  const { default: compiler } = await import("@/assets/manga-extensions/typescript.js?raw");
  return harborServer() ? inWorker(compiler, code) : stripTypes(compiler, code);
}

/** Harbor Server never lets this page turn text into code, so there the compiler starts in the
 *  worker that add-ons run in, which has no network and nothing of the page. */
async function inWorker(compiler: string, code: string): Promise<string> {
  const worker = new PluginWorker(
    {
      id: "typescript",
      name: "TypeScript",
      version: "",
      lang: "en",
      nsfw: false,
      repoUrl: "",
      source: `var scope = {};
Function("globalThis", ${JSON.stringify(compiler)})(scope);
harbor.register({ id: "typescript", name: "TypeScript", strip: scope.__harborStripTypes });`,
      hash: "",
      enabled: true,
      hasTags: false,
    },
    { denyHttp: true, readyTimeoutMs: TIMEOUT_MS },
  );
  try {
    return String(await worker.call("strip", [code], TIMEOUT_MS));
  } finally {
    worker.dispose();
  }
}
