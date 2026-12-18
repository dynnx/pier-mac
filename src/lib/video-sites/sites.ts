import { useEffect, useMemo, useSyncExternalStore } from "react";
import { listedVersion } from "./install";
import { nativeSiteFetch } from "./native-fetch";
import { loadSites, saveSite, sitesSync, subscribeSites, type InstalledSite } from "./store";

const DAY = 24 * 60 * 60_000;
let asked = false;

/** Every installed site, the ones turned off included. For the places that manage them. */
export function useInstalledSites(): InstalledSite[] {
  const sites = useSyncExternalStore(subscribeSites, sitesSync, sitesSync);
  useEffect(() => {
    if (asked) return;
    asked = true;
    void loadSites();
  }, []);
  return sites;
}

/** The sites to show and play from. */
export function useVideoSites(): InstalledSite[] {
  const sites = useInstalledSites();
  return useMemo(() => (sites.some((s) => s.off) ? sites.filter((s) => !s.off) : sites), [sites]);
}

let checking: Promise<void> | null = null;

/** Looks for newer versions. Nothing is installed; a site only learns that one is waiting. */
export function checkSiteVersions({ force = false } = {}): Promise<void> {
  checking ??= (async () => {
    for (const { id } of await loadSites()) {
      const before = sitesSync().find((s) => s.id === id);
      if (!before || (!force && Date.now() - before.checkedAt < DAY)) continue;
      const version = await listedVersion(before, nativeSiteFetch);
      const site = sitesSync().find((s) => s.id === id);
      if (version === null || !site || site !== before) continue;
      await saveSite({
        ...site,
        checkedAt: Date.now(),
        newVersion: version > site.config.version ? version : null,
      });
    }
  })().finally(() => {
    checking = null;
  });
  return checking;
}
