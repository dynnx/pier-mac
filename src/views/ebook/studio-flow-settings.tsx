import { useRef, useState, type ReactNode } from "react";
import { Check, Keyboard, Loader2, Trash2, Upload } from "lucide-react";
import { Select } from "@/components/studio";
import { useCustomFonts } from "@/lib/custom-fonts";
import { clearNarrationCache } from "@/lib/ebook/narration";
import type { EBookReaderPrefs } from "@/lib/ebook/reader-state";
import { useT } from "@/lib/i18n";
import {
  FlowRow,
  FlowSection,
  FlowSegment,
  FlowSlider,
  FlowToggle,
  StudioReaderKeys,
  StudioReaderPill,
  type StudioReaderKey,
} from "./studio-reader-kit";

type Mode = "harbor" | "book" | "continuous";

/** Studio margins: the three page widths the Margin row picks between. */
const margins = { narrow: 960, normal: 768, wide: 600 } as const;
const marginFor = (width: number): keyof typeof margins =>
  width >= 880 ? "narrow" : width <= 680 ? "wide" : "normal";

/**
 * The eBook reader's settings in the Studio look: label-over-track rows in a small popover.
 * Every setting of the classic panel is here too, under More.
 */
export function StudioFlowSettings({
  prefs,
  patch,
  activeMode,
  continuousAvailable,
  onModeChange,
  fontFamilies,
  trackerColors,
  backgroundControls,
  keys,
}: {
  prefs: EBookReaderPrefs;
  patch: (value: Partial<EBookReaderPrefs>) => void;
  activeMode: Mode;
  continuousAvailable: boolean;
  onModeChange: (mode: Mode) => void;
  fontFamilies: Record<EBookReaderPrefs["font"], string>;
  trackerColors: string[];
  backgroundControls: ReactNode;
  keys: StudioReaderKey[];
}) {
  const t = useT();
  const [view, setView] = useState<"flow" | "keys">("flow");
  const [audioCacheStatus, setAudioCacheStatus] = useState("");
  const { fonts, busy: fontBusy, error: fontError, addFont, removeFont } = useCustomFonts();
  const fontInput = useRef<HTMLInputElement>(null);
  const localizedFontError =
    fontError === "Use a TTF, OTF, WOFF or WOFF2 file."
      ? t("Use a TTF, OTF, WOFF or WOFF2 file.")
      : fontError === "That font is over 32 MB. Try a lighter file."
        ? t("That font is over 32 MB. Try a lighter file.")
        : fontError === "That file is not a valid font."
          ? t("That file is not a valid font.")
          : fontError;

  if (view === "keys")
    return (
      <div className="studio-anim-fade-in space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-[13px] font-medium text-ink">{t("Keyboard shortcuts")}</h3>
          <StudioReaderPill onClick={() => setView("flow")}>{t("Back")}</StudioReaderPill>
        </div>
        <StudioReaderKeys keys={keys} />
      </div>
    );

  const fontValue = prefs.customFontId ? `custom:${prefs.customFontId}` : prefs.font;
  const customFont = fonts.find((font) => font.id === prefs.customFontId);

  return (
    <div className="studio-anim-fade-in space-y-3.5">
      <FlowSegment
        label={t("Flow")}
        value={activeMode}
        options={[
          { id: "book" as Mode, label: t("Pages") },
          { id: "harbor" as Mode, label: t("Scroll") },
          ...(continuousAvailable ? [{ id: "continuous" as Mode, label: t("Continuous") }] : []),
        ]}
        onChange={onModeChange}
      />
      <FlowSegment
        label={t("Reading direction")}
        value={prefs.direction}
        options={[
          { id: "auto", label: t("Auto") },
          { id: "ltr", label: t("Left to right") },
          { id: "rtl", label: t("Right to left") },
        ]}
        onChange={(direction) => patch({ direction })}
      />
      <FlowSegment
        label={t("Theme")}
        value={prefs.background}
        options={[
          { id: "system", label: t("System") },
          { id: "light", label: t("Light") },
          { id: "sepia", label: t("Sepia") },
          { id: "dim", label: t("Dim") },
          { id: "dark", label: t("Dark") },
        ]}
        onChange={(background) => patch({ background })}
      />
      <FlowRow label={t("Font")}>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Select
              label={t("Font")}
              width={400}
              value={fontValue}
              options={[
                { value: "literary", label: t("Literary") },
                { value: "arabic", label: t("Arabic") },
                { value: "classic", label: t("Classic") },
                ...fonts.map((font) => ({ value: `custom:${font.id}`, label: font.name })),
              ]}
              onChange={(value) =>
                value.startsWith("custom:")
                  ? patch({ customFontId: value.slice(7) })
                  : patch({
                      font: value as EBookReaderPrefs["font"],
                      customFontId: undefined,
                    })
              }
            />
          </div>
          {customFont && (
            <button
              type="button"
              data-tv-nav-cell
              aria-label={t("Remove {font}", { font: customFont.name })}
              title={t("Remove {font}", { font: customFont.name })}
              onClick={() => {
                removeFont(customFont.id);
                patch({ customFontId: undefined });
              }}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-elevated text-ink-muted transition-colors duration-150 hover:bg-raised hover:text-red-400"
            >
              <Trash2 size={14} />
            </button>
          )}
          <button
            type="button"
            data-tv-nav-cell
            disabled={fontBusy}
            aria-label={fontBusy ? t("Importing font…") : t("Import font")}
            title={fontBusy ? t("Importing font…") : t("Import font")}
            onClick={() => fontInput.current?.click()}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-elevated text-ink-muted transition-colors duration-150 hover:bg-raised hover:text-ink disabled:opacity-60"
          >
            {fontBusy ? (
              <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />
            ) : (
              <Upload size={14} />
            )}
          </button>
          <input
            ref={fontInput}
            type="file"
            accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
            className="sr-only"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              const id = await addFont(file);
              if (id) patch({ customFontId: id });
            }}
          />
        </div>
        <p
          className="truncate px-0.5 pt-1 text-[12px] text-ink-subtle"
          style={{
            fontFamily: prefs.customFontId
              ? `"harbor-font-${prefs.customFontId}", serif`
              : fontFamilies[prefs.font],
          }}
        >
          Aa Bb Cc · أب
        </p>
        {localizedFontError && <p className="text-[12px] text-red-400">{localizedFontError}</p>}
      </FlowRow>
      <FlowSlider
        label={t("Font size")}
        value={prefs.fontSize}
        min={15}
        max={34}
        step={1}
        display={`${Math.round((prefs.fontSize / 19) * 100)}%`}
        onChange={(fontSize) => patch({ fontSize })}
      />
      <FlowSlider
        label={t("Line spacing")}
        value={prefs.lineHeight}
        min={1.25}
        max={2.4}
        step={0.05}
        display={prefs.lineHeight.toFixed(2).replace(/0$/, "")}
        onChange={(lineHeight) => patch({ lineHeight })}
      />
      <FlowSegment
        label={t("Margin")}
        value={marginFor(prefs.width)}
        options={[
          { id: "narrow", label: t("Narrow") },
          { id: "normal", label: t("Normal") },
          { id: "wide", label: t("Wide") },
        ]}
        onChange={(margin) => patch({ width: margins[margin] })}
      />
      <FlowToggle
        label={t("Justify text")}
        value={Boolean(prefs.justify)}
        onChange={(justify) => patch({ justify })}
      />
      <FlowToggle
        label={t("Hyphenation")}
        value={Boolean(prefs.hyphenate)}
        onChange={(hyphenate) => patch({ hyphenate })}
      />

      <FlowSection title={t("More")}>
        <FlowSlider
          label={t("Page width")}
          value={prefs.width}
          min={520}
          max={1080}
          step={20}
          display={`${prefs.width}px`}
          onChange={(width) => patch({ width })}
        />
        <FlowSlider
          label={t("Brightness")}
          value={prefs.brightness}
          min={55}
          max={120}
          step={1}
          display={`${prefs.brightness}%`}
          onChange={(brightness) => patch({ brightness })}
        />
        <FlowToggle
          label={t("Focus mode")}
          value={prefs.focusMode}
          onChange={(focusMode) => patch({ focusMode })}
        />
        {activeMode === "book" && (
          <FlowToggle
            label={t("Page-turn sound")}
            value={prefs.pageTurnSound}
            onChange={(pageTurnSound) => patch({ pageTurnSound })}
          />
        )}
        <FlowToggle
          label={t("Mouse tracker")}
          value={prefs.mouseLineTrack}
          onChange={(mouseLineTrack) => patch({ mouseLineTrack })}
        />
        <FlowRow label={t("Tracker color")} value={prefs.lineTrackColor.toUpperCase()}>
          <div className="flex flex-wrap gap-1.5 px-0.5">
            {trackerColors.map((color) => {
              const on = prefs.lineTrackColor === color;
              return (
                <button
                  key={color}
                  type="button"
                  data-tv-nav-cell
                  aria-label={t("Use {color} for the line tracker", { color })}
                  aria-pressed={on}
                  onClick={() => patch({ lineTrackColor: color })}
                  className={`grid h-6 w-6 place-items-center rounded-full transition-transform duration-150 hover:scale-110 ${on ? "ring-2 ring-white ring-offset-2 ring-offset-[#161616]" : ""}`}
                  style={{ background: color }}
                >
                  {on && <Check size={12} className="text-black/70" strokeWidth={3} />}
                </button>
              );
            })}
            <label
              aria-label={t("Choose a custom tracker color")}
              className="relative grid h-6 w-6 cursor-pointer place-items-center rounded-full transition-transform duration-150 hover:scale-110"
              style={{
                background: "conic-gradient(#f87171,#facc15,#4ade80,#60a5fa,#c084fc,#f87171)",
              }}
            >
              <span
                className="h-3 w-3 rounded-full border border-black/20"
                style={{ background: prefs.lineTrackColor }}
              />
              <input
                type="color"
                value={prefs.lineTrackColor}
                onChange={(event) => patch({ lineTrackColor: event.target.value })}
                className="sr-only"
              />
            </label>
          </div>
        </FlowRow>
        <FlowRow label={t("Background image")}>
          <div data-reader-panel className="space-y-2 text-[13px]">
            {backgroundControls}
          </div>
        </FlowRow>
        <FlowRow label={t("Saved audio")}>
          <div className="flex items-center gap-2">
            <StudioReaderPill
              icon={<Trash2 size={13} />}
              onClick={async () => {
                await clearNarrationCache();
                setAudioCacheStatus(t("Saved audio deleted"));
              }}
            >
              {t("Delete saved audio")}
            </StudioReaderPill>
            {audioCacheStatus && (
              <span className="text-[12px] text-ink-muted">{audioCacheStatus}</span>
            )}
          </div>
        </FlowRow>
      </FlowSection>

      <div className="flex justify-start border-t border-edge pt-3">
        <StudioReaderPill icon={<Keyboard size={13} />} onClick={() => setView("keys")}>
          {t("Keys")}
        </StudioReaderPill>
      </div>
    </div>
  );
}
