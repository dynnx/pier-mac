import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useT, useUiLanguage } from "@/lib/i18n";
import { detectLayout, type Layout } from "@/lib/gamepad/layout";
import { PLAYER_BUTTON } from "@/lib/gamepad/mapping";
import type { GpButton } from "@/lib/gamepad/protocol";
import { useGamepads } from "@/lib/gamepad/store";
import {
  SEEK_STEP_MAX_SEC,
  SEEK_STEP_MIN_SEC,
  sanitizeSeekStep,
} from "@/lib/seek-step";
import { useSettings } from "@/lib/settings";
import type { Settings } from "@/lib/settings/types";
import {
  HOTKEYS,
  HOTKEY_MAP,
  HOTKEY_OFF,
  bindingsOverlap,
  digitGroup,
  digitModifier,
  effectiveBinding,
  eventToBinding,
  formatHotkeyBinding,
  isModifierOnly,
  sharesKeys,
  type HotkeyId,
} from "@/lib/hotkeys";
import { Button, Dialog, SegmentedPills, Toggle } from "@/components/studio";

export type PreferencesTab = "keys" | "subtitles" | "translation" | "general";

const COLORS = [
  "#FFFFFF",
  "#FFE600",
  "#00E5FF",
  "#7CFF6B",
  "#FF8BD1",
  "#000000",
];
const OUTLINE_COLORS = ["#000000", "#1F1F1F", "#3A3A3A", "#FFFFFF"];

type Draft = Partial<Settings>;

/** The seek hotkeys whose step can be set inline on their row. */
const SEEK_STEP_KEY: Partial<Record<HotkeyId, keyof Settings>> = {
  playerSeekBack10: "seekBackStepSec",
  playerSeekForward10: "seekForwardStepSec",
  playerSeekBackShort: "seekBackStepShortSec",
  playerSeekForwardShort: "seekForwardStepShortSec",
  playerSeekBack30: "seekBackStepLongSec",
  playerSeekForward30: "seekForwardStepLongSec",
};

const PAD_LABEL: Record<Layout, Partial<Record<GpButton, string>>> = {
  xbox: {
    south: "A",
    east: "B",
    west: "X",
    north: "Y",
    lb: "LB",
    rb: "RB",
    lt: "LT",
    rt: "RT",
  },
  ps: {
    south: "✕",
    east: "○",
    west: "□",
    north: "△",
    lb: "L1",
    rb: "R1",
    lt: "L2",
    rt: "R2",
  },
};
const DPAD_ARROW: Partial<Record<GpButton, string>> = {
  dup: "↑",
  ddown: "↓",
  dleft: "←",
  dright: "→",
};

/** The controller button that sends a binding's key in the player, if any. */
function padButtonFor(binding: string, layout: Layout): string | null {
  const want = binding.toLowerCase();
  for (const [button, key] of Object.entries(PLAYER_BUTTON) as [
    GpButton,
    { key: string },
  ][]) {
    const name = key.key === " " ? "space" : key.key.toLowerCase();
    if (name !== want) continue;
    const label = PAD_LABEL[layout][button];
    if (label) return label;
    const arrow = DPAD_ARROW[button];
    if (arrow) return `✚ ${arrow}`;
  }
  return null;
}

function listToText(v: string[] | undefined): string {
  return (v ?? []).join(", ");
}
function textToList(v: string): string[] {
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Player preferences in one place, as in the reference: keyboard shortcuts, subtitles and audio,
 * translation and general playback. Changes collect in a draft and apply on Save.
 */
export function StudioPreferences({
  initialTab,
  onClose,
}: {
  initialTab: PreferencesTab;
  onClose: () => void;
}) {
  const t = useT();
  const { settings, update } = useSettings();
  const [tab, setTab] = useState<PreferencesTab>(initialTab);
  const [draft, setDraft] = useState<Draft>({});
  const [keys, setKeys] = useState<Record<string, string>>(() => ({
    ...settings.hotkeys,
  }));
  const [capturing, setCapturing] = useState<HotkeyId | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);

  const value = <K extends keyof Settings>(k: K): Settings[K] =>
    (k in draft ? draft[k] : settings[k]) as Settings[K];
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));

  const playerKeys = useMemo(
    () => HOTKEYS.filter((h) => h.scope === "Player"),
    [],
  );
  const gamepads = useGamepads();
  const padLayout: Layout = detectLayout(gamepads.map((g) => g.name)) ?? "xbox";
  const language = useUiLanguage();
  const secondUnit = useMemo(() => {
    try {
      return (
        new Intl.NumberFormat(language, {
          style: "unit",
          unit: "second",
          unitDisplay: "narrow",
        })
          .formatToParts(1)
          .find((part) => part.type === "unit")
          ?.value.trim() ?? "s"
      );
    } catch {
      return "s";
    }
  }, [language]);

  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setCapturing(null);
        setConflict(null);
        return;
      }
      if (isModifierOnly(e)) return;
      if (e.key === "Backspace" || e.key === "Delete") {
        setKeys((k) => ({ ...k, [capturing]: HOTKEY_OFF }));
        setCapturing(null);
        setConflict(null);
        return;
      }
      const binding = digitGroup(capturing)
        ? digitModifier(e)
        : eventToBinding(e);
      if (binding == null) return;
      const dupe = HOTKEYS.find(
        (h) =>
          h.id !== capturing &&
          sharesKeys(h.scope, HOTKEY_MAP[capturing].scope) &&
          bindingsOverlap(
            capturing,
            binding,
            h.id,
            effectiveBinding(h.id, keys),
          ),
      );
      if (dupe) {
        setConflict(t("Already used by {name}", { name: t(dupe.label) }));
        return;
      }
      setKeys((k) => {
        const next = { ...k };
        if (binding === HOTKEY_MAP[capturing].defaultBinding)
          delete next[capturing];
        else next[capturing] = binding;
        return next;
      });
      setConflict(null);
      setCapturing(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [capturing, keys, t]);

  const resetAll = () => {
    if (tab === "keys") {
      setKeys((k) => {
        const next = { ...k };
        for (const h of playerKeys) delete next[h.id];
        return next;
      });
      setCapturing(null);
      setConflict(null);
      return;
    }
    setDraft({});
  };

  const save = () => {
    update({ ...draft, hotkeys: keys });
    onClose();
  };

  const tabs = [
    { id: "keys" as const, label: t("Keyboard shortcuts") },
    { id: "subtitles" as const, label: t("Subtitles and audio") },
    { id: "translation" as const, label: t("Translation") },
    { id: "general" as const, label: t("General") },
  ];

  return (
    <Dialog
      onClose={onClose}
      title={t("Preferences")}
      width={760}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={resetAll}>
            {t("Reset all")}
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" size="sm" onClick={save}>
            {t("Save")}
          </Button>
        </>
      }
    >
      <SegmentedPills
        options={tabs}
        value={tab}
        onChange={(id) => {
          setTab(id);
          setCapturing(null);
          setConflict(null);
        }}
        label={t("Preferences")}
        size="sm"
        className="mb-4"
      />
      <div key={tab} className="studio-player-page-in min-h-[360px]">
        {tab === "keys" && (
          <div className="flex flex-col">
            <p className="mb-2 text-[12.5px] text-ink-muted">
              {t(
                "Click a key to change it. Backspace removes it, Escape cancels.",
              )}
            </p>
            {conflict && (
              <p className="mb-2 text-[12.5px] text-danger">{conflict}</p>
            )}
            <div className="flex flex-col gap-1">
              {playerKeys.map((h) => {
                const binding = effectiveBinding(h.id, keys);
                const listening = capturing === h.id;
                const pad =
                  binding === HOTKEY_OFF
                    ? null
                    : padButtonFor(binding, padLayout);
                const stepKey = SEEK_STEP_KEY[h.id];
                return (
                  <div key={h.id} className="flex min-h-9 items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
                      {t(h.label)}
                    </span>
                    {stepKey && (
                      <label className="flex h-7 shrink-0 items-center gap-1 rounded-[8px] bg-raised pe-2 text-[12.5px] text-ink-muted">
                        <input
                          type="number"
                          inputMode="decimal"
                          min={SEEK_STEP_MIN_SEC}
                          max={SEEK_STEP_MAX_SEC}
                          step={1}
                          value={value(stepKey) as number}
                          onChange={(e) => {
                            const next = sanitizeSeekStep(
                              Number(e.currentTarget.value),
                              value(stepKey) as number,
                            );
                            set(stepKey, next as never);
                          }}
                          aria-label={t("Step for {name}", {
                            name: t(h.label),
                          })}
                          className="w-12 bg-transparent text-end tabular-nums text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                        <span aria-hidden>{secondUnit}</span>
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setConflict(null);
                        setCapturing(listening ? null : h.id);
                      }}
                      aria-label={t("Change the shortcut for {name}", {
                        name: t(h.label),
                      })}
                      className={`h-7 w-[118px] shrink-0 truncate rounded-[8px] px-2 text-center font-sans text-[12.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 ${
                        listening
                          ? "bg-ink text-canvas"
                          : "bg-raised text-ink hover:bg-elevated"
                      }`}
                    >
                      {listening
                        ? t("Press a key")
                        : formatHotkeyBinding(h.id, binding)}
                    </button>
                    <span
                      className={`grid h-7 w-[118px] shrink-0 place-items-center truncate rounded-[8px] bg-raised px-2 text-[12.5px] ${
                        pad ? "text-ink" : "text-ink-subtle"
                      }`}
                      aria-label={
                        pad
                          ? `${t("games.retro.controller")}: ${pad}`
                          : undefined
                      }
                      aria-hidden={pad ? undefined : true}
                    >
                      {pad ?? "–"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "subtitles" && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <Field
                label={t("Audio languages")}
                hint={t("Codes in order, for example en, ja")}
              >
                <TextInput
                  label={t("Audio languages")}
                  value={listToText(value("preferredAudioLangs"))}
                  onChange={(v) => set("preferredAudioLangs", textToList(v))}
                />
              </Field>
              <Field
                label={t("Subtitle languages")}
                hint={t("Codes in order, for example en, es")}
              >
                <TextInput
                  label={t("Subtitle languages")}
                  value={listToText(value("preferredSubLangs"))}
                  onChange={(v) => set("preferredSubLangs", textToList(v))}
                />
              </Field>
              <Field
                label={t("Ignored track names")}
                hint={t("Tracks whose names contain these words are skipped")}
              >
                <TextInput
                  label={t("Ignored track names")}
                  value={listToText(value("trackBlockWords"))}
                  onChange={(v) => set("trackBlockWords", textToList(v))}
                />
              </Field>
              <SwitchRow
                label={t("Start with subtitles off")}
                checked={value("subtitlesOffByDefault")}
                onChange={(v) => set("subtitlesOffByDefault", v)}
              />
              <SwitchRow
                label={t("Hide sound descriptions")}
                checked={value("subHideSdh")}
                onChange={(v) => set("subHideSdh", v)}
              />
            </div>
            <div className="flex flex-col gap-4">
              <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-subtle">
                {t("Captions")}
              </div>
              <Slider
                label={t("Size")}
                min={16}
                max={120}
                step={1}
                value={value("subFontSize")}
                display={`${value("subFontSize")}`}
                onChange={(v) => set("subFontSize", v)}
              />
              <Slider
                label={t("Height from bottom")}
                min={0}
                max={60}
                step={1}
                value={value("subMarginY")}
                display={`${value("subMarginY")}`}
                onChange={(v) => set("subMarginY", v)}
              />
              <Field label={t("Background")}>
                <SegmentedPills
                  options={[
                    { id: "shadow" as const, label: t("Shadow") },
                    { id: "outline" as const, label: t("Outline") },
                    { id: "box" as const, label: t("Box") },
                  ]}
                  value={value("subStyle")}
                  onChange={(v) => set("subStyle", v)}
                  label={t("Background")}
                  size="sm"
                />
              </Field>
              <Field label={t("Color")}>
                <Swatches
                  colors={COLORS}
                  value={value("subFontColor")}
                  onChange={(c) => set("subFontColor", c)}
                />
              </Field>
              <Field label={t("Outline color")}>
                <Swatches
                  colors={OUTLINE_COLORS}
                  value={value("subBorderColor")}
                  onChange={(c) => set("subBorderColor", c)}
                />
              </Field>
              <Slider
                label={t("Outline")}
                min={0}
                max={6}
                step={0.5}
                value={value("subBorderSize")}
                display={`${value("subBorderSize")}px`}
                onChange={(v) => set("subBorderSize", v)}
              />
              <Slider
                label={t("Box opacity")}
                min={0.2}
                max={1}
                step={0.05}
                value={value("subBoxOpacity")}
                display={`${Math.round(value("subBoxOpacity") * 100)}%`}
                onChange={(v) => set("subBoxOpacity", v)}
              />
              <SwitchRow
                label={t("Bold")}
                checked={value("subBold")}
                onChange={(v) => set("subBold", v)}
              />
            </div>
          </div>
        )}

        {tab === "translation" && (
          <div className="flex max-w-[460px] flex-col gap-4">
            <SwitchRow
              label={t("Subling over the video")}
              hint={t("Translations, word look-ups and cards while you watch")}
              checked={value("sublingInPlayer")}
              onChange={(v) => set("sublingInPlayer", v)}
            />
            <Field
              label={t("Second subtitle language")}
              hint={t(
                "Shows a translation line next to the main subtitles. Leave empty for none.",
              )}
            >
              <TextInput
                label={t("Second subtitle language")}
                value={value("secondarySubLang")}
                onChange={(v) => set("secondarySubLang", v.trim())}
              />
            </Field>
            <Field label={t("Second line position")}>
              <SegmentedPills
                options={[
                  { id: "top" as const, label: t("Top") },
                  { id: "bottom" as const, label: t("Bottom") },
                ]}
                value={value("subSecondaryPlacement")}
                onChange={(v) => set("subSecondaryPlacement", v)}
                label={t("Second line position")}
                size="sm"
              />
            </Field>
          </div>
        )}

        {tab === "general" && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <SwitchRow
                label={t("Play next automatically")}
                checked={value("autoPlayNextEpisode")}
                onChange={(v) => set("autoPlayNextEpisode", v)}
              />
              <SwitchRow
                label={t("Ask if I'm still watching")}
                checked={value("stillWatching")}
                onChange={(v) => set("stillWatching", v)}
              />
              <SwitchRow
                label={t("Show the skip button")}
                checked={value("showSkipButton")}
                onChange={(v) => set("showSkipButton", v)}
              />
              <SwitchRow
                label={t("Pausing with the keyboard shows the controls")}
                checked={value("keyboardPauseShowsControls")}
                onChange={(v) => set("keyboardPauseShowsControls", v)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-subtle">
                {t("Skip automatically")}
              </div>
              <Check
                label={t("Intros")}
                checked={value("autoSkipIntro")}
                onChange={(v) => set("autoSkipIntro", v)}
              />
              <Check
                label={t("Recaps")}
                checked={value("autoSkipRecap")}
                onChange={(v) => set("autoSkipRecap", v)}
              />
              <Check
                label={t("Credits")}
                checked={value("autoSkipOutro")}
                onChange={(v) => set("autoSkipOutro", v)}
              />
              {settings.adSkipEnabled && (
                <Check
                  label={t("Injected ads")}
                  checked={value("autoSkipAd")}
                  onChange={(v) => set("autoSkipAd", v)}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-ink-subtle">{hint}</span>}
    </div>
  );
}

function TextInput({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (v: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input
      type="text"
      aria-label={label}
      value={text}
      onChange={(e) => setText(e.currentTarget.value)}
      onBlur={() => onChange(text)}
      className="h-9 rounded-[var(--studio-radius-md,8px)] border border-edge bg-raised px-3 text-[13px] text-ink outline-none transition-colors placeholder:text-ink-subtle focus:border-ink/40"
    />
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="text-[13px] text-ink">{label}</div>
        {hint && (
          <div className="mt-0.5 text-[12px] text-ink-subtle">{hint}</div>
        )}
      </div>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex h-8 cursor-pointer items-center gap-2.5 text-[13px] text-ink">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.currentTarget.checked)}
        className="h-4 w-4 accent-[#f2f2f2]"
      />
      {label}
    </label>
  );
}

function Slider({
  label,
  min,
  max,
  step,
  value,
  display,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  display: string;
  onChange: (v: number) => void;
}) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-[13px]">
        <span className="font-medium text-ink">{label}</span>
        <span className="tabular-nums text-ink-muted">{display}</span>
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
        className="studio-range w-full"
        style={{ ["--fill" as string]: `${Math.max(0, Math.min(100, fill))}%` }}
      />
    </div>
  );
}

function Swatches({
  colors,
  value,
  onChange,
}: {
  colors: string[];
  value: string;
  onChange: (c: string) => void;
}) {
  return (
    <div className="flex items-center gap-2" role="radiogroup">
      {colors.map((c) => {
        const on = c.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={c}
            onClick={() => onChange(c)}
            style={{ background: c }}
            className={`h-6 w-6 rounded-full border transition-[box-shadow] ${
              on
                ? "border-transparent shadow-[0_0_0_2px_var(--color-canvas),0_0_0_4px_#f2f2f2]"
                : "border-white/20"
            }`}
          />
        );
      })}
    </div>
  );
}
