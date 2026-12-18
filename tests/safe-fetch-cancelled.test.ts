import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

/** The real withDeadline, taken out of safe-fetch.ts so no app window is needed. */
function realWithDeadline() {
  const source = readFileSync("src/lib/safe-fetch.ts", "utf8");
  const ast = ts.createSourceFile("safe-fetch.ts", source, ts.ScriptTarget.Latest, true);
  const found = ast.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "withDeadline",
  );
  assert.ok(found);
  const code = ts.transpileModule(found.getText(ast), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return new Function("HARBOR_FETCH_DEADLINE_MS", `${code}; return withDeadline;`)(35_000) as (
    request: Promise<unknown>,
    signal?: AbortSignal,
    ms?: number,
  ) => Promise<unknown>;
}

test("a request that fails after its search was cancelled stays quiet", async () => {
  const leaked: unknown[] = [];
  const onLeak = (reason: unknown) => leaked.push(reason);
  process.on("unhandledRejection", onLeak);
  try {
    const request = new Promise((_, reject) =>
      setTimeout(() => reject("send: error sending request for url (https://example.com)"), 5),
    );
    await assert.rejects(realWithDeadline()(request, AbortSignal.abort()), { name: "AbortError" });
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.deepEqual(leaked, []);
  } finally {
    process.off("unhandledRejection", onLeak);
  }
});
