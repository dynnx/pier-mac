import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { heldVideo, subscribeHeldVideo } from "@/lib/server/click-to-start";
import { useT } from "@/lib/i18n";

/** Over the player in a browser, when a video can't start until somebody clicks. */
export function ClickToStart() {
  const t = useT();
  const video = useSyncExternalStore(subscribeHeldVideo, heldVideo, heldVideo);

  useEffect(() => {
    if (!video) return;
    // The player can close without a word while this waits.
    const id = window.setInterval(() => {
      if (!video.isConnected) video.dispatchEvent(new Event("emptied"));
    }, 500);
    return () => window.clearInterval(id);
  }, [video]);

  if (!video) return null;
  return createPortal(
    <button
      type="button"
      onClick={() => {
        video.muted = false;
        void video.play().catch(() => {});
      }}
      className="fixed inset-0 z-[1400] flex cursor-pointer flex-col items-center justify-center gap-2 bg-canvas/70 px-6 text-center text-ink"
    >
      <span className="text-[clamp(26px,4vh,44px)] font-semibold">{t("Click to start")}</span>
      <span className="text-[clamp(14px,1.9vh,20px)] text-ink-muted">
        {t("Your browser needs one click before it may play sound.")}
      </span>
    </button>,
    document.body,
  );
}
