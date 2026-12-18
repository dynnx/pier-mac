import { useSyncExternalStore } from "react";
import { durableSetItem } from "@/lib/durable-store";

/**
 * Download profiles: named lists of conditions that decide which releases a download may pick.
 * `scope` says where a profile applies without being selected; "selected" profiles apply only
 * to rules that pick them.
 */
export type ProfileScope = "all" | "automatic" | "manual" | "selected";

export type ProfileCondition =
  | { id: string; kind: "maxResolution"; value: number }
  | { id: string; kind: "minResolution"; value: number }
  | { id: string; kind: "prefer" | "avoid" | "require" | "block"; value: string };

export type DownloadProfile = {
  id: string;
  name: string;
  scope: ProfileScope;
  conditions: ProfileCondition[];
  createdAt: number;
};

export type ProfileVerdict = {
  allowed: boolean;
  score: number;
  /** Condition ids that rejected the release. */
  failed: string[];
  /** Condition ids that matched (preferred, avoided or required terms present). */
  matched: string[];
};

export const RESOLUTION_CHOICES = [2160, 1080, 720, 480] as const;

const KEY = "harbor.auto-download.v1.profiles";
const PREFER_POINTS = 10;

let profiles: DownloadProfile[] = load();
const listeners = new Set<() => void>();

function isScope(value: unknown): value is ProfileScope {
  return value === "all" || value === "automatic" || value === "manual" || value === "selected";
}

function normalizeCondition(raw: unknown): ProfileCondition | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as { id?: unknown; kind?: unknown; value?: unknown };
  const id = typeof c.id === "string" && c.id ? c.id : randomId();
  if (c.kind === "maxResolution" || c.kind === "minResolution") {
    return typeof c.value === "number" && c.value > 0 ? { id, kind: c.kind, value: c.value } : null;
  }
  if (c.kind === "prefer" || c.kind === "avoid" || c.kind === "require" || c.kind === "block") {
    const value = typeof c.value === "string" ? c.value.trim() : "";
    return value ? { id, kind: c.kind, value } : null;
  }
  return null;
}

function normalize(raw: unknown): DownloadProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Partial<DownloadProfile>;
  if (typeof p.id !== "string" || !p.id) return null;
  return {
    id: p.id,
    name: typeof p.name === "string" ? p.name : "",
    scope: isScope(p.scope) ? p.scope : "selected",
    conditions: Array.isArray(p.conditions)
      ? p.conditions.flatMap((c) => normalizeCondition(c) ?? [])
      : [],
    createdAt: typeof p.createdAt === "number" ? p.createdAt : Date.now(),
  };
}

function load(): DownloadProfile[] {
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.flatMap((p) => normalize(p) ?? []) : [];
  } catch {
    return [];
  }
}

function persist(next: DownloadProfile[]): void {
  durableSetItem(KEY, JSON.stringify(next));
  profiles = next;
  listeners.forEach((l) => l());
}

export function randomId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function profileList(): DownloadProfile[] {
  return profiles;
}

export function profileById(id: string | null | undefined): DownloadProfile | null {
  return id ? (profiles.find((p) => p.id === id) ?? null) : null;
}

/** Adds the profile, or replaces the stored one with the same id. */
export function saveProfile(profile: DownloadProfile): void {
  const clean = normalize(profile);
  if (!clean) return;
  const exists = profiles.some((p) => p.id === clean.id);
  persist(exists ? profiles.map((p) => (p.id === clean.id ? clean : p)) : [...profiles, clean]);
}

export function removeProfile(id: string): void {
  persist(profiles.filter((p) => p.id !== id));
}

/** The profiles that apply to a download: scoped ones plus the rule's own pick. */
export function profilesFor(
  kind: "automatic" | "manual",
  selectedId?: string | null,
): DownloadProfile[] {
  return profiles.filter((p) => p.id === selectedId || p.scope === "all" || p.scope === kind);
}

/** The vertical resolution a release name claims, or null when it names none. */
export function heightFromText(text: string): number | null {
  const s = text.toLowerCase();
  if (/\b(2160p|4k|uhd)\b/.test(s)) return 2160;
  if (/\b1440p\b/.test(s)) return 1440;
  if (/\b1080[pi]\b/.test(s)) return 1080;
  if (/\b720p\b/.test(s)) return 720;
  if (/\b(576p|480p|sd|dvdrip)\b/.test(s)) return 480;
  return null;
}

function normalizeText(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[._\-[\]()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
}

function hasTerm(haystack: string, term: string): boolean {
  const needle = normalizeText(term).trim();
  return needle.length > 0 && haystack.includes(` ${needle} `);
}

/**
 * Checks one release against the profiles. `height` is the parsed resolution when the caller
 * has one; otherwise it is read from the text.
 */
export function evaluateRelease(
  list: readonly DownloadProfile[],
  text: string,
  height: number | null = heightFromText(text),
): ProfileVerdict {
  const haystack = normalizeText(text);
  const verdict: ProfileVerdict = { allowed: true, score: 0, failed: [], matched: [] };
  for (const profile of list) {
    for (const c of profile.conditions) {
      switch (c.kind) {
        case "maxResolution":
          if (height != null && height > c.value) verdict.failed.push(c.id);
          break;
        case "minResolution":
          if (height == null || height < c.value) verdict.failed.push(c.id);
          break;
        case "require":
          if (hasTerm(haystack, c.value)) verdict.matched.push(c.id);
          else verdict.failed.push(c.id);
          break;
        case "block":
          if (hasTerm(haystack, c.value)) verdict.failed.push(c.id);
          break;
        case "prefer":
          if (hasTerm(haystack, c.value)) {
            verdict.matched.push(c.id);
            verdict.score += PREFER_POINTS;
          }
          break;
        case "avoid":
          if (hasTerm(haystack, c.value)) {
            verdict.matched.push(c.id);
            verdict.score -= PREFER_POINTS;
          }
          break;
      }
    }
  }
  verdict.allowed = verdict.failed.length === 0;
  return verdict;
}

export function subscribeProfiles(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useDownloadProfiles(): DownloadProfile[] {
  return useSyncExternalStore(
    subscribeProfiles,
    () => profiles,
    () => profiles,
  );
}
