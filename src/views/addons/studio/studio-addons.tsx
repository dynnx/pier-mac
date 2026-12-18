import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowUpDown, MoreHorizontal, Plus, RefreshCw, Settings2, EyeOff } from "lucide-react";
import { useEscape } from "@/components/modal-shell";
import {
  Button,
  Chip,
  IconButton,
  MenuItem,
  PageHeader,
  Popover,
  SearchField,
  UnderlineTabs,
} from "@/components/studio";
import type { AddonCover } from "@/lib/addons-store/link-kind";
import type { ResolvedAddon } from "@/lib/addons-store/store";
import { useT } from "@/lib/i18n";
import { loadPluginKinds, pluginKinds } from "@/lib/plugins";
import { schedulePluginAutoCheck } from "@/lib/plugins/auto-check";
import { useSessionState } from "@/lib/session-state";
import { useSettings } from "@/lib/settings";
import { readLink, siteFromOffer, type SiteOffer } from "@/lib/video-sites/install";
import { nativeSiteFetch } from "@/lib/video-sites/native-fetch";
import { checkSiteVersions } from "@/lib/video-sites/sites";
import { loadSites, saveSite, sitesSync, type InstalledSite } from "@/lib/video-sites/store";
import { useView } from "@/lib/view";
import { useContentDrag } from "@/lib/window-drag";
import { PluginDetail } from "@/views/plugins/studio/plugin-detail";
import {
  Spinner,
  canRunPlugins,
  usePluginData,
  type PluginItem,
} from "@/views/plugins/studio/shared";
import { PluginSettingsModal } from "@/views/settings/plugins-panel/plugin-settings-modal";
import { installErrorText } from "@/views/video-sites/copy";
import { OfferModal, SiteSettingsModal } from "@/views/video-sites/settings-tab";
import type { Tab } from "../addons-types";
import { AddLinkDialog } from "./add-link";
import { BROWSABLE, FindMore } from "./find-more";
import { InstalledList, useInstalledRows } from "./installed";
import { COVERS, coverLabel } from "./words";

/** Always offered, installed or not: the four things Harbor is for. */
const MAIN: AddonCover[] = ["video", "anime", "manga", "books"];

const keyOf = (item: PluginItem) => `${item.adapter.kind}|${item.plugin.id}`;

/** Every add-on Harbor can use, whatever app it was first made for, on one page. */
export function StudioAddons({
  scrollRef,
  tab,
  onTab,
  query,
  onQuery,
  installed,
  installedIds,
  authKey,
  onOpen,
  onUninstall,
  onManage,
  onReorder,
  onAskAge,
  onAddStremio,
  onRefetch,
  showToast,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  tab: Tab;
  onTab: (tab: Tab) => void;
  query: string;
  onQuery: (query: string) => void;
  installed: ResolvedAddon[];
  installedIds: Set<string>;
  authKey: string | null;
  onOpen: (id: string) => void;
  onUninstall: (r: ResolvedAddon) => Promise<void>;
  onManage: (r: ResolvedAddon) => void;
  onReorder: () => void;
  onAskAge: () => void;
  onAddStremio: (url: string) => void;
  onRefetch: () => void;
  showToast: (
    kind: "ok" | "error",
    text: string,
    addon?: { id: string; name: string; logo?: string | null },
  ) => void;
}) {
  const t = useT();
  const { settings, update } = useSettings();
  const { openSettings } = useView();
  const contentDrag = useContentDrag();
  const runtime = canRunPlugins();
  const { plugins, repos } = usePluginData();
  const [filter, setFilter] = useSessionState<AddonCover | null>("addons.studio.filter", null);
  const [detailKey, setDetailKey] = useSessionState<string | null>("addons.studio.detail", null);
  const [onlyRepo, setOnlyRepo] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [pluginSettings, setPluginSettings] = useState<string | null>(null);
  const [siteSettings, setSiteSettings] = useState<string | null>(null);
  const [siteOffer, setSiteOffer] = useState<SiteOffer | null>(null);
  const [checking, setChecking] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // The app's own key handling takes Escape before the shared menu hears it.
  useEscape(() => setMenuOpen(false), menuOpen);
  const mineTab = tab === "installed";

  useEffect(() => {
    if (!runtime) return;
    void loadPluginKinds();
    schedulePluginAutoCheck(settings.pluginsAutoCheck);
    if (settings.pluginsAutoCheck) void checkSiteVersions();
  }, [runtime, settings.pluginsAutoCheck]);

  const acceptSite = async (offer: SiteOffer) => {
    const site = siteFromOffer(offer, Date.now());
    await saveSite(site);
    showToast("ok", t("Updated"), { id: site.id, name: site.config.name });
  };

  const updateSite = async (site: InstalledSite) => {
    try {
      const got = await readLink(site.configUrl, await loadSites(), nativeSiteFetch);
      if (got.kind !== "offer") return;
      // An update that asks for nothing new was already agreed to.
      if (!got.offer.newAddresses.length && got.offer.signature === site.signature)
        await acceptSite(got.offer);
      else setSiteOffer(got.offer);
    } catch (problem) {
      showToast("error", installErrorText(t, problem));
    }
  };

  const rows = useInstalledRows(installed, plugins, {
    onOpenAddon: onOpen,
    onManageAddon: onManage,
    onRemoveAddon: onUninstall,
    onOpenPlugin: (item) => setDetailKey(keyOf(item)),
    onPluginSettings: (item) => setPluginSettings(keyOf(item)),
    onSiteSettings: (site) => setSiteSettings(site.id),
    onUpdateSite: updateSite,
  });

  const detail = detailKey ? plugins.find((item) => keyOf(item) === detailKey) : undefined;
  const itemWithSettings = plugins.find((item) => keyOf(item) === pluginSettings);
  const siteWithSettings = sitesSync().find((site) => site.id === siteSettings);

  const chips = COVERS.filter(
    (cover) =>
      MAIN.includes(cover) ||
      (mineTab ? rows.some((row) => row.covers.includes(cover)) : BROWSABLE.includes(cover)),
  );
  // A filter with nothing left behind it falls back to everything.
  const shownFilter = filter && chips.includes(filter) ? filter : null;

  const toTop = () => scrollRef.current?.scrollTo({ top: 0 });
  const goTo = (next: Tab) => {
    onTab(next);
    setDetailKey(null);
    setOnlyRepo(null);
    toTop();
  };

  const checkForUpdates = async () => {
    setChecking(true);
    try {
      await Promise.allSettled([
        ...repos.map(({ repo, adapter }) => adapter.refreshRepo(repo.url)),
        checkSiteVersions({ force: true }),
      ]);
      const ready =
        pluginKinds()
          .flatMap((adapter) => adapter.plugins())
          .filter((plugin) => plugin.updateVersion).length +
        sitesSync().filter((site) => site.newVersion !== null).length;
      showToast(
        "ok",
        ready
          ? t(ready === 1 ? "{count} update available" : "{count} updates available", {
              count: ready,
            })
          : t("Everything is up to date."),
      );
    } finally {
      setChecking(false);
    }
  };

  const pick = (action: () => void) => () => {
    setMenuOpen(false);
    action();
  };

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto pb-24">
      <div {...contentDrag} className="mx-auto w-full max-w-[var(--studio-page-max)]">
        <PageHeader
          title={t("Add-ons")}
          actions={
            <>
              <SearchField
                value={query}
                onChange={(next) => {
                  onQuery(next);
                  setDetailKey(null);
                }}
                placeholder={t("Search add-ons")}
                className="w-[190px] min-[1100px]:w-[260px]"
              />
              <div ref={menuRef}>
                <IconButton
                  label={t("More")}
                  icon={checking ? <Spinner size={16} /> : <MoreHorizontal size={17} />}
                  onClick={() => setMenuOpen((open) => !open)}
                />
              </div>
              <Popover
                anchorRef={menuRef}
                open={menuOpen}
                onClose={() => setMenuOpen(false)}
                width={330}
              >
                {runtime && (
                  <MenuItem
                    icon={<RefreshCw size={15} />}
                    label={t("Check for updates")}
                    disabled={checking}
                    onSelect={pick(() => void checkForUpdates())}
                  />
                )}
                {installed.length > 1 && (
                  <MenuItem
                    icon={<ArrowUpDown size={15} />}
                    label={t("Change the order of Stremio add-ons")}
                    onSelect={pick(onReorder)}
                  />
                )}
                <MenuItem
                  icon={<EyeOff size={15} />}
                  label={t("Show adult add-ons")}
                  checked={!!settings.showAdultAddons}
                  onSelect={pick(() =>
                    settings.showAdultAddons ? update({ showAdultAddons: false }) : onAskAge(),
                  )}
                />
                <MenuItem
                  icon={<Settings2 size={15} />}
                  label={t("Open in Settings")}
                  onSelect={pick(() => openSettings("plugins"))}
                />
              </Popover>
              <Button variant="primary" icon={<Plus size={15} />} onClick={() => setAdding(true)}>
                {t("Add")}
              </Button>
            </>
          }
        >
          <UnderlineTabs<"installed" | "find">
            label={t("Add-ons")}
            tabs={[
              { id: "installed", label: t("Installed"), count: rows.length },
              { id: "find", label: t("Find more") },
            ]}
            value={mineTab ? "installed" : "find"}
            onChange={(next) => goTo(next === "installed" ? "installed" : "browse")}
          />
        </PageHeader>

        <div className="px-[var(--studio-page-x)] pt-5">
          {detail && mineTab ? (
            <PluginDetail
              key={detailKey}
              item={detail}
              backLabel={t("Add-ons")}
              onBack={() => setDetailKey(null)}
            />
          ) : (
            <>
              {!onlyRepo && (
                <div
                  role="group"
                  aria-label={t("Filters")}
                  data-tv-nav-zone=""
                  className="mb-4 flex flex-wrap gap-2"
                >
                  {[null, ...chips].map((cover) => (
                    <Chip
                      key={cover ?? "all"}
                      label={cover ? coverLabel(t, cover) : t("All")}
                      selected={shownFilter === cover}
                      onClick={() => setFilter(cover)}
                      className="text-[14px]!"
                    />
                  ))}
                </div>
              )}
              {mineTab ? (
                <InstalledList
                  rows={rows}
                  filter={shownFilter}
                  search={query}
                  onFindMore={
                    <Button
                      onClick={() =>
                        shownFilter === null || BROWSABLE.includes(shownFilter)
                          ? goTo("browse")
                          : setAdding(true)
                      }
                    >
                      {t("Find more")}
                    </Button>
                  }
                />
              ) : (
                <FindMore
                  filter={shownFilter}
                  search={query}
                  repos={repos}
                  onlyRepo={onlyRepo}
                  onLeaveRepo={() => setOnlyRepo(null)}
                  onAdd={() => setAdding(true)}
                  community={{
                    installedIds,
                    allowAdult: !!settings.showAdultAddons,
                    authKey,
                    onOpen,
                    onRefetch,
                  }}
                />
              )}
            </>
          )}
        </div>
      </div>

      {adding && (
        <AddLinkDialog
          onClose={() => setAdding(false)}
          onStremio={(url) => {
            setAdding(false);
            onAddStremio(url);
          }}
          onAdded={(text, name) => {
            setAdding(false);
            setFilter(null);
            onQuery("");
            goTo("installed");
            showToast("ok", text, { id: name, name });
          }}
          onList={(url) => {
            setAdding(false);
            onQuery("");
            goTo("browse");
            setOnlyRepo(url);
          }}
        />
      )}
      {itemWithSettings && (
        <PluginSettingsModal
          plugin={itemWithSettings.plugin}
          adapter={itemWithSettings.adapter}
          onClose={() => setPluginSettings(null)}
        />
      )}
      {siteWithSettings && (
        <SiteSettingsModal
          key={siteWithSettings.id}
          site={siteWithSettings}
          onClose={() => setSiteSettings(null)}
        />
      )}
      {siteOffer && (
        <OfferModal
          offer={siteOffer}
          onClose={() => setSiteOffer(null)}
          onAccept={() => {
            setSiteOffer(null);
            acceptSite(siteOffer).catch((problem) =>
              showToast("error", installErrorText(t, problem)),
            );
          }}
        />
      )}
    </div>
  );
}
