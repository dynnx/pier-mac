import { useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Chip, IconButton, Popover } from "@/components/studio";
import { useT, useUiLanguage } from "@/lib/i18n";
import { dayLabel, dayStart } from "./studio-guide";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const DAYS_BACK = 1;
const DAYS_AHEAD = 3;

/** "‹ 📅 Today, 11:00 ▾ ›": pages the guide by an hour, or jumps to a day and hour. */
export function StudioTimePicker({
  windowStart,
  nowMs,
  onChange,
}: {
  windowStart: number;
  nowMs: number;
  /** `null` goes back to following the current time. */
  onChange: (start: number | null) => void;
}) {
  const t = useT();
  const locale = useUiLanguage();
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const min = dayStart(nowMs) - DAYS_BACK * DAY_MS;
  const max = dayStart(nowMs) + (DAYS_AHEAD + 1) * DAY_MS - HOUR_MS;
  const hourFmt = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });
  const label = `${dayLabel(windowStart, nowMs, locale, t)}, ${hourFmt.format(new Date(windowStart))}`;
  const shift = (delta: number) => {
    const next = Math.min(max, Math.max(min, windowStart + delta));
    onChange(next);
  };
  const selectedDay = dayStart(windowStart);
  const days = Array.from({ length: DAYS_BACK + DAYS_AHEAD + 1 }, (_, i) => min + i * DAY_MS);
  const hour = new Date(windowStart).getHours();

  return (
    <div className="flex shrink-0 items-center gap-1">
      <IconButton
        label={t("Earlier")}
        size="sm"
        icon={<ChevronLeft size={16} className="dir-icon" />}
        disabled={windowStart <= min}
        onClick={() => shift(-HOUR_MS)}
      />
      <button
        ref={anchorRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 items-center gap-2 rounded-full bg-elevated px-3 text-[13px] font-medium text-ink transition-colors hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
      >
        <CalendarDays size={14} aria-hidden className="text-ink-muted" />
        <span className="tabular-nums">{label}</span>
        <ChevronDown size={14} aria-hidden className="text-ink-muted" />
      </button>
      <IconButton
        label={t("Later")}
        size="sm"
        icon={<ChevronRight size={16} className="dir-icon" />}
        disabled={windowStart >= max}
        onClick={() => shift(HOUR_MS)}
      />
      <Popover anchorRef={anchorRef} open={open} onClose={() => setOpen(false)} width={300}>
        <div className="flex flex-col gap-3 p-2">
          <div className="flex flex-wrap gap-1.5">
            {days.map((d) => (
              <Chip
                key={d}
                label={dayLabel(d, nowMs, locale, t)}
                selected={d === selectedDay}
                onClick={() => onChange(Math.min(max, Math.max(min, d + hour * HOUR_MS)))}
              />
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {Array.from({ length: 24 }, (_, h) => {
              const at = selectedDay + h * HOUR_MS;
              const selected = h === hour;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => {
                    onChange(at);
                    setOpen(false);
                  }}
                  className={`h-8 rounded-[var(--studio-radius-md)] text-[12.5px] tabular-nums transition-colors ${
                    selected
                      ? "bg-[var(--studio-primary-bg)] text-[var(--studio-primary-ink)]"
                      : "text-ink-muted hover:bg-[var(--studio-hover)] hover:text-ink"
                  }`}
                >
                  {hourFmt.format(new Date(at))}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setOpen(false);
            }}
            className="h-8 rounded-full bg-raised text-[13px] font-medium text-ink transition-colors hover:bg-[var(--studio-hover)]"
          >
            {t("Now")}
          </button>
        </div>
      </Popover>
    </div>
  );
}
