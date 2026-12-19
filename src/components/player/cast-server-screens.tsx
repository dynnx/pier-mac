import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { addCastScreen, lastServerCastList, removeCastScreen } from "@/lib/server/cast";

/** What the cast menu knows while it is open. */
export type CastScreensState = { found: number; loading: boolean; rescan: () => void };

/**
 * Under the list of screens in the server version: why it may be empty, and a field for a TV the
 * server can't find by itself.
 */
export function CastServerScreens({ found, loading, rescan }: CastScreensState) {
  const t = useT();
  const { searched, container, devices } = lastServerCastList();
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const added = devices.filter((device) => device.added);

  const change = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
      rescan();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={t("Add a screen")} className="mt-1 flex flex-col gap-2 px-1 pt-1">
      {!loading && found === 0 && (
        <p role="status" className="text-[12px] leading-snug text-ink-muted">
          {!searched
            ? t("Searching is turned off on this server. Add a screen by its address below.")
            : container
              ? t(
                  "No screens found. Pier Server runs in Docker, which often can't search your Wi-Fi. Add the TV by its address below.",
                )
              : t(
                  "No screens found. Turn the TV on and check it is on the same network as Pier Server, or add it by its address below.",
                )}
        </p>
      )}
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const typed = address.trim();
          if (typed && !busy) {
            void change(async () => {
              await addCastScreen(typed);
              setAddress("");
            });
          }
        }}
      >
        <input
          dir="ltr"
          value={address}
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          aria-label={t("TV address, like 192.168.1.20")}
          placeholder={t("TV address, like 192.168.1.20")}
          onChange={(event) => setAddress(event.target.value)}
          className="h-8 min-w-0 flex-1 rounded-md border border-edge-soft bg-canvas/60 px-2.5 text-[12px] text-ink outline-none placeholder:text-ink-subtle hover:border-edge focus-visible:ring-2 focus-visible:ring-accent"
        />
        <button
          type="submit"
          disabled={busy || !address.trim()}
          className="flex h-8 items-center gap-1.5 rounded-md border border-edge-soft px-3 text-[11.5px] font-semibold text-ink transition-colors hover:border-edge disabled:opacity-40"
        >
          {busy && <Loader2 size={12} className="animate-spin" />}
          {t("Add")}
        </button>
      </form>
      <p className="text-[11px] leading-snug text-ink-subtle">
        {t("The address is in the TV's network settings.")}
      </p>
      {problem && (
        <p role="alert" className="text-[12px] leading-snug text-rose-200">
          {t(problem)}
        </p>
      )}
      {!loading &&
        added.map((device) => (
          <div key={device.id} className="flex items-center gap-2 text-[11.5px] text-ink-subtle">
            <span className="min-w-0 flex-1 truncate">
              {t("Added by address: {name}", { name: device.name })}
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void change(() => removeCastScreen(device.id))}
              className="rounded-md px-2 py-1 font-medium transition-colors hover:bg-raised hover:text-ink disabled:opacity-40"
            >
              {t("Remove")}
            </button>
          </div>
        ))}
    </section>
  );
}
