import { useRef, useState, type ReactNode } from "react";
import {
  ChevronLeft,
  MoreHorizontal,
  Play,
  RefreshCw,
  Settings2,
  Trash2,
  Undo2,
} from "lucide-react";
import { AddonLogo } from "@/components/addon-logo";
import {
  Badge,
  Button,
  IconButton,
  MenuItem,
  MenuSeparator,
  MenuSurface,
  Popover,
  SettingsGroup,
  SettingsRow,
  SettingsSection,
} from "@/components/studio";
import { relativeTime } from "@/lib/dates";
import { useT, useUiLanguage } from "@/lib/i18n";
import type { CheckResult } from "@/lib/plugins";
import { useSettings } from "@/lib/settings";
import { languageNames } from "@/views/settings/plugins-panel/bits";
import {
  formatLabel,
  healthErrorText,
  kindLabel,
  stateCopy,
} from "@/views/settings/plugins-panel/copy";
import { PluginSettingsModal } from "@/views/settings/plugins-panel/plugin-settings-modal";
import {
  PANEL,
  Spinner,
  StatusLabel,
  healthOf,
  useArm,
  useRunner,
  type PluginItem,
} from "./shared";

/** One plugin on a page of its own: what it is on the right, what it does and how it is set on the left. */
export function PluginDetail({
  item,
  onBack,
  backLabel,
}: {
  item: PluginItem;
  onBack: () => void;
  /** Where the back link leads, when that is not the Plugins page. */
  backLabel?: string;
}) {
  const t = useT();
  const ui = useUiLanguage();
  const { settings } = useSettings();
  const { plugin, adapter } = item;
  const { busy, errors, run } = useRunner();
  const { armed, arm } = useArm();
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const copy = stateCopy(t, plugin);
  const health = healthOf(plugin);
  const locked = health === "locked";
  const waitMs = Math.max(8, Math.min(120, settings.addonTimeoutSec ?? 30)) * 1000;
  const error = Object.values(errors)[0] ?? null;

  const runCheck = () =>
    run("check", async () => {
      if (!adapter.check) return;
      setCheck(await adapter.check(plugin.id, waitMs));
    });

  const remove = () =>
    arm("remove", () => void run("remove", () => adapter.uninstall(plugin.id).then(onBack)));

  const checkText = check
    ? check.error
      ? t("Failed: {error}", { error: check.error })
      : check.count > 0
        ? `${t(check.count === 1 ? "Found {count} stream in {seconds}s." : "Found {count} streams in {seconds}s.", { count: check.count, seconds: (check.ms / 1000).toFixed(1) })} ${t(check.requests === 1 ? "{requests} request" : "{requests} requests", { requests: check.requests })}`
        : t("No streams came back.")
    : t("Runs this plugin on a real title and shows what came back.");

  const healthView = adapter.health?.(plugin.id) ?? null;
  const log = adapter.log?.(plugin.id) ?? [];
  const activity = healthView?.lastError
    ? healthErrorText(t, healthView.lastError)
    : healthView?.lastSkip
      ? t("Skipped: {reason}", { reason: healthView.lastSkip })
      : healthView?.lastCount != null && healthView.lastTitle
        ? healthView.lastCount > 0
          ? t(
              healthView.lastCount === 1
                ? "Found {count} stream for {title} in {seconds}s"
                : "Found {count} streams for {title} in {seconds}s",
              {
                count: healthView.lastCount,
                title: healthView.lastTitle,
                seconds: ((healthView.lastMs ?? 0) / 1000).toFixed(1),
              },
            )
          : t("No streams for {title}", { title: healthView.lastTitle })
        : t("Nothing yet. Kept on this computer only.");

  const about: Array<[string, ReactNode]> = [
    [t("Version"), `v${plugin.version}`],
    [t("Repository"), plugin.repoName],
    ...(plugin.author ? ([[t("Author"), plugin.author]] as Array<[string, ReactNode]>) : []),
    [t("Type"), kindLabel(t, adapter.kind)],
    [t("Languages"), languageNames(plugin.lang, ui, t("All languages")) || "-"],
    ...(formatLabel(t, plugin.format)
      ? ([[t("Format"), formatLabel(t, plugin.format)]] as Array<[string, ReactNode]>)
      : []),
    ...(plugin.installedAt
      ? ([[t("Installed"), relativeTime(plugin.installedAt)]] as Array<[string, ReactNode]>)
      : []),
  ];

  return (
    <div className="studio-anim-fade-up flex flex-col gap-6">
      <button
        type="button"
        onClick={onBack}
        className="-ms-1 flex w-fit items-center gap-1 rounded-full px-1 text-[13px] text-ink-muted transition-colors hover:text-ink"
      >
        <ChevronLeft size={16} className="dir-icon" aria-hidden />
        {backLabel ?? t("Plugins")}
      </button>

      <header className="flex flex-wrap items-start gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-[var(--studio-radius-lg)] bg-elevated">
          <AddonLogo
            addonId={plugin.id}
            addonName={plugin.name}
            manifestLogo={plugin.icon}
            size="tile"
          />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-[length:var(--studio-text-title)] font-semibold leading-8 text-ink">
              {plugin.name}
            </h2>
            {plugin.verified && <Badge tone="outline">{t("Verified")}</Badge>}
            {plugin.nsfw && <Badge tone="outline">18+</Badge>}
          </div>
          {plugin.description && (
            <p className="mt-1 max-w-[70ch] text-[13px] leading-5 text-ink-muted">
              {plugin.description}
            </p>
          )}
          <StatusLabel health={health} className="mt-2" />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {plugin.checkable && adapter.check && (
            <Button
              icon={busy === "check" ? <Spinner /> : <Play size={14} />}
              disabled={busy === "check"}
              onClick={() => void runCheck()}
            >
              {busy === "check" ? t("Checking…") : t("Test")}
            </Button>
          )}
          <Button
            disabled={locked || busy === "toggle"}
            onClick={() => void run("toggle", () => adapter.setEnabled(plugin.id, !plugin.enabled))}
          >
            {plugin.enabled ? t("Turn off") : t("Turn on")}
          </Button>
          <div ref={menuRef}>
            <IconButton
              label={t("More")}
              icon={<MoreHorizontal size={17} />}
              onClick={() => setMenuOpen((v) => !v)}
            />
          </div>
          <Popover
            anchorRef={menuRef}
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            width={240}
          >
            <MenuSurface label={t("More")}>
              {plugin.updateVersion && adapter.update && (
                <MenuItem
                  icon={<RefreshCw size={15} />}
                  label={t("Update to v{version}", { version: plugin.updateVersion })}
                  onSelect={() => {
                    setMenuOpen(false);
                    void run("update", () => adapter.update!(plugin.id));
                  }}
                />
              )}
              {plugin.canRevert && plugin.previousVersion && adapter.revert && (
                <MenuItem
                  icon={<Undo2 size={15} />}
                  label={t("Revert to v{version}", { version: plugin.previousVersion })}
                  onSelect={() => {
                    setMenuOpen(false);
                    void run("revert", () => adapter.revert!(plugin.id));
                  }}
                />
              )}
              {plugin.hasSettings && adapter.settingsFields && (
                <MenuItem
                  icon={<Settings2 size={15} />}
                  label={t("Settings")}
                  onSelect={() => {
                    setMenuOpen(false);
                    setSettingsOpen(true);
                  }}
                />
              )}
              <MenuSeparator />
              <MenuItem
                danger
                icon={<Trash2 size={15} />}
                label={t("Remove")}
                onSelect={() => {
                  setMenuOpen(false);
                  remove();
                }}
              />
            </MenuSurface>
          </Popover>
        </div>
      </header>

      {(error || copy.lock || copy.warn || armed === "remove") && (
        <div
          className={`${PANEL} studio-anim-fade-in flex items-center justify-between gap-4 px-4 py-3`}
        >
          <p className="text-[13px] text-danger">
            {armed === "remove"
              ? t("Remove and uninstall {count}?", { count: 1 })
              : (error ?? copy.lock ?? copy.warn)}
          </p>
          {armed === "remove" && (
            <Button size="sm" variant="danger" onClick={remove}>
              {t("Remove")}
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <SettingsSection title={t("Settings")}>
            <SettingsGroup>
              <SettingsRow
                title={t("Plugin files")}
                description={
                  plugin.installedAt
                    ? t("v{version} from {repo}, installed {when}.", {
                        version: plugin.version,
                        repo: plugin.repoName,
                        when: relativeTime(plugin.installedAt),
                      })
                    : plugin.repoName
                }
                control={
                  plugin.updateVersion && adapter.update ? (
                    <Button
                      size="sm"
                      variant="primary"
                      icon={busy === "update" ? <Spinner /> : <RefreshCw size={14} />}
                      disabled={!!busy}
                      onClick={() => void run("update", () => adapter.update!(plugin.id))}
                    >
                      {t("Update to v{version}", { version: plugin.updateVersion })}
                    </Button>
                  ) : undefined
                }
              />
              {plugin.hasSettings && adapter.settingsFields && (
                <SettingsRow
                  icon={<Settings2 size={16} />}
                  title={t("Plugin settings")}
                  description={t("Accounts, keys and choices this plugin asks for.")}
                  onClick={() => setSettingsOpen(true)}
                />
              )}
              {plugin.checkable && adapter.check && (
                <SettingsRow
                  title={t("Check it works")}
                  description={checkText}
                  control={
                    <Button
                      size="sm"
                      disabled={busy === "check"}
                      icon={busy === "check" ? <Spinner /> : undefined}
                      onClick={() => void runCheck()}
                    >
                      {busy === "check" ? t("Checking…") : t("Check it works")}
                    </Button>
                  }
                />
              )}
            </SettingsGroup>
          </SettingsSection>

          {adapter.kind === "stream" && (
            <SettingsSection title={t("Network")}>
              <SettingsGroup>
                <SettingsRow
                  title={t("Reaches")}
                  description={
                    <>
                      {plugin.hosts.length > 0
                        ? plugin.hosts.join(", ")
                        : t("Any public website. This plugin did not say which sites it uses.")}
                      {plugin.learnedHosts.length > 0 && (
                        <>
                          <br />
                          {t("Seen so far: {hosts}", { hosts: plugin.learnedHosts.join(", ") })}
                        </>
                      )}
                    </>
                  }
                />
              </SettingsGroup>
            </SettingsSection>
          )}

          {adapter.log && adapter.kind === "stream" && (
            <SettingsSection title={t("Recent activity")} description={activity}>
              <pre
                dir="ltr"
                className={`${PANEL} max-h-72 overflow-auto whitespace-pre-wrap px-4 py-3 font-mono text-[12px] leading-[18px] text-ink-muted`}
              >
                {log.length === 0
                  ? t("Nothing yet. Kept on this computer only.")
                  : log
                      .map((l) => `${new Date(l.at).toLocaleTimeString()} ${l.level} ${l.text}`)
                      .join("\n")}
              </pre>
            </SettingsSection>
          )}
        </div>

        <aside className="flex flex-col gap-3">
          <h3 className="text-[13px] font-semibold text-ink">{t("About")}</h3>
          <dl className={`${PANEL} flex flex-col divide-y divide-edge-soft`}>
            {about.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-0.5 px-4 py-3">
                <dt className="text-[11.5px] text-ink-subtle">{label}</dt>
                <dd className="break-words text-[13px] text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>

      {settingsOpen && (
        <PluginSettingsModal
          plugin={plugin}
          adapter={adapter}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
