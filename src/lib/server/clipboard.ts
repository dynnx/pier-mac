import { copyBySelecting } from "@/lib/clipboard-text";

/**
 * Browsers leave `navigator.clipboard` out of pages opened over plain http, which is how most
 * people open their server. This puts back the copying, so every copy button works. Reading what
 * was copied is not possible there, so that says no, as it does when a browser does not allow it.
 */
export function clipboardForHttp(): void {
  if (navigator.clipboard) return;
  const no = () => new DOMException("Not possible on a page without https.", "NotAllowedError");
  const clipboard = {
    writeText: async (text: string) => {
      if (!copyBySelecting(String(text))) throw no();
    },
    readText: async () => {
      throw no();
    },
  };
  Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });
}
