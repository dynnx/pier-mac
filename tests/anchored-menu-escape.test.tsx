import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";

const dom = new JSDOM('<div id="root"></div>', {
  url: "https://fixture.invalid",
  pretendToBeVisual: true,
});
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  Element: dom.window.Element,
  Node: dom.window.Node,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
  HTMLSelectElement: dom.window.HTMLSelectElement,
  HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
  KeyboardEvent: dom.window.KeyboardEvent,
  getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
  requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
  cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  IS_REACT_ACT_ENVIRONMENT: true,
});

// Load after the DOM globals exist; the navigation module touches them on import.
const { useKeyboardNavigation } = await import("../src/lib/keyboard-navigation.ts");
const { AnchoredMenu } = await import("../src/components/anchored-menu.tsx");
const { useEscape } = await import("../src/components/modal-shell.tsx");

function pressEscape() {
  act(() => {
    document.body.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
  });
}

for (const appKeys of [true, false]) {
  test(`Escape closes an open menu once, then the dialog under it (app keys ${appKeys ? "on" : "off"})`, async () => {
    const calls = { menu: 0, dialog: 0, page: 0 };

    function Page() {
      const anchor = React.useRef<HTMLButtonElement>(null);
      const [open, setOpen] = React.useState(true);
      useKeyboardNavigation({
        enabled: appKeys,
        wrap: false,
        onBack: () => {
          calls.page++;
          return true;
        },
      });
      useEscape(() => calls.dialog++);
      return (
        <>
          <button ref={anchor}>More</button>
          <AnchoredMenu
            anchorRef={anchor}
            open={open}
            onClose={() => {
              calls.menu++;
              setOpen(false);
            }}
          >
            <button>Row</button>
          </AnchoredMenu>
        </>
      );
    }

    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<Page />));
    try {
      pressEscape();
      assert.deepEqual(calls, { menu: 1, dialog: 0, page: 0 });
      assert.equal(document.querySelector("[data-popover-menu]"), null);
      pressEscape();
      assert.equal(calls.menu, 1);
      assert.equal(calls.dialog, 1, "the next press reaches what was under the menu");
    } finally {
      await act(async () => root.unmount());
    }
  });
}
