import { Button } from "@/components/studio";
import { TogetherRelayBanner } from "@/components/together-relay-banner";
import { useT } from "@/lib/i18n";
import { useTogether } from "@/lib/together/provider";
import { TogetherListen } from "./together-listen";
import { TogetherRoom } from "./together-room";
import { TogetherStart } from "./together-start";

/**
 * Watch Together in the Studio look. Outside a room: start one, or type a friend's code or link.
 * In a room: its code and link, who is here and the chat. Everything else waits under "Room
 * options" and "Advanced".
 */
export function StudioTogetherPanel({ modal = false }: { modal?: boolean }) {
  const { snapshot, leaveSession, clientId } = useTogether();
  const t = useT();
  const room = snapshot.state === "joined" ? snapshot.room : null;
  const others = snapshot.participants.length - 1;
  const opened = snapshot.hostClientId === clientId && others < 1;

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label={t("Watch together")}
      className={`${modal ? "" : "studio-anim-pop"} flex max-h-[min(720px,calc(100vh-96px))] w-[380px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[var(--studio-radius-lg)] border border-edge bg-surface shadow-[var(--studio-shadow-pop)]`}
    >
      <header className="flex items-center justify-between gap-3 px-5 pb-3 pt-4">
        <h2 className="truncate text-[17px] font-semibold leading-6 text-ink">
          {t("Watch together")}
        </h2>
        {room && (
          <span role="status" className="shrink-0 text-[15px] font-medium text-success">
            {opened ? t("Room open") : t("Joined")}
          </span>
        )}
      </header>

      <div className="px-5 empty:hidden">
        <TogetherRelayBanner />
      </div>

      <div
        key={room ?? "start"}
        className="studio-anim-fade-in flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pb-5 pt-1 [scrollbar-width:thin]"
      >
        {room ? <TogetherRoom room={room} /> : <TogetherStart />}
        <TogetherListen />
      </div>

      {room && (
        <footer className="flex justify-end border-t border-edge-soft px-5 py-3">
          <Button
            variant="ghost"
            onClick={leaveSession}
            className="-me-3 text-[14px] text-danger hover:text-danger"
          >
            {t("Leave room")}
          </Button>
        </footer>
      )}
    </section>
  );
}
