import { invoke } from "@tauri-apps/api/core";
import { Update } from "@tauri-apps/plugin-updater";
import { mediaSessionOpen } from "@/lib/media-session";
import { normalUpdateChannel } from "./channel";
import {
  pickPlusRelease,
  plusAutoCheckDue,
  type PlusChannel,
  type PlusGithubRelease,
  type PlusRelease,
} from "./plus-channel";
import { GITHUB_RELEASES_API_URL } from "./release-links";

const LAST_CHECK_KEY = "harbor.plus.update.lastCheck.v1";

/** Harbor Plus keeps upstream's stored channel: "stable" is shown as Public. */
export function plusChannel(): PlusChannel {
  return normalUpdateChannel() === "beta" ? "beta" : "public";
}

function readLastCheck(): number | null {
  try {
    const value = Number(localStorage.getItem(LAST_CHECK_KEY));
    return value > 0 ? value : null;
  } catch {
    return null;
  }
}

function markChecked(): void {
  try {
    localStorage.setItem(LAST_CHECK_KEY, String(Date.now()));
  } catch {
    /* private mode: the next launch checks again */
  }
}

export function plusAutoCheckAllowed(): boolean {
  return plusAutoCheckDue(readLastCheck(), Date.now(), mediaSessionOpen());
}

async function fetchReleases(timeoutMs: number): Promise<PlusGithubRelease[]> {
  const { fetch } = await import("@tauri-apps/plugin-http");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // GitHub answers 403 without a User-Agent.
    const res = await fetch(`${GITHUB_RELEASES_API_URL}?per_page=20`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "Harbor" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`GitHub releases ${res.status}`);
    const json: unknown = await res.json();
    if (!Array.isArray(json)) throw new Error("GitHub releases: unexpected response");
    return json as PlusGithubRelease[];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Finds the newest release for the chosen channel and checks its latest.json natively
 * (`plus_update_check`), which verifies it with the Harbor Plus key. The returned `Update`
 * downloads and installs like one from the plugin's own `check`.
 */
export async function checkPlusUpdate(
  timeoutMs = 15_000,
): Promise<{ update: Update; release: PlusRelease } | null> {
  // Counted when it starts, so an offline Mac or a missing repo is not asked every half hour.
  markChecked();
  const release = pickPlusRelease(await fetchReleases(timeoutMs), plusChannel());
  if (!release) return null;
  const metadata = await invoke<ConstructorParameters<typeof Update>[0] | null>(
    "plus_update_check",
    { tag: release.tag, timeoutMs },
  );
  if (!metadata) return null;
  return { update: new Update(metadata), release };
}
