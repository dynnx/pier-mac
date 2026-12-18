import { useEffect, useRef, useState, type ReactNode } from "react";
import { Info, MoreHorizontal, Plus, RefreshCw, Settings2, Store } from "lucide-react";
import {
  Button,
  IconButton,
  MenuItem,
  MenuSurface,
  PageHeader,
  Popover,
  UnderlineTabs,
  type TabItem,
} from "@/components/studio";
import { installFromUrl } from "@/lib/addon-store";
import { useAddonsCatalog } from "@/lib/addons-store/store";
import { useT } from "@/lib/i18n";
import { loadPluginKinds, pluginKinds } from "@/lib/plugins";
import { schedulePluginAutoCheck } from "@/lib/plugins/auto-check";
import { useSettings } from "@/lib/settings";
import { useScrollMemory, useView } from "@/lib/view";
import { useContentDrag } from "@/lib/window-drag";
import { AddonInstallModal } from "@/views/addons/install-modal";
import { VideoSitesTab } from "@/views/video-sites/settings-tab";
import { AddDialog, type AddMode } from "./add-dialog";
import { AddonsPane } from "./addons-pane";
import { BrowsePane } from "./browse-pane";
import { DevPane } from "./dev-pane";
import { InstalledPane } from "./installed-pane";
import { PluginDetail } from "./plugin-detail";
import { ReposPane } from "./repos-pane";
import { ServicesPane } from "./services-pane";
import { SettingsPane } from "./settings-pane";
import { PANEL, Spinner, canRunPlugins, usePluginData } from "./shared";

type Tab =
  | "installed"
  | "addons"
  | "services"
  | "browse"
  | "catalogs"
  | "tools"
  | "repositories"
  | "development"
  | "settings";

const TABS: Tab[] = [
  "installed",
  "addons",
  "services",
  "browse",
  "catalogs",
  "tools",
  "repositories",
  "development",
  "settings",
];
const TAB_KEY = "harbor.studio.plugins.tab";

function readTab(): Tab {
  try {
    const v = localStorage.getItem(TAB_KEY) as Tab | null;
    return v && TABS.includes(v) ? v : "installed";
  } catch {
    return "installed";
  }
}

/** Tabs that need the plugin runtime, which only the desktop app and Harbor Server have. */
const NEEDS_RUNTIME: ReadonlySet<Tab> = new Set([
  "installed",
  "browse",
  "repositories",
  "development",
]);

/**
 * The Studio Plugins page: everything about plugins in one place, laid out the way the reference
 * does it. Installed plugins as cards, add-ons as connected services, every repository's catalogue
 * to install from, the rows plugins stand up, video sites, repositories, a test bench and the
 * plugin switches. Settings › Plugins keeps working as before; this page reads the same stores.
 */
export function StudioPlugins({
  active,
  renderCatalogs,
}: {
  active: boolean;
  renderCatalogs: () => ReactNode;
}) {
  const t = useT();
  const { settings } = useSettings();
  const { openSettings, setView } = useView();
  const contentDrag = useContentDrag();
  const scrollRef = useRef<HTMLElement>(null);
  useScrollMemory("plugins", scrollRef, active);
  const { plugins, repos } = usePluginData();
  const runtime = canRunPlugins();

  const [tab, setTabState] = useState<Tab>(readTab);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [repoFilter, setRepoFilter] = useState<string | null>(null);
  const [adding, setAdding] = useState<AddMode | null>(null);
  const [addonUrl, setAddonUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const setTab = (next: Tab) => {
    setTabState(next);
    setDetailKey(null);
    scrollRef.current?.scrollTo({ top: 0 });
    try {
      localStorage.setItem(TAB_KEY, next);
    } catch {
      /* noop */
    }
  };

  useEffect(() => {
    if (!runtime) return;
    void loadPluginKinds();
    schedulePluginAutoCheck(settings.pluginsAutoCheck);
  }, [runtime, settings.pluginsAutoCheck]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(id);
  }, [notice]);

  const detail = detailKey
    ? (plugins.find((p) => `${p.adapter.kind}|${p.plugin.id}` === detailKey) ?? null)
    : null;
  // A plugin removed from its own page sends the page back to the list.
  useEffect(() => {
    if (detailKey && !detail) setDetailKey(null);
  }, [detailKey, detail]);

  const checkForUpdates = async () => {
    setChecking(true);
    try {
      await Promise.allSettled(repos.map(({ repo, adapter }) => adapter.refreshRepo(repo.url)));
      const updates = pluginKinds()
        .flatMap((a) => a.plugins())
        .filter((p) => p.updateVersion).length;
      setNotice(
        updates > 0
          ? t(updates === 1 ? "{count} update available" : "{count} updates available", {
              count: updates,
            })
          : t("Everything is up to date."),
      );
    } finally {
      setChecking(false);
    }
  };

  const updates = plugins.filter((p) => p.plugin.updateVersion).length;
  const tabs: TabItem<Tab>[] = [
    { id: "installed", label: t("Installed"), count: plugins.length },
    { id: "addons", label: t("Add-ons") },
    { id: "services", label: t("Connected services") },
    { id: "browse", label: t("Browse"), count: updates || undefined },
    { id: "catalogs", label: t("Catalogs") },
    { id: "tools", label: t("Video sites") },
    { id: "repositories", label: t("Repositories"), count: repos.length },
    { id: "development", label: t("Development") },
    { id: "settings", label: t("Settings") },
  ];

  let body: ReactNode;
  if (!runtime && NEEDS_RUNTIME.has(tab)) {
    body = (
      <div className={`${PANEL} studio-anim-fade-up flex items-start gap-3 px-4 py-3.5`}>
        <Info size={17} className="mt-0.5 shrink-0 text-ink-subtle" aria-hidden />
        <div>
          <p className="text-[13.5px] font-medium text-ink">{t("Desktop only")}</p>
          <p className="mt-0.5 max-w-[66ch] text-[13px] text-ink-muted">
            {t(
              "Plugins run in the desktop app. Open Harbor on your computer to add and manage them.",
            )}
          </p>
        </div>
      </div>
    );
  } else if (tab === "installed" && detail) {
    body = <PluginDetail key={detailKey} item={detail} onBack={() => setDetailKey(null)} />;
  } else if (tab === "installed") {
    body = (
      <InstalledPane
        plugins={plugins}
        onOpen={(item) => setDetailKey(`${item.adapter.kind}|${item.plugin.id}`)}
        onAdd={() => setAdding("repository")}
      />
    );
  } else if (tab === "addons") {
    body = <AddonsTab onAddLink={() => setAddonUrl("")} />;
  } else if (tab === "services") {
    body = <ServicesPane />;
  } else if (tab === "browse") {
    body = (
      <BrowsePane
        repos={repos}
        repoFilter={repoFilter}
        onRepoFilter={setRepoFilter}
        onAddRepository={() => setAdding("repository")}
      />
    );
  } else if (tab === "catalogs") {
    body = renderCatalogs();
  } else if (tab === "tools") {
    body = <div className="max-w-[880px]">{<VideoSitesTab />}</div>;
  } else if (tab === "repositories") {
    body = (
      <ReposPane
        repos={repos}
        onAdd={() => setAdding("repository")}
        onBrowse={(url) => {
          setRepoFilter(url);
          setTab("browse");
        }}
      />
    );
  } else if (tab === "development") {
    body = <DevPane plugins={plugins} />;
  } else {
    body = <SettingsPane />;
  }

  return (
    <main ref={scrollRef} className="flex-1 overflow-y-auto pb-24">
      <div {...contentDrag} className="mx-auto w-full max-w-[var(--studio-page-max)]">
        <PageHeader
          title={t("Plugins")}
          subtitle={t("{count} installed", { count: plugins.length })}
          actions={
            <>
              {runtime && repos.length > 0 && (
                <Button
                  variant="ghost"
                  icon={checking ? <Spinner /> : <RefreshCw size={15} />}
                  disabled={checking}
                  onClick={() => void checkForUpdates()}
                >
                  {t("Check for updates")}
                </Button>
              )}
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
                  <MenuItem
                    icon={<Store size={15} />}
                    label={t("Add-on store")}
                    onSelect={() => {
                      setMenuOpen(false);
                      setView("addons");
                    }}
                  />
                  <MenuItem
                    icon={<Plus size={15} />}
                    label={t("Add-on link")}
                    onSelect={() => {
                      setMenuOpen(false);
                      setAddonUrl("");
                    }}
                  />
                  <MenuItem
                    icon={<Settings2 size={15} />}
                    label={t("Open in Settings")}
                    onSelect={() => {
                      setMenuOpen(false);
                      openSettings("plugins");
                    }}
                  />
                </MenuSurface>
              </Popover>
              {runtime && (
                <Button
                  variant="primary"
                  icon={<Plus size={15} />}
                  onClick={() => setAdding("repository")}
                >
                  {t("Add plugin")}
                </Button>
              )}
            </>
          }
        >
          <UnderlineTabs<Tab> label={t("Plugins")} tabs={tabs} value={tab} onChange={setTab} />
        </PageHeader>

        <div className="px-[var(--studio-page-x)] pt-5">
          {notice && (
            <div
              role="status"
              className={`${PANEL} studio-anim-fade-in mb-4 px-4 py-2.5 text-[13px] text-ink-muted`}
            >
              {notice}
            </div>
          )}
          <div key={tab} className="studio-anim-fade-in">
            {body}
          </div>
        </div>
      </div>

      <AddDialog
        open={adding !== null}
        initialMode={adding ?? "repository"}
        onClose={() => setAdding(null)}
        onAdded={(message) => {
          setNotice(message);
          setTab("browse");
        }}
        onAddonLink={(url) => setAddonUrl(url)}
      />

      {addonUrl !== null && (
        <AddonInstallModal
          mode={{ kind: "install", url: addonUrl }}
          onClose={() => setAddonUrl(null)}
          onInstall={async (rawUrl, opts) => {
            try {
              const result = await installFromUrl(rawUrl, opts);
              window.dispatchEvent(
                new CustomEvent("harbor:addons-changed", {
                  detail: { id: result.addon.manifest.id, installed: true },
                }),
              );
              setNotice(
                result.replaced
                  ? t("Updated")
                  : result.syncedToStremio
                    ? t("Installed")
                    : t("Installed locally"),
              );
              return { replaced: result.replaced, addon: result.addon };
            } catch (e) {
              setNotice(e instanceof Error ? e.message : t("Install failed."));
              return null;
            }
          }}
        />
      )}
    </main>
  );
}

/** Reads the add-on list only while its tab is open: the read also loads the store's catalogue. */
function AddonsTab({ onAddLink }: { onAddLink: () => void }) {
  const { settings } = useSettings();
  const { installedAddons, loading, refetch } = useAddonsCatalog(settings.showAdultAddons);
  useEffect(() => {
    window.addEventListener("harbor:addons-changed", refetch);
    return () => window.removeEventListener("harbor:addons-changed", refetch);
  }, [refetch]);
  return <AddonsPane installed={installedAddons} loading={loading} onAddLink={onAddLink} />;
}
