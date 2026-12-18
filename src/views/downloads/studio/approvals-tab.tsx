import { useState } from "react";
import { ListTodo } from "lucide-react";
import { Poster, usePosterChain } from "@/components/poster";
import { Button, EmptyState, staggerStyle } from "@/components/studio";
import { useAutoDownload } from "@/lib/auto-download";
import {
  dismissApproval,
  useApprovalBusy,
  useApprovals,
  type PendingApproval,
} from "@/lib/auto-download/approvals";
import { approveRelease } from "@/lib/auto-download/runner";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { useNow } from "../auto-download-controls";
import { episodeCode, relativeFromNow } from "./format";
import { useRuleErrorText } from "./rule-error";

/** Releases found by rules set to "Ask me", waiting for a yes or no. */
export function ApprovalsTab() {
  const t = useT();
  const rules = useAutoDownload();
  const approvals = useApprovals().filter((a) => rules.some((r) => r.id === a.ruleId));
  if (approvals.length === 0)
    return (
      <EmptyState
        icon={<ListTodo size={22} aria-hidden />}
        title={t("Nothing waiting for approval")}
        description={t("Rules set to ask first list their releases here.")}
      />
    );
  return (
    <ul className="studio-stagger -mx-3 flex flex-col" data-tv-nav-zone="">
      {approvals.map((a, i) => (
        <ApprovalRow key={a.key} entry={a} index={i} />
      ))}
    </ul>
  );
}

function ApprovalRow({ entry, index }: { entry: PendingApproval; index: number }) {
  const t = useT();
  const errorText = useRuleErrorText();
  const { settings } = useSettings();
  const busy = useApprovalBusy(entry.key);
  const now = useNow();
  const [problem, setProblem] = useState("");
  const poster = usePosterChain(
    settings.rpdbKey,
    entry.ruleId,
    entry.poster ?? undefined,
    "series",
  );
  const approve = () => {
    setProblem("");
    approveRelease(entry.key).catch((e: unknown) =>
      setProblem(errorText(e instanceof Error ? e.message : String(e))),
    );
  };
  return (
    <li
      style={staggerStyle(index)}
      className="flex items-center gap-4 rounded-[var(--studio-radius-lg)] px-3 py-2.5 transition-colors hover:bg-[var(--studio-hover)]"
    >
      <div className="h-14 w-10 shrink-0 overflow-hidden rounded-[var(--studio-radius-sm)] bg-elevated">
        <Poster src={poster.src} onError={poster.onError} seed={entry.ruleId} ratio="portrait" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[13.5px] font-medium text-ink">
          {[entry.title, episodeCode(entry.season, entry.episode), entry.episodeName]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="truncate text-[12.5px] text-ink-muted">{entry.release}</span>
        <span className={`truncate text-[12px] ${problem ? "text-danger" : "text-ink-subtle"}`}>
          {problem || t("Found {when}", { when: relativeFromNow(entry.foundAt, now) })}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2" data-tv-nav-zone="">
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => dismissApproval(entry.key)}
        >
          {t("Dismiss")}
        </Button>
        <Button variant="primary" size="sm" loading={busy} onClick={approve}>
          {t("Download")}
        </Button>
      </div>
    </li>
  );
}
