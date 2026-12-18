import { invoke } from "@tauri-apps/api/core";
import { useSyncExternalStore } from "react";

export type InstallFeatureKey = "plugins" | "games" | "music" | "ebook" | "manga";
export type InstallFeatures = Record<InstallFeatureKey, boolean>;

/** The desktop app ships with Music and eBooks; both still wait for the app to say otherwise. */
const DEFAULTS: InstallFeatures = {
  plugins: true,
  games: true,
  music: true,
  ebook: true,
  manga: true,
};

let snapshot: InstallFeatures = DEFAULTS;
// Before the first read, a server page already knows its answer.
const initial = (): InstallFeatures => (onServer() ? ON_SERVER : DEFAULTS);
let loading: Promise<void> | null = null;
let ready = false;
const listeners = new Set<() => void>();

/** Harbor Server is a browser: Games and Music need the installed app. boot.ts sets the global. */
const onServer = () => typeof window !== "undefined" && window.__HARBOR_SERVER__ != null;
const ON_SERVER: InstallFeatures = { ...DEFAULTS, games: false, music: false };

export async function readInstallFeatures(): Promise<InstallFeatures> {
  if (onServer()) return ON_SERVER;
  const value = await invoke<Partial<InstallFeatures>>("install_features");
  return { ...DEFAULTS, ...value };
}

export function getInstallFeatures(): InstallFeatures {
  loadInstallFeatures();
  return ready ? snapshot : initial();
}

function publish(next: InstallFeatures) {
  snapshot = next;
  ready = true;
  listeners.forEach((listener) => listener());
}

/** One read per session. Native availability combines compiled components and the install
 * marker; older builds and web previews use the defaults above. */
export function loadInstallFeatures(): Promise<void> {
  if (loading) return loading;
  loading = readInstallFeatures()
    .then(publish)
    .catch(() => {
      loading = null; // web preview or an older build: let the next mount try again
      if (!ready) publish(initial());
    });
  return loading;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  loadInstallFeatures();
  return () => {
    listeners.delete(listener);
  };
}

export function useInstallFeatures(): InstallFeatures {
  return useSyncExternalStore(
    subscribe,
    () => (ready ? snapshot : initial()),
    () => DEFAULTS,
  );
}

/** Prevent Music startup work until native component availability is known. */
export function useInstallFeaturesReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => ready,
    () => false,
  );
}
