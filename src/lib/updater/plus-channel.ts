/**
 * Channel rules for Harbor Plus updates (shared spec: .agent-worktrees/update-channels/SPEC.md).
 * Public = GitHub releases tagged vX.Y.Z. Beta = pre-releases tagged vX.Y.Z-beta.N.
 * Public users see only public releases; Beta users get the newest of both.
 */

export type PlusChannel = "public" | "beta";

export type PlusVersion = { major: number; minor: number; patch: number; beta: number | null };

export type PlusGithubRelease = {
  tag_name?: string | null;
  draft?: boolean;
  prerelease?: boolean;
  body?: string | null;
  html_url?: string | null;
};

export type PlusRelease = {
  tag: string;
  version: string;
  beta: boolean;
  notes: string | null;
  url: string | null;
};

export const PLUS_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

const VERSION = /^(\d{1,9})\.(\d{1,9})\.(\d{1,9})(?:-beta\.(\d{1,9}))?$/;

/** "1.3.0" or "1.3.0-beta.2"; anything else is null. */
export function parsePlusVersion(version: string): PlusVersion | null {
  const m = VERSION.exec(version);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    beta: m[4] === undefined ? null : Number(m[4]),
  };
}

/** Release tags need the leading "v"; tags without it or with another suffix are ignored. */
export function parsePlusTag(tag: string): PlusVersion | null {
  return tag.startsWith("v") ? parsePlusVersion(tag.slice(1)) : null;
}

/** Semver order with the beta prerelease: 1.3.0-beta.1 < 1.3.0-beta.2 < 1.3.0 < 1.3.1-beta.1. */
export function comparePlusVersions(a: PlusVersion, b: PlusVersion): number {
  const d = a.major - b.major || a.minor - b.minor || a.patch - b.patch;
  if (d) return Math.sign(d);
  if (a.beta === b.beta) return 0;
  if (a.beta === null) return 1;
  if (b.beta === null) return -1;
  return Math.sign(a.beta - b.beta);
}

/** Compares two version strings; an unreadable one sorts below any readable one. */
export function comparePlusVersionStrings(a: string, b: string): number {
  const pa = parsePlusVersion(a);
  const pb = parsePlusVersion(b);
  if (!pa || !pb) return pa ? 1 : pb ? -1 : 0;
  return comparePlusVersions(pa, pb);
}

/** The newest release the channel may install, or null. */
export function pickPlusRelease(
  releases: readonly PlusGithubRelease[],
  channel: PlusChannel,
): PlusRelease | null {
  let best: { v: PlusVersion; release: PlusRelease } | null = null;
  for (const r of releases) {
    if (!r || r.draft || typeof r.tag_name !== "string") continue;
    const v = parsePlusTag(r.tag_name);
    if (!v) continue;
    const beta = v.beta !== null || r.prerelease === true;
    if (channel === "public" && beta) continue;
    if (best && comparePlusVersions(v, best.v) <= 0) continue;
    best = {
      v,
      release: {
        tag: r.tag_name,
        version: r.tag_name.slice(1),
        beta,
        notes: typeof r.body === "string" && r.body.trim() ? r.body : null,
        url: typeof r.html_url === "string" ? r.html_url : null,
      },
    };
  }
  return best?.release ?? null;
}

/** An automatic check runs at most every 6 hours, and never while something is playing. */
export function plusAutoCheckDue(
  lastCheckAt: number | null,
  now: number,
  playing: boolean,
): boolean {
  if (playing) return false;
  if (lastCheckAt === null || !Number.isFinite(lastCheckAt) || lastCheckAt > now) return true;
  return now - lastCheckAt >= PLUS_CHECK_INTERVAL_MS;
}
