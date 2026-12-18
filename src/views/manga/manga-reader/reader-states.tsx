import { ChevronDown, ChevronRight, ChevronUp, Loader2, RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import type { MangaChapter } from "@/lib/manga/model";
import { findOtherCopies, sourceOfChapter, type ChapterCopy } from "@/lib/manga/other-copies";
import type { SourceFailure } from "@/lib/manga/source-failure";
import { sourceFailureLine } from "../source-words";

export function ReaderLoading() {
  const t = useT();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3">
      <Loader2 className="h-8 w-8 animate-spin text-ink-subtle" />
      <span className="text-[15px] text-ink-subtle">{t("Loading chapter...")}</span>
    </div>
  );
}

/**
 * A chapter that won't load, or is taking long: what is wrong, and the same chapter from
 * the other sources that have it.
 */
export function ReaderFailed({
  manga,
  chapter,
  why,
  waiting = false,
  onRetry,
  onExit,
  onPickCopy,
}: {
  manga: { id: string; title: string };
  chapter: MangaChapter;
  why?: SourceFailure;
  /** Still loading; it may yet open by itself. */
  waiting?: boolean;
  onRetry: () => void;
  onExit: () => void;
  /** Opens another source's copy. False where that one gave no pages either. */
  onPickCopy?: (copy: ChapterCopy) => Promise<boolean>;
}) {
  const t = useT();
  const [copies, setCopies] = useState<ChapterCopy[]>([]);
  const [looking, setLooking] = useState(!!onPickCopy);
  const [opening, setOpening] = useState("");
  const [dead, setDead] = useState<string[]>([]);
  const offered = !!onPickCopy;
  const { id, title } = manga;

  useEffect(() => {
    if (!offered) return;
    let alive = true;
    setCopies([]);
    setDead([]);
    setLooking(true);
    findOtherCopies({ id, title }, chapter, (copy) => {
      if (alive) setCopies((prev) => [...prev, copy]);
    })
      .catch(() => {})
      .finally(() => {
        if (alive) setLooking(false);
      });
    return () => {
      alive = false;
    };
  }, [offered, id, title, chapter]);

  const source = sourceOfChapter(chapter.id);
  const open = async (copy: ChapterCopy) => {
    if (!onPickCopy || opening) return;
    setOpening(copy.sourceId);
    const opened = await onPickCopy(copy).catch(() => false);
    if (!opened) {
      setDead((prev) => [...prev, copy.sourceId]);
      setOpening("");
    }
  };
  const button =
    "flex items-center gap-2 rounded-xl border border-edge px-5 py-2.5 text-[15px] font-medium text-ink transition-colors enabled:hover:bg-elevated disabled:opacity-50";

  return (
    <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="text-[17px] leading-relaxed text-ink">
        {source
          ? sourceFailureLine(t, source.name, waiting ? "slow" : why)
          : t("This chapter could not be loaded from this source.")}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        {waiting ? (
          <Loader2 className="my-2 h-6 w-6 animate-spin text-ink-subtle motion-reduce:animate-none" />
        ) : (
          <button
            type="button"
            onClick={onRetry}
            className="flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-[15px] font-semibold text-canvas"
          >
            <RefreshCw className="h-4 w-4" />
            {t("Try again")}
          </button>
        )}
        <button type="button" onClick={onExit} className={button}>
          {t("Back")}
        </button>
      </div>
      {offered && (
        <div aria-live="polite" className="flex flex-col items-center gap-3">
          <p className="text-[15px] text-ink-muted">
            {copies.length > 0
              ? t("Read this chapter from another source:")
              : looking
                ? t("Looking for this chapter in your other sources…")
                : t("None of your other sources has this chapter.")}
          </p>
          {copies.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2.5">
              {copies.map((copy) => (
                <button
                  key={copy.sourceId}
                  type="button"
                  disabled={!!opening || dead.includes(copy.sourceId)}
                  onClick={() => void open(copy)}
                  className={button}
                >
                  {opening === copy.sourceId && (
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                  )}
                  {copy.name}
                </button>
              ))}
            </div>
          )}
          {copies
            .filter((copy) => dead.includes(copy.sourceId))
            .map((copy) => (
              <p key={copy.sourceId} className="text-[15px] text-ink-muted">
                {sourceFailureLine(t, copy.name, "empty")}
              </p>
            ))}
        </div>
      )}
    </div>
  );
}

export function ReaderComplete({
  atLastChapter,
  titleCompleted = false,
  label,
  onNext,
  onExit,
}: {
  atLastChapter: boolean;
  titleCompleted?: boolean;
  label: string;
  onNext: () => void;
  onExit: () => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-col items-center gap-6 px-8 text-center">
      <span className="text-[13px] font-bold uppercase tracking-[0.3em] text-ink-subtle">
        {titleCompleted
          ? t("Completed")
          : atLastChapter
            ? t("All caught up")
            : t("Chapter complete")}
      </span>
      <span className="font-display text-[38px] font-medium leading-tight text-ink">{label}</span>
      {!atLastChapter ? (
        <button
          onClick={onNext}
          className="flex items-center gap-2.5 rounded-full bg-accent px-10 py-4 text-[17px] font-bold text-canvas shadow-[0_16px_40px_-12px_rgba(0,0,0,0.5)] transition-transform hover:scale-[1.04] active:scale-[0.97]"
        >
          {t("Next chapter")}
          <ChevronRight className="h-6 w-6" strokeWidth={2.6} />
        </button>
      ) : (
        <p className="max-w-sm text-[15px] leading-relaxed text-ink-muted">
          {t("You have reached the latest chapter available.")}
        </p>
      )}
      <button
        onClick={onExit}
        className="text-[14px] font-medium text-ink-subtle transition hover:text-ink"
      >
        {t("Back to details")}
      </button>
    </div>
  );
}

export function EndOfChapterHint({
  visible,
  atLastChapter,
  titleCompleted = false,
  nextLabel,
  onNext,
  onDismiss,
}: {
  visible: boolean;
  atLastChapter: boolean;
  titleCompleted?: boolean;
  nextLabel?: string;
  onNext: () => void;
  onDismiss?: () => void;
}) {
  const t = useT();
  return (
    <div
      aria-hidden={!visible}
      className={`pointer-events-none fixed inset-x-0 bottom-24 z-[85] flex justify-center px-4 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0.24,1)] motion-reduce:transition-none ${
        visible ? "translate-y-0 opacity-100" : "translate-y-5 opacity-0"
      }`}
    >
      <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-edge-soft/70 bg-canvas/90 py-2 pe-2 ps-5 shadow-[0_18px_44px_-16px_rgba(0,0,0,0.65)] backdrop-blur-md">
        <span className="flex flex-col leading-tight pe-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-subtle">
            {titleCompleted
              ? t("Completed")
              : atLastChapter
                ? t("All caught up")
                : t("Chapter finished")}
          </span>
          {!atLastChapter && nextLabel && (
            <span className="max-w-[42vw] truncate text-[12.5px] font-medium text-ink-muted">
              {nextLabel}
            </span>
          )}
        </span>
        {!atLastChapter && (
          <button
            type="button"
            onClick={onNext}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-[13.5px] font-bold text-canvas transition-transform duration-150 hover:scale-[1.05] active:scale-95"
          >
            {t("Next chapter")}
            <ChevronRight className="h-4 w-4" strokeWidth={2.8} />
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t("Dismiss")}
            title={t("Dismiss")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-elevated hover:text-ink"
          >
            <X className="h-4 w-4" strokeWidth={2.4} />
          </button>
        )}
      </div>
    </div>
  );
}

export function PageNavButton({ dir, onClick }: { dir: "up" | "down"; onClick: () => void }) {
  const t = useT();
  const Icon = dir === "up" ? ChevronUp : ChevronDown;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === "up" ? t("Previous page") : t("Next page")}
      className="flex h-14 w-14 items-center justify-center rounded-2xl border border-edge-soft/60 bg-canvas/65 text-ink shadow-[0_8px_24px_-8px_rgba(0,0,0,0.6)] backdrop-blur-md transition-all hover:scale-[1.06] hover:bg-canvas/90"
    >
      <Icon className="h-8 w-8" strokeWidth={2.6} />
    </button>
  );
}
