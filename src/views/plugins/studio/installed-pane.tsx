import { useMemo, useRef, useState } from "react";
import { Languages, LayoutGrid, List, Puzzle, RefreshCw } from "lucide-react";
import { AddonLogo } from "@/components/addon-logo";
import {
  Button,
  Chip,
  EmptyState,
  FilterChips,
  IconButton,
  MenuItem,
  MenuSurface,
  Popover,
  SearchField,
  Select,
  Toggle,
  staggerStyle,
} from "@/components/studio";
import { useT, useUiLanguage } from "@/lib/i18n";
import type { PluginKind } from "@/lib/plugins";
import { filterPluginList, listLanguages } from "@/lib/plugins/list-filter";
import { useSettings } from "@/lib/settings";
import { languageNames } from "@/views/settings/plugins-panel/bits";
import { formatLabel, kindLabel, stateCopy } from "@/views/settings/plugins-panel/copy";
import {
  KIND_ORDER,
  PANEL,
  Spinner,
  StatusLabel,
  healthOf,
  useRunner,
  type PluginItem,
} from "./shared";

type Status = "all" | "on" | "off" | "attention" | "updates";
type Layout = "grid" | "list";
const LAYOUT_KEY = "harbor.studio.plugins.layout";

function readLayout(): Layout {
  try {
    return localStorage.getItem(LAYOUT_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

function languageLabel(code: string, ui: string): string {
  try {
    return new Intl.DisplayNames([ui], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function InstalledPane({
  plugins,
  onOpen,
  onAdd,
}: {
  plugins: PluginItem[];
  onOpen: (item: PluginItem) => void;
  onAdd: () => void;
}) {
  const t = useT();
  const ui = useUiLanguage();
  const { settings, update } = useSettings();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<PluginKind | null>(null);
  const [language, setLanguage] = useState("");
  const [status, setStatus] = useState<Status>("all");
  const [statusOpen, setStatusOpen] = useState(false);
  const statusRef = useRef<HTMLDivElement>(null);
  const [layout, setLayoutState] = useState<Layout>(readLayout);
  const { busy, errors, run } = useRunner();
  const setLayout = (next: Layout) => {
    setLayoutState(next);
    try {
      localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      /* noop */
    }
  };

  const kinds = KIND_ORDER.filter((k) => plugins.some((p) => p.adapter.kind === k));
  const languages = useMemo(
    () =>
      listLanguages(plugins.map((p) => p.plugin))
        .map((value) => ({ value, label: languageLabel(value, ui) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [plugins, ui],
  );

  const shown = useMemo(() => {
    const byKind = kind ? plugins.filter((p) => p.adapter.kind === kind) : plugins;
    const found = new Set(
      filterPluginList(
        byKind.map((p) => p.plugin),
        query,
        language,
      ),
    );
    return byKind.filter((p) => {
      if (!found.has(p.plugin)) return false;
      const h = healthOf(p.plugin);
      if (status === "on") return p.plugin.enabled;
      if (status === "off") return !p.plugin.enabled;
      if (status === "attention") return h === "attention";
      if (status === "updates") return !!p.plugin.updateVersion;
      return true;
    });
  }, [plugins, kind, query, language, status]);

  const stoodDown = plugins.filter((p) => p.plugin.state === "auto-paused");
  const waitMs = Math.max(8, Math.min(120, settings.addonTimeoutSec ?? 30)) * 1000;
  const refreshAll = () =>
    run("refresh-all", () =>
      Promise.allSettled(stoodDown.map((p) => p.adapter.check?.(p.plugin.id, waitMs))),
    );

  const statusLabels: Record<Status, string> = {
    all: t("All"),
    on: t("Turned on"),
    off: t("Turned off"),
    attention: t("Needs attention"),
    updates: t("Updates available"),
  };

  if (plugins.length === 0) {
    return (
      <EmptyState
        className="studio-anim-fade-up py-20"
        icon={<Puzzle size={22} strokeWidth={1.8} />}
        title={t("Nothing installed yet")}
        description={t("Add a repository, then install the providers you want. They show up here.")}
        action={
          <Button variant="primary" onClick={onAdd}>
            {t("Add a repository")}
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder={t("Search plugins")}
          size="sm"
          className="w-[260px]"
        />
        {kinds.length > 1 && (
          <FilterChips<PluginKind>
            label={t("Plugins")}
            chips={kinds.map((k) => ({ id: k, label: kindLabel(t, k) }))}
            value={kind}
            onChange={(next) => setKind((next as PluginKind | null) ?? null)}
          />
        )}
        <div className="ms-auto flex items-center gap-2">
          {languages.length > 1 && (
            <Select
              label={t("Languages")}
              value={language}
              width={170}
              options={[{ value: "", label: t("Any language") }, ...languages]}
              onChange={setLanguage}
            />
          )}
          <div ref={statusRef}>
            <Chip
              label={statusLabels[status]}
              menu
              selected={status !== "all"}
              onClick={() => setStatusOpen((v) => !v)}
            />
          </div>
          <Popover
            anchorRef={statusRef}
            open={statusOpen}
            onClose={() => setStatusOpen(false)}
            width={200}
          >
            <MenuSurface label={t("Status")}>
              {(Object.keys(statusLabels) as Status[]).map((s) => (
                <MenuItem
                  key={s}
                  label={statusLabels[s]}
                  checked={status === s}
                  onSelect={() => {
                    setStatus(s);
                    setStatusOpen(false);
                  }}
                />
              ))}
            </MenuSurface>
          </Popover>
          <IconButton
            label={layout === "grid" ? t("List view") : t("Grid view")}
            icon={layout === "grid" ? <List size={16} /> : <LayoutGrid size={16} />}
            onClick={() => setLayout(layout === "grid" ? "list" : "grid")}
          />
        </div>
      </div>

      {!settings.pluginsEnabled && (
        <div
          className={`${PANEL} studio-anim-fade-in flex items-center justify-between gap-4 px-4 py-3`}
        >
          <p className="text-[13px] text-ink-muted">{t("Plugins are paused.")}</p>
          <Button size="sm" onClick={() => update({ pluginsEnabled: true })}>
            {t("Turn on")}
          </Button>
        </div>
      )}

      {stoodDown.length > 0 && settings.pluginsEnabled && (
        <div
          className={`${PANEL} studio-anim-fade-in flex items-center justify-between gap-4 px-4 py-3`}
        >
          <p className="text-[13px] text-ink-muted">
            {errors["refresh-all"] ??
              t(
                "Runs every plugin Harbor stood down. One that answers comes back; the others stay paused.",
              )}
          </p>
          <Button
            size="sm"
            icon={busy === "refresh-all" ? <Spinner /> : <RefreshCw size={14} />}
            disabled={busy === "refresh-all"}
            onClick={() => void refreshAll()}
          >
            {busy === "refresh-all" ? t("Checking…") : t("Refresh all")}
          </Button>
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyState
          className="studio-anim-fade-in py-16"
          title={t("No plugins match")}
          description={t("Try another search or filter.")}
        />
      ) : layout === "grid" ? (
        <div
          key={`${kind}|${status}|${language}`}
          className="studio-stagger grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3.5"
        >
          {shown.map((item, i) => (
            <PluginCard
              key={`${item.adapter.kind}|${item.plugin.id}`}
              item={item}
              index={i}
              ui={ui}
              onOpen={() => onOpen(item)}
            />
          ))}
        </div>
      ) : (
        <div
          key={`${kind}|${status}|${language}`}
          className={`${PANEL} studio-stagger flex flex-col divide-y divide-edge-soft overflow-hidden`}
        >
          {shown.map((item, i) => (
            <PluginListRow
              key={`${item.adapter.kind}|${item.plugin.id}`}
              item={item}
              index={i}
              ui={ui}
              onOpen={() => onOpen(item)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function usePluginToggle(item: PluginItem) {
  const { run, busy, errors } = useRunner();
  const locked = healthOf(item.plugin) === "locked";
  const toggle = (next: boolean) =>
    void run("toggle", () => item.adapter.setEnabled(item.plugin.id, next));
  return { toggle, locked, busy: busy === "toggle", error: errors.toggle };
}

function PluginCard({
  item,
  index,
  ui,
  onOpen,
}: {
  item: PluginItem;
  index: number;
  ui: string;
  onOpen: () => void;
}) {
  const t = useT();
  const { plugin, adapter } = item;
  const { toggle, locked, busy, error } = usePluginToggle(item);
  const copy = stateCopy(t, plugin);
  const langs = languageNames(plugin.lang, ui, t("All languages"));
  const format = formatLabel(t, plugin.format);
  const note = error ?? copy.lock ?? copy.warn ?? copy.desc;
  return (
    <article
      style={staggerStyle(index)}
      className={`${PANEL} group relative flex min-h-[188px] flex-col gap-3 p-4 transition-colors duration-150 hover:bg-elevated ${
        locked ? "opacity-60" : ""
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={plugin.name}
        className="absolute inset-0 rounded-[inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
      />
      <div className="pointer-events-none flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-[var(--studio-radius-md)] bg-elevated">
          <AddonLogo
            addonId={plugin.id}
            addonName={plugin.name}
            manifestLogo={plugin.icon}
            size="xl"
          />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[14px] font-semibold leading-5 text-ink">{plugin.name}</h3>
          <p className="truncate text-[12.5px] leading-5 text-ink-subtle">
            {plugin.author || plugin.repoName}
          </p>
        </div>
      </div>
      <p
        className={`pointer-events-none line-clamp-2 text-[12.5px] leading-[18px] ${
          note && (error || copy.lock || copy.warn) ? "text-danger" : "text-ink-muted"
        }`}
      >
        {note ?? plugin.description ?? ""}
      </p>
      <div className="pointer-events-none flex flex-wrap gap-1.5">
        {langs && (
          <span className="inline-flex h-6 items-center gap-1 rounded-full bg-elevated px-2 text-[11.5px] text-ink-muted">
            <Languages size={12} aria-hidden />
            <span className="max-w-[140px] truncate">{langs}</span>
          </span>
        )}
        {format && (
          <span className="inline-flex h-6 items-center rounded-full bg-elevated px-2 text-[11.5px] text-ink-muted">
            {format}
          </span>
        )}
        {plugin.nsfw && (
          <span className="inline-flex h-6 items-center rounded-full bg-elevated px-2 text-[11.5px] text-ink-muted">
            18+
          </span>
        )}
        {plugin.updateVersion && (
          <span className="inline-flex h-6 items-center rounded-full bg-ink px-2 text-[11.5px] font-semibold text-canvas">
            {t("v{version} available", { version: plugin.updateVersion })}
          </span>
        )}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2">
        <span className="pointer-events-none truncate text-[12px] text-ink-subtle">
          {kindLabel(t, adapter.kind)}
        </span>
        <span className="relative z-[1] flex items-center gap-2">
          {busy && <Spinner size={13} />}
          <Toggle
            checked={plugin.enabled}
            disabled={locked || busy}
            label={plugin.name}
            onChange={toggle}
          />
        </span>
      </div>
    </article>
  );
}

function PluginListRow({
  item,
  index,
  ui,
  onOpen,
}: {
  item: PluginItem;
  index: number;
  ui: string;
  onOpen: () => void;
}) {
  const t = useT();
  const { plugin, adapter } = item;
  const { toggle, locked, busy, error } = usePluginToggle(item);
  const meta = [
    `v${plugin.version}`,
    kindLabel(t, adapter.kind),
    languageNames(plugin.lang, ui, t("All languages")),
    plugin.repoName,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div
      style={staggerStyle(index)}
      className={`relative flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-[var(--studio-hover)] ${
        locked ? "opacity-60" : ""
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={plugin.name}
        className="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/40"
      />
      <span className="pointer-events-none grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-[var(--studio-radius-md)] bg-elevated">
        <AddonLogo
          addonId={plugin.id}
          addonName={plugin.name}
          manifestLogo={plugin.icon}
          size="lg"
        />
      </span>
      <div className="pointer-events-none min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium text-ink">{plugin.name}</p>
        <p className={`truncate text-[12px] ${error ? "text-danger" : "text-ink-subtle"}`}>
          {error ?? meta}
        </p>
      </div>
      <StatusLabel health={healthOf(plugin)} className="pointer-events-none shrink-0" />
      <span className="relative z-[1] flex items-center gap-2">
        {busy && <Spinner size={13} />}
        <Toggle
          checked={plugin.enabled}
          disabled={locked || busy}
          label={plugin.name}
          onChange={toggle}
        />
      </span>
    </div>
  );
}
