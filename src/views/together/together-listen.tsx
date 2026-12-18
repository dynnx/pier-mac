import { Button } from "@/components/studio";
import { ListenTogetherCta } from "@/components/together-modal/listen-together-cta";
import { useInstallFeatures } from "@/lib/features/install";
import { useT } from "@/lib/i18n";
import { useListenTogether } from "@/lib/listen-together/provider";

/** Listening rooms are their own thing: one line until one is open. */
export function TogetherListen() {
  const listen = useListenTogether();
  const musicEnabled = useInstallFeatures().music;
  const t = useT();
  if (!musicEnabled) return null;
  const canStart = listen.relayReady && !listen.watchingBlocks;
  return (
    <>
      {canStart && !listen.room && (
        <div className="flex items-center justify-between gap-3 border-t border-edge-soft pt-3">
          <span className="text-[15px] text-ink">{t("Listen together")}</span>
          <Button
            size="sm"
            className="text-[13px]"
            loading={listen.busy}
            aria-label={t("Play music in sync with friends")}
            onClick={listen.start}
          >
            {t("Start")}
          </Button>
        </div>
      )}
      {canStart && listen.room && (
        <ListenTogetherCta
          room={listen.room}
          listeners={listen.listeners}
          nowPlaying={listen.nowPlaying}
          artwork={listen.nowPlaying?.artwork ?? null}
          busy={listen.busy}
          onStart={listen.start}
          onLeave={listen.leave}
          isHost={listen.isHost}
          allowGuestQueue={listen.allowGuestQueue}
          onGuestQueueChange={listen.setGuestQueueAllowed}
        />
      )}
      {listen.isHost && listen.suggestions.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-[13px] font-medium text-ink-muted">{t("Song suggestions")}</h3>
          <ul className="flex max-h-48 flex-col gap-2 overflow-auto">
            {listen.suggestions.map((s) => (
              <li key={s.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] text-ink">
                    {s.track.title} · {s.track.artist}
                  </p>
                  <p className="truncate text-[13px] text-ink-muted">
                    {t("Suggested by {name}", { name: s.name })}
                  </p>
                </div>
                <Button
                  size="sm"
                  className="text-[13px]"
                  onClick={() => listen.reviewSuggestion(s.id, true)}
                >
                  {t("Add to queue")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-[13px]"
                  onClick={() => listen.reviewSuggestion(s.id, false)}
                >
                  {t("Dismiss")}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
