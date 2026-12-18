import { AlertCircle, RotateCw } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { EBookSourceReport } from "@/lib/ebook/providers";
import { addEBookFmhy, hasEBookFmhy } from "@/lib/ebook/sources";

/**
 * Says what each source answered for a search, so "No eBooks found" is never a mystery:
 * which sources had nothing that matched, which failed and why.
 */
export function EBookSearchReport({
  reports,
  found,
  onRetry,
}: {
  reports: EBookSourceReport[];
  /** Books on screen, or null while the search is still running. */
  found: number | null;
  onRetry: () => void;
}) {
  const t = useT();
  if (found === null || !reports.length) return null;
  const failed = reports.filter((report) => report.error);
  if (found > 0 && !failed.length) return null;
  const hasZlib = hasEBookFmhy("zlibrary");
  const empty = reports.filter((report) => !report.error && !report.count);

  return (
    <section className="mx-auto mt-6 max-w-xl rounded-2xl border border-edge-soft bg-elevated/30 px-5 py-4 text-[13.5px] text-ink-muted">
      {found === 0 && (
        <p className="mb-3 font-semibold text-ink">
          {t("None of your sources has a book that matches.")}
        </p>
      )}
      {found > 0 && (
        <p className="mb-3 font-semibold text-ink">{t("Some sources did not answer.")}</p>
      )}
      <ul className="flex flex-col gap-1.5">
        {failed.map((report) => (
          <li key={report.providerId} className="flex gap-2">
            <AlertCircle size={15} className="mt-0.5 shrink-0 text-amber-400" />
            <span>
              <span className="font-medium text-ink">{report.name}</span>: {report.error}
            </span>
          </li>
        ))}
        {found === 0 &&
          empty.map((report) => (
            <li key={report.providerId} className="flex gap-2">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-ink-subtle" />
              <span>
                <span className="font-medium text-ink">{report.name}</span>:{" "}
                {report.raw
                  ? t("nothing matching ({count} unrelated results hidden)", { count: report.raw })
                  : t("nothing found")}
              </span>
            </li>
          ))}
      </ul>
      {found === 0 && !hasZlib && (
        <p className="mt-3 leading-relaxed">
          {t(
            "Open Library, Project Gutenberg, Unglue.it and the Internet Archive only carry free, mostly older books. Z-Library has most newer books.",
          )}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {found === 0 && !hasZlib && (
          <button
            type="button"
            onClick={() => {
              addEBookFmhy("zlibrary");
              onRetry();
            }}
            className="flex h-9 items-center rounded-full bg-ink px-4 text-[13px] font-semibold text-canvas transition-transform hover:scale-[1.02] active:scale-[0.97]"
          >
            {t("Add Z-Library and search again")}
          </button>
        )}
        {failed.length > 0 && (
          <button
            type="button"
            onClick={onRetry}
            className="flex h-9 items-center gap-1.5 rounded-full border border-edge-soft bg-canvas/50 px-4 text-[13px] font-semibold text-ink transition-colors hover:border-edge hover:bg-canvas/70 active:scale-[0.97]"
          >
            <RotateCw size={14} />
            {t("Try again")}
          </button>
        )}
      </div>
    </section>
  );
}
