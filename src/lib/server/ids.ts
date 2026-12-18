import { uuidFromBytes } from "@/lib/uuid";

/**
 * Browsers leave `crypto.randomUUID` out of pages opened over plain http, which is how most people
 * open their server. The manga reader, and more, can't open without it.
 */
export function idsForHttp(): void {
  if (typeof crypto.randomUUID === "function") return;
  Object.defineProperty(crypto, "randomUUID", { value: uuidFromBytes, configurable: true });
}
