import { useEffect } from "react";
import { Package, Plus, RefreshCw, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  SettingsGroup,
  SettingsRow,
  SettingsSection,
  Toggle,
  Tooltip,
  staggerStyle,
} from "@/components/studio";
import { relativeTime } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { loadStreamPlugins } from "@/lib/streams/plugins";
import { formatLabel, kindLabel } from "@/views/settings/plugins-panel/copy";
import { PANEL, Spinner, useArm, useRunner, type RepoItem } from "./shared";

/** The repositories the user added, one card each, with what can be done to all of a repo at once. */
export function ReposPane({
  repos,
  onAdd,
  onBrowse,
}: {
  repos: RepoItem[];
  onAdd: () => void;
  onBrowse: (url: string | null) => void;
}) {
  const t = useT();
  const { settings, update } = useSettings();

  // The list is read from memory, and the read that fills it runs once per session; a hot reload
  // leaves a new module instance empty, so the pane asks again rather than showing nothing.
  useEffect(() => {
    if (!repos.length) void loadStreamPlugins();
  }, [repos.length]);

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection
        title={t("Repositories")}
        description={t("Links made for Seanime and Sora work here too.")}
        action={
          <span className="flex items-center gap-2">
            {repos.length > 0 && (
              <Button onClick={() => onBrowse(null)}>{t("Browse plugins")}</Button>
            )}
            <Button variant="primary" icon={<Plus size={15} />} onClick={onAdd}>
              {t("Add repository")}
            </Button>
          </span>
        }
      >
        {repos.length === 0 ? (
          <EmptyState
            className="studio-anim-fade-up py-16"
            icon={<Package size={22} strokeWidth={1.8} />}
            title={t("No repositories yet")}
            description={t(
              "Paste the link of a repository you trust. Nothing installs until you pick a plugin.",
            )}
            action={
              <Button variant="primary" icon={<Plus size={15} />} onClick={onAdd}>
                {t("Add repository")}
              </Button>
            }
          />
        ) : (
          <div className="studio-stagger flex flex-col gap-2">
            {repos.map((item, i) => (
              <RepoCard
                key={`${item.repo.kind}|${item.repo.url}`}
                item={item}
                index={i}
                onBrowse={() => onBrowse(item.repo.url)}
              />
            ))}
          </div>
        )}
      </SettingsSection>

      <SettingsSection title={t("Checking for updates")}>
        <SettingsGroup>
          <SettingsRow
            title={t("Check repositories daily")}
            description={t(
              "Once a day, look for newer versions and show an Update button here. Harbor never installs an update by itself.",
            )}
            control={
              <Toggle
                checked={settings.pluginsAutoCheck}
                label={t("Check repositories daily")}
                onChange={(v) => update({ pluginsAutoCheck: v })}
              />
            }
          />
        </SettingsGroup>
      </SettingsSection>
    </div>
  );
}

function RepoCard({
  item,
  index,
  onBrowse,
}: {
  item: RepoItem;
  index: number;
  onBrowse: () => void;
}) {
  const t = useT();
  const { repo, adapter } = item;
  const { busy, errors, run } = useRunner();
  const { armed, arm } = useArm();
  const pending = repo.entries.filter((e) => !e.installed && !e.repoDisabled);
  const installed = repo.entries.filter((e) => e.installed && e.installedId);
  const updatable = repo.entries.filter((e) => e.updateAvailable && e.installedId);
  const error = Object.values(errors)[0];
  const format = formatLabel(t, repo.format);

  const installAll = () =>
    run("install-all", async () => {
      if (adapter.installAll) {
        await adapter.installAll(repo.url);
        return;
      }
      let ok = 0;
      let failure: unknown = null;
      for (const e of pending) {
        try {
          await adapter.install(repo.url, e.id);
          ok += 1;
        } catch (e2) {
          failure ??= e2;
        }
      }
      if (!ok && failure) throw failure;
    });

  const meta = [
    repo.host,
    repo.entries.length === 1
      ? t("{count} plugin", { count: 1 })
      : t("{count} plugins", { count: repo.entries.length }),
    repo.installedCount > 0 ? t("{count} installed", { count: repo.installedCount }) : null,
    repo.checkedAt ? t("checked {when}", { when: relativeTime(repo.checkedAt) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article style={staggerStyle(index)} className={`${PANEL} flex flex-col gap-3 px-4 py-3.5`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-[14px] font-semibold text-ink">{repo.name}</h3>
            <Badge tone="outline">{kindLabel(t, adapter.kind)}</Badge>
            {format && <Badge tone="outline">{format}</Badge>}
            {repo.updates > 0 && (
              <Badge tone="solid">
                {repo.updates === 1
                  ? t("{count} update available", { count: 1 })
                  : t("{count} updates available", { count: repo.updates })}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-[12.5px] text-ink-subtle">{meta}</p>
          <p dir="ltr" className="truncate font-mono text-[11.5px] text-ink-subtle/80">
            {repo.url}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {repo.loading && <Spinner />}
          <Button size="sm" onClick={onBrowse}>
            {t("Browse")}
          </Button>
          {updatable.length > 0 && adapter.update && (
            <Button
              size="sm"
              variant="primary"
              disabled={!!busy}
              icon={busy === "update-all" ? <Spinner /> : undefined}
              onClick={() =>
                void run("update-all", async () => {
                  for (const e of updatable) await adapter.update!(e.installedId!);
                })
              }
            >
              {t("Update all")}
            </Button>
          )}
          {pending.length > 0 && (
            <Button
              size="sm"
              disabled={!!busy}
              icon={busy === "install-all" ? <Spinner /> : undefined}
              onClick={() => void installAll()}
            >
              {t("Install all")}
            </Button>
          )}
          <Tooltip label={repo.error ? t("Retry") : t("Refresh")}>
            <IconButton
              label={repo.error ? t("Retry") : t("Refresh")}
              icon={busy === "refresh" ? <Spinner /> : <RefreshCw size={15} />}
              disabled={!!busy}
              onClick={() => void run("refresh", () => adapter.refreshRepo(repo.url))}
            />
          </Tooltip>
          <Tooltip label={t("Remove")}>
            <IconButton
              label={
                armed === "remove"
                  ? t("Remove and uninstall {count}?", { count: repo.installedCount })
                  : t("Remove")
              }
              icon={busy === "remove" ? <Spinner /> : <Trash2 size={15} />}
              disabled={!!busy}
              onClick={() =>
                arm("remove", () => void run("remove", () => adapter.removeRepo(repo.url)))
              }
            />
          </Tooltip>
        </div>
      </div>
      {(armed || error || repo.error) && (
        <p className="studio-anim-fade-in text-[12.5px] text-danger">
          {armed === "remove"
            ? `${t("Remove and uninstall {count}?", { count: repo.installedCount })} ${t("Press again to confirm.")}`
            : armed === "remove-all"
              ? `${t("Remove and uninstall {count}?", { count: installed.length })} ${t("Press again to confirm.")}`
              : (error ?? t("Could not reach this repository. Installed plugins keep working."))}
        </p>
      )}
      {installed.length > 1 && (
        <div className="flex">
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              arm(
                "remove-all",
                () =>
                  void run("remove-all", async () => {
                    for (const e of installed) await adapter.uninstall(e.installedId!);
                  }),
              )
            }
            className="text-[12px] text-ink-subtle transition-colors hover:text-danger disabled:opacity-40"
          >
            {t("Remove all")}
          </button>
        </div>
      )}
    </article>
  );
}
