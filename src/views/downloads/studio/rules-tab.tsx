import { LoaderCircle, Plus, Repeat, Trash2 } from "lucide-react";
import { Poster, usePosterChain } from "@/components/poster";
import { Button, EmptyState, IconButton, Select, Toggle, staggerStyle } from "@/components/studio";
import { removeAutoDownload, useAutoDownload, type AutoDlSeries } from "@/lib/auto-download";
import { dropApprovalsForRule } from "@/lib/auto-download/approvals";
import { useDownloadProfiles } from "@/lib/auto-download/profiles";
import {
  runAutoDownloadCheck,
  useIsChecking,
  useIsRunning,
  useNextRunAt,
} from "@/lib/auto-download/runner";
import {
  INTERVAL_CHOICES,
  setAutoDlSchedule,
  useAutoDlSchedule,
} from "@/lib/auto-download/schedule";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { qualityLabel, stopLabel, useNow } from "../auto-download-controls";
import { saveAutoDownloadChange } from "../auto-download-feedback";
import { durationLabel, relativeFromNow } from "./format";
import { useRuleErrorText } from "./rule-error";

/** The "Check for new releases" card shared by the Rules tab and Download settings. */
export function CheckReleasesCard() {
  const t = useT();
  const rules = useAutoDownload();
  const schedule = useAutoDlSchedule();
  const nextRunAt = useNextRunAt();
  const running = useIsRunning();
  const now = useNow(30_000);
  const lastChecked = rules.reduce<number | null>(
    (max, r) =>
      r.lastCheckedAt != null && (max == null || r.lastCheckedAt > max) ? r.lastCheckedAt : max,
    null,
  );
  const parts = [
    lastChecked != null
      ? t("Last checked {when}", { when: relativeFromNow(lastChecked, now) })
      : t("Not checked yet"),
    schedule.enabled && nextRunAt != null
      ? t("next check {when}", { when: relativeFromNow(nextRunAt, now) })
      : !schedule.enabled
        ? t("automatic checks are off")
        : null,
  ].filter(Boolean);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[var(--studio-radius-lg)] bg-surface px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium text-ink">{t("Check for new releases")}</p>
        <p className="mt-0.5 text-[12.5px] text-ink-muted">{parts.join(", ")}</p>
      </div>
      <Button
        variant="ghost"
        size="sm"
        loading={running}
        disabled={rules.length === 0}
        onClick={() => void runAutoDownloadCheck(true)}
      >
        {t("Check now")}
      </Button>
      <span className="flex items-center gap-2 text-[13px] text-ink-muted">
        {t("Every")}
        <Select
          label={t("Check interval")}
          value={String(schedule.intervalMinutes)}
          options={INTERVAL_CHOICES.map((m) => ({ value: String(m), label: durationLabel(m) }))}
          onChange={(v) => setAutoDlSchedule({ intervalMinutes: Number(v) })}
          width={140}
        />
      </span>
      <Toggle
        label={t("Check for new releases")}
        checked={schedule.enabled}
        onChange={(on) => setAutoDlSchedule({ enabled: on })}
      />
    </div>
  );
}

export function RulesTab({ onEdit, onNew }: { onEdit: (id: string) => void; onNew: () => void }) {
  const t = useT();
  const rules = useAutoDownload();
  return (
    <div className="flex flex-col gap-6">
      <CheckReleasesCard />
      {rules.length === 0 ? (
        <EmptyState
          icon={<Repeat size={22} aria-hidden />}
          title={t("No rules yet")}
          description={t("Follow a title to download its new episodes.")}
          action={
            <Button variant="primary" icon={<Plus size={15} aria-hidden />} onClick={onNew}>
              {t("New rule")}
            </Button>
          }
        />
      ) : (
        <ul className="studio-stagger -mx-3 flex flex-col" data-tv-nav-zone="">
          {rules.map((rule, i) => (
            <RuleRow key={rule.id} rule={rule} index={i} onEdit={() => onEdit(rule.id)} />
          ))}
        </ul>
      )}
    </div>
  );
}

function RuleRow({
  rule,
  index,
  onEdit,
}: {
  rule: AutoDlSeries;
  index: number;
  onEdit: () => void;
}) {
  const t = useT();
  const { settings } = useSettings();
  const profiles = useDownloadProfiles();
  const checking = useIsChecking(rule.id);
  const errorText = useRuleErrorText();
  const now = useNow();
  const poster = usePosterChain(settings.rpdbKey, rule.id, rule.poster, "series");
  const profile = profiles.find((p) => p.id === rule.profileId);
  const summary = [
    rule.episodes === "all" ? t("Every episode") : t("New episodes"),
    qualityLabel(rule.maxHeight),
    profile ? profile.name || t("Untitled profile") : null,
    rule.askFirst ? t("Ask me") : t("Download right away"),
    stopLabel(rule.stop),
  ].filter(Boolean);
  const status = checking
    ? t("Checking…")
    : rule.lastError
      ? errorText(rule.lastError)
      : rule.lastGrabbed
        ? t("Last downloaded {episode}", { episode: rule.lastGrabbed })
        : rule.lastCheckedAt
          ? t("Checked {when}", { when: relativeFromNow(rule.lastCheckedAt, now) })
          : t("Waiting for the first check");
  return (
    <li style={staggerStyle(index)}>
      <div
        role="button"
        tabIndex={0}
        data-tv-nav-cell=""
        onClick={onEdit}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onEdit();
          }
        }}
        className="group flex cursor-pointer items-center gap-4 rounded-[var(--studio-radius-lg)] px-3 py-2.5 transition-colors hover:bg-[var(--studio-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
      >
        <div className="h-14 w-10 shrink-0 overflow-hidden rounded-[var(--studio-radius-sm)] bg-elevated">
          <Poster src={poster.src} onError={poster.onError} seed={rule.id} ratio="portrait" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[13.5px] font-medium text-ink">
            {rule.title || rule.id}
          </span>
          <span className="truncate text-[12.5px] text-ink-muted">{summary.join(" · ")}</span>
          <span
            className={`flex items-center gap-1.5 truncate text-[12px] ${rule.lastError && !checking ? "text-danger" : "text-ink-subtle"}`}
          >
            {checking && (
              <LoaderCircle
                size={12}
                className="animate-spin motion-reduce:animate-none"
                aria-hidden
              />
            )}
            {status}
          </span>
        </div>
        <IconButton
          label={t("Delete rule")}
          icon={<Trash2 size={15} aria-hidden />}
          className="opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
          onClick={(e) => {
            e.stopPropagation();
            if (saveAutoDownloadChange(() => removeAutoDownload(rule.id)))
              dropApprovalsForRule(rule.id);
          }}
        />
      </div>
    </li>
  );
}
