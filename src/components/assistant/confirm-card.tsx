import { ArrowUpRight, CircleCheck, CircleX, Download, LoaderCircle } from "lucide-react";
import { Button } from "@/components/studio";
import { gatherContext } from "@/lib/auto-download/context";
import { resolveBestDownload } from "@/lib/auto-download/resolve";
import { meta as fetchMeta, type Meta } from "@/lib/cinemeta";
import { enqueueDownload } from "@/lib/download/downloads-store";
import { useT } from "@/lib/i18n";
import type { PlayEpisode } from "@/lib/view";
import { updateMessage, type DownloadAction } from "./chat-store";

const RESOLVE_TIMEOUT_MS = 60_000;

function withTimeout<T>(p: Promise<T>, ms: number, controller: AbortController): Promise<T> {
  const timer = window.setTimeout(() => controller.abort(), ms);
  return p.finally(() => window.clearTimeout(timer));
}

/**
 * The confirmation card for a download the assistant prepared. Nothing is looked up or started
 * until the user presses Confirm: then Harbor picks the best source from the user's own add-ons
 * and debrid services, the same way automatic downloads do, and adds it to Downloads.
 */
export function ConfirmCard({
  chatId,
  messageId,
  action,
  onOpenTitle,
  onOpenDownloads,
  onChooseSource,
}: {
  chatId: string;
  messageId: string;
  action: DownloadAction;
  onOpenTitle: (meta: Meta) => void;
  onOpenDownloads: () => void;
  onChooseSource: (meta: Meta, episode?: PlayEpisode) => void;
}) {
  const t = useT();
  const { title } = action;
  const episode: PlayEpisode | undefined =
    action.season != null && action.episode != null
      ? { season: action.season, episode: action.episode }
      : undefined;
  const baseMeta: Meta = { id: title.id, type: title.type, name: title.name, poster: title.poster };

  const setState = (state: DownloadAction["state"], error?: string) =>
    updateMessage(chatId, messageId, (m) =>
      m.action?.id === action.id ? { ...m, action: { ...m.action, state, error } } : m,
    );

  const confirm = async () => {
    setState("working");
    const controller = new AbortController();
    try {
      const full = (await fetchMeta(title.type, title.id).catch(() => null)) ?? baseMeta;
      const ctx = await gatherContext();
      const pick = await withTimeout(
        resolveBestDownload(full, episode, {
          allowP2p: false,
          maxHeight: null,
          imdbId: title.id.startsWith("tt") ? title.id : null,
          debrids: ctx.debrids,
          addons: ctx.addons,
          signal: controller.signal,
        }),
        RESOLVE_TIMEOUT_MS,
        controller,
      );
      if (!pick) {
        setState("failed", "no-source");
        return;
      }
      await enqueueDownload({
        meta: full,
        episode,
        streamLabel: pick.label,
        url: pick.url,
        headers: pick.headers ?? null,
      });
      setState("started");
    } catch {
      setState("failed", controller.signal.aborted ? "no-source" : "start");
    }
  };

  const kind = title.type === "series" ? t("Series") : t("Movie");
  const sub = [
    title.year,
    kind,
    episode ? t("Season {s}, episode {e}", { s: episode.season, e: episode.episode }) : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="studio-anim-fade-up overflow-hidden rounded-[var(--studio-radius-lg)] border border-edge bg-surface">
      <div className="flex items-center justify-between gap-3 px-4 pt-3.5">
        <div className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-ink">
          <Download size={14} strokeWidth={2} className="shrink-0 text-ink-muted" />
          <span className="truncate">{t("Download {title}", { title: title.name })}</span>
        </div>
        <button
          type="button"
          onClick={() => onOpenTitle(baseMeta)}
          className="inline-flex shrink-0 items-center gap-0.5 rounded-[var(--studio-radius-xs)] text-[12.5px] text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
        >
          {t("Open")}
          <ArrowUpRight size={13} strokeWidth={2} />
        </button>
      </div>
      <div className="flex gap-3 px-4 pt-3">
        <div className="h-[72px] w-12 shrink-0 overflow-hidden rounded-[var(--studio-radius-sm)] bg-elevated">
          {title.poster && (
            <img src={title.poster} alt="" className="h-full w-full object-cover" loading="lazy" />
          )}
        </div>
        <div className="flex min-w-0 flex-col justify-center">
          <div className="truncate text-[13.5px] font-medium text-ink">{title.name}</div>
          <div className="truncate text-[12px] text-ink-muted">{sub}</div>
        </div>
      </div>
      <dl className="mx-4 mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-[var(--studio-radius-md)] bg-elevated/60 px-3 py-2.5 text-[12.5px]">
        <dt className="text-ink-subtle">{t("Source")}</dt>
        <dd className="min-w-0 truncate text-end text-ink-muted">
          {t("Best match from your add-ons")}
        </dd>
        <dt className="text-ink-subtle">{t("Saves to")}</dt>
        <dd className="min-w-0 truncate text-end text-ink-muted">{t("Harbor downloads")}</dd>
      </dl>
      <div className="flex min-h-[52px] items-center gap-2 px-4 py-3">
        {action.state === "pending" && (
          <>
            <Button variant="primary" size="sm" onClick={() => void confirm()}>
              {t("Confirm")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setState("dismissed")}>
              {t("Not now")}
            </Button>
          </>
        )}
        {action.state === "working" && (
          <span className="flex items-center gap-2 text-[12.5px] text-ink-muted">
            <LoaderCircle
              size={14}
              strokeWidth={2}
              className="animate-spin motion-reduce:animate-none"
            />
            <span className="ai-text-shimmer">{t("Finding the best source…")}</span>
          </span>
        )}
        {action.state === "started" && (
          <>
            <span className="studio-anim-fade-in flex items-center gap-1.5 text-[12.5px] text-ink">
              <CircleCheck size={14} strokeWidth={2} />
              {t("Download started")}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="ms-auto"
              iconEnd={<ArrowUpRight size={13} strokeWidth={2} />}
              onClick={onOpenDownloads}
            >
              {t("Downloads")}
            </Button>
          </>
        )}
        {action.state === "dismissed" && (
          <span className="text-[12.5px] text-ink-subtle">{t("Not started.")}</span>
        )}
        {action.state === "failed" && (
          <>
            <span className="studio-anim-fade-in flex min-w-0 items-center gap-1.5 text-[12.5px] text-danger">
              <CircleX size={14} strokeWidth={2} className="shrink-0" />
              <span className="truncate">
                {action.error === "no-source"
                  ? t("No direct source found.")
                  : t("The download could not start.")}
              </span>
            </span>
            <Button
              variant="secondary"
              size="sm"
              className="ms-auto"
              onClick={() => onChooseSource(baseMeta, episode)}
            >
              {t("Choose a source")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
