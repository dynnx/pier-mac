import { getUiLanguage } from "@/lib/i18n";

export const inputClass =
  "h-9 min-w-0 rounded-[var(--studio-radius-md)] border border-edge bg-elevated px-3 text-[13px] text-ink outline-none transition-colors placeholder:text-ink-subtle focus:border-ink-subtle";

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

/** "13 minutes ago" or "in 2 minutes" in the interface language. */
export function relativeFromNow(ts: number, now = Date.now()): string {
  const delta = ts - now;
  const fmt = new Intl.RelativeTimeFormat(getUiLanguage(), { numeric: "auto" });
  for (const [unit, ms] of UNITS) {
    if (Math.abs(delta) >= ms) return fmt.format(Math.round(delta / ms), unit);
  }
  return fmt.format(0, "minute");
}

/** "15 minutes", "3 hours" in the interface language. */
export function durationLabel(minutes: number): string {
  const lang = getUiLanguage();
  if (minutes % 1440 === 0)
    return new Intl.NumberFormat(lang, { style: "unit", unit: "day", unitDisplay: "long" }).format(
      minutes / 1440,
    );
  if (minutes % 60 === 0)
    return new Intl.NumberFormat(lang, { style: "unit", unit: "hour", unitDisplay: "long" }).format(
      minutes / 60,
    );
  return new Intl.NumberFormat(lang, { style: "unit", unit: "minute", unitDisplay: "long" }).format(
    minutes,
  );
}

export function episodeCode(season: number | null, episode: number | null): string {
  if (season == null || episode == null) return "";
  return `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`;
}

export function folderName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
}
