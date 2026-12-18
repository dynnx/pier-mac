import { useState } from "react";
import { Activity, Play } from "lucide-react";
import { AddonLogo } from "@/components/addon-logo";
import { Button, EmptyState, IconButton, Tooltip, staggerStyle } from "@/components/studio";
import { relativeTime } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import type { CheckResult } from "@/lib/plugins";
import { useSettings } from "@/lib/settings";
import { healthErrorText } from "@/views/settings/plugins-panel/copy";
import { PANEL, Spinner, useRunner, type PluginItem } from "./shared";

/**
 * A workbench for stream plugins: when each last ran, what it found, and a run on a real title on
 * demand, with each plugin's own log a click away.
 */
export function DevPane({ plugins }: { plugins: PluginItem[] }) {
  const t = useT();
  const { settings } = useSettings();
  const { busy, run } = useRunner();
  const [results, setResults] = useState<Record<string, CheckResult>>({});
  const [openLog, setOpenLog] = useState<string | null>(null);
  const testable = plugins.filter((p) => p.plugin.checkable && p.adapter.check);
  const waitMs = Math.max(8, Math.min(120, settings.addonTimeoutSec ?? 30)) * 1000;

  const test = (item: PluginItem) =>
    run(item.plugin.id, async () => {
      const r = await item.adapter.check!(item.plugin.id, waitMs);
      setResults((cur) => ({ ...cur, [item.plugin.id]: r }));
    });

  const testAll = () =>
    run("all", async () => {
      const settled = await Promise.allSettled(
        testable.map(async (item) => {
          const r = await item.adapter.check!(item.plugin.id, waitMs);
          return [item.plugin.id, r] as const;
        }),
      );
      const next: Record<string, CheckResult> = {};
      for (const s of settled) if (s.status === "fulfilled") next[s.value[0]] = s.value[1];
      setResults((cur) => ({ ...cur, ...next }));
    });

  if (testable.length === 0) {
    return (
      <EmptyState
        className="studio-anim-fade-up py-20"
        icon={<Activity size={22} strokeWidth={1.8} />}
        title={t("Nothing to test yet")}
        description={t("Install a stream plugin to see how it answers and read its log here.")}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <p className="max-w-[70ch] text-[13px] text-ink-muted">
          {t("Runs this plugin on a real title and shows what came back.")}
        </p>
        <Button
          icon={busy === "all" ? <Spinner /> : <Play size={14} />}
          disabled={!!busy}
          onClick={() => void testAll()}
        >
          {busy === "all" ? t("Checking…") : t("Test all")}
        </Button>
      </div>
      <div
        className={`${PANEL} studio-stagger flex flex-col divide-y divide-edge-soft overflow-hidden`}
      >
        {testable.map((item, i) => {
          const { plugin, adapter } = item;
          const health = adapter.health?.(plugin.id) ?? null;
          const result = results[plugin.id];
          const working = busy === plugin.id || busy === "all";
          const summary = result
            ? result.error
              ? t("Failed: {error}", { error: result.error })
              : result.count > 0
                ? t(
                    result.count === 1
                      ? "Found {count} stream in {seconds}s."
                      : "Found {count} streams in {seconds}s.",
                    { count: result.count, seconds: (result.ms / 1000).toFixed(1) },
                  )
                : t("No streams came back.")
            : health?.lastError
              ? healthErrorText(t, health.lastError)
              : health?.lastAt
                ? t("Last ran {when}", { when: relativeTime(health.lastAt) })
                : t("Nothing yet. Kept on this computer only.");
          const failed = !!(result?.error ?? (!result && health?.lastError));
          const log = adapter.log?.(plugin.id) ?? [];
          const logOpen = openLog === plugin.id;
          return (
            <div
              key={`${adapter.kind}|${plugin.id}`}
              style={staggerStyle(i)}
              className="flex flex-col"
            >
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-[var(--studio-radius-md)] bg-elevated">
                  <AddonLogo
                    addonId={plugin.id}
                    addonName={plugin.name}
                    manifestLogo={plugin.icon}
                    size="lg"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium text-ink">{plugin.name}</p>
                  <p
                    className={`truncate text-[12px] ${failed ? "text-danger" : "text-ink-subtle"}`}
                  >
                    {summary}
                  </p>
                </div>
                {result && !result.error && (
                  <span className="hidden shrink-0 text-[12px] tabular-nums text-ink-subtle sm:inline">
                    {t(result.requests === 1 ? "{requests} request" : "{requests} requests", {
                      requests: result.requests,
                    })}
                  </span>
                )}
                {adapter.log && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setOpenLog(logOpen ? null : plugin.id)}
                  >
                    {logOpen ? t("Hide log") : t("Log")}
                  </Button>
                )}
                <Tooltip label={t("Test")}>
                  <IconButton
                    label={t("Test")}
                    icon={working ? <Spinner /> : <Play size={14} />}
                    disabled={!!busy}
                    onClick={() => void test(item)}
                  />
                </Tooltip>
              </div>
              {logOpen && (
                <pre
                  dir="ltr"
                  className="studio-anim-fade-in mx-4 mb-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-[var(--studio-radius-md)] bg-canvas px-3 py-2.5 font-mono text-[12px] leading-[18px] text-ink-muted"
                >
                  {log.length === 0
                    ? t("Nothing yet. Kept on this computer only.")
                    : log
                        .map((l) => `${new Date(l.at).toLocaleTimeString()} ${l.level} ${l.text}`)
                        .join("\n")}
                </pre>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
