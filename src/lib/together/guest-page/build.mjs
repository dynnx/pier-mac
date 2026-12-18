// Makes the guest page as one file: node src/lib/together/guest-page/build.mjs <folder>
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2];
if (!out) throw new Error("Say where the page goes.");

const result = await build({
  configFile: false,
  root: here,
  logLevel: "warn",
  resolve: { alias: { "@": path.resolve(here, "../../..") } },
  build: { write: false, modulePreload: false, target: "es2022" },
});
const files = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output);
const page = files.find((f) => f.fileName.endsWith(".html"));
const code = files.filter((f) => f.type === "chunk").map((f) => f.code);
const css = files.filter((f) => f.fileName.endsWith(".css")).map((f) => f.source);
if (code.length !== 1) throw new Error(`Expected one script, got ${code.length}.`);
const script = code[0].replaceAll("</script", "<\\/script");
const html = String(page.source)
  .replace(/<script[^>]*src=[^>]*><\/script>/, "")
  .replace(/<link[^>]*stylesheet[^>]*>/, "")
  .replace("</head>", () => (css.length ? `<style>${css.join("")}</style></head>` : "</head>"))
  .replace("</body>", () => `<script type="module">${script}</script></body>`);
await mkdir(out, { recursive: true });
await writeFile(path.join(out, "index.html"), html);
console.log(`${path.join(out, "index.html")} ${(html.length / 1024).toFixed(0)} KB`);
