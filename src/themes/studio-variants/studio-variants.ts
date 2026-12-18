// Studio variants: recolours of the Studio look (Studio grey, which was the default before near
// black, then Academy, Aero, Cyanotype, Petal and Phantom). Each keeps the Studio layout and components and changes the tokens, the wallpaper
// and a few details in studio-variants.css, which is gated on `data-theme-preset`.
import "./studio-variants.css";
import { t } from "@/lib/i18n";
import type { ThemePreset, ThemePresetId } from "@/lib/theme";

const svg = (body: string) => `url("data:image/svg+xml,${encodeURIComponent(body)}")`;

// Snowy ridges drawn for Harbor: three layers of peaks with white caps.
const ACADEMY_PEAKS = svg(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1600 900' preserveAspectRatio='xMidYMax slice'>" +
    "<path d='M0 600 L180 430 L300 500 L520 260 L690 470 L820 360 L1010 540 L1200 300 L1380 470 L1600 380 V900 H0Z' fill='#c9d9e8'/>" +
    "<path d='M520 260 L585 335 L556 328 L536 356 L508 318 L470 352Z M1200 300 L1262 368 L1232 362 L1212 388 L1188 352 L1150 380Z' fill='#ffffff'/>" +
    "<path d='M0 700 L240 560 L420 640 L640 520 L860 650 L1080 540 L1300 660 L1600 560 V900 H0Z' fill='#e3edf6'/>" +
    "<path d='M0 800 L320 690 L600 770 L900 680 L1200 780 L1600 700 V900 H0Z' fill='#f7fbff'/>" +
    "</svg>",
);

// Aero: a glossy sunny scene drawn for Harbor, with soft clouds, rolling grass hills and glass
// bubbles. A fine dot screen sits over it as its own layer.
const AERO_SCENE = svg(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1600 900' preserveAspectRatio='xMidYMid slice'>" +
    "<defs>" +
    "<linearGradient id='s' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#1b6fc9'/><stop offset='.55' stop-color='#63b6f2'/><stop offset='1' stop-color='#d9f1ff'/></linearGradient>" +
    "<linearGradient id='h1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#9be86a'/><stop offset='1' stop-color='#2f8f34'/></linearGradient>" +
    "<linearGradient id='h2' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#7fdc55'/><stop offset='1' stop-color='#1f6f2a'/></linearGradient>" +
    "<radialGradient id='b' cx='.35' cy='.3' r='.75'><stop offset='0' stop-color='#ffffff' stop-opacity='.75'/><stop offset='.45' stop-color='#bfe8ff' stop-opacity='.22'/><stop offset='.9' stop-color='#4fa8e8' stop-opacity='.18'/><stop offset='1' stop-color='#ffffff' stop-opacity='.55'/></radialGradient>" +
    "<filter id='c' x='-20%' y='-50%' width='140%' height='200%'><feGaussianBlur stdDeviation='14'/></filter>" +
    "</defs>" +
    "<rect width='1600' height='900' fill='url(#s)'/>" +
    "<g fill='#ffffff' filter='url(#c)' opacity='.9'>" +
    "<ellipse cx='260' cy='190' rx='190' ry='46'/><ellipse cx='360' cy='160' rx='120' ry='50'/>" +
    "<ellipse cx='1120' cy='120' rx='240' ry='52'/><ellipse cx='1250' cy='95' rx='130' ry='46'/>" +
    "<ellipse cx='760' cy='300' rx='150' ry='30'/>" +
    "</g>" +
    "<path d='M0 640 C260 520 520 560 760 640 C960 705 1180 690 1600 560 V900 H0Z' fill='url(#h1)'/>" +
    "<path d='M0 760 C300 650 640 700 900 780 C1120 845 1360 820 1600 730 V900 H0Z' fill='url(#h2)'/>" +
    "<path d='M0 640 C260 520 520 560 760 640' fill='none' stroke='#ffffff' stroke-opacity='.35' stroke-width='3'/>" +
    "<g stroke='#ffffff' stroke-opacity='.6' stroke-width='1.5'>" +
    "<circle cx='540' cy='420' r='92' fill='url(#b)'/><circle cx='1290' cy='470' r='64' fill='url(#b)'/>" +
    "<circle cx='880' cy='250' r='38' fill='url(#b)'/><circle cx='170' cy='470' r='30' fill='url(#b)'/>" +
    "<circle cx='1460' cy='300' r='24' fill='url(#b)'/>" +
    "</g>" +
    "<g fill='#ffffff' opacity='.85'>" +
    "<ellipse cx='512' cy='378' rx='26' ry='14' transform='rotate(-30 512 378)'/><ellipse cx='1270' cy='442' rx='18' ry='9' transform='rotate(-30 1270 442)'/>" +
    "<ellipse cx='870' cy='236' rx='11' ry='6' transform='rotate(-30 870 236)'/>" +
    "</g>" +
    "</svg>",
);

// Petal: faint hand-drawn doodles (hearts, stars, little flowers) tiled over the lilac.
const PETAL_DOODLES = svg(
  "<svg xmlns='http://www.w3.org/2000/svg' width='280' height='280' viewBox='0 0 280 280'>" +
    "<g fill='none' stroke='#8a5cc8' stroke-opacity='.16' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>" +
    "<path d='M40 58 C30 44 12 52 20 68 C26 80 40 88 40 88 C40 88 54 80 60 68 C68 52 50 44 40 58Z'/>" +
    "<path d='M196 40 L201 54 L216 55 L204 64 L208 79 L196 70 L184 79 L188 64 L176 55 L191 54Z'/>" +
    "<circle cx='130' cy='150' r='7'/><path d='M130 136 C124 126 136 126 130 136 M144 150 C154 144 154 156 144 150 M130 164 C136 174 124 174 130 164 M116 150 C106 156 106 144 116 150'/>" +
    "<path d='M232 196 C226 188 216 192 220 202 C223 209 232 214 232 214 C232 214 241 209 244 202 C248 192 238 188 232 196Z'/>" +
    "<path d='M54 214 q10 -14 20 0 t20 0 t20 0'/>" +
    "<path d='M86 112 l4 9 m-9 -4 l9 4 m-4 9 l-4 -9 m9 4 l-9 -4'/>" +
    "<path d='M236 120 c-8 6 -8 16 0 22 c-14 0 -14 -22 0 -22z'/>" +
    "</g>" +
    "</svg>",
);

const BASE = { layout: "studio", cardStyle: "flat", buttonStyle: "flat" } as const;

export const STUDIO_VARIANTS: ThemePreset[] = [
  {
    ...BASE,
    id: "studio-grey" as ThemePresetId,
    get name() {
      return t("Studio grey");
    },
    get blurb() {
      return t("The softer grey Studio had at first.");
    },
    swatch: ["#1a1a1a", "#2b2b2b", "#f2f2f2"],
    tokens: {
      "--color-canvas": "#1a1a1a",
      "--color-surface": "#212121",
      "--color-elevated": "#2b2b2b",
      "--color-raised": "#353535",
      "--color-ink": "#f2f2f2",
      "--color-ink-muted": "#b0b0b0",
      "--color-ink-subtle": "#838383",
      "--color-edge": "rgba(255, 255, 255, 0.1)",
      "--color-edge-soft": "rgba(255, 255, 255, 0.06)",
      "--color-accent": "#f2f2f2",
      "--color-accent-soft": "rgba(255, 255, 255, 0.12)",
      "--color-danger": "#e5484d",
    },
  },
  {
    ...BASE,
    id: "studio-academy" as ThemePresetId,
    get name() {
      return t("Academy");
    },
    get blurb() {
      return t("Bright and clear, with snowy peaks and a blue accent.");
    },
    swatch: ["#eef4fa", "#ffffff", "#1597e5"],
    fontPair: "plus-jakarta",
    background: {
      image: `linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0) 100%), ${ACADEMY_PEAKS} center bottom / cover no-repeat, linear-gradient(180deg, #a9d2f2 0%, #d8ebf9 50%, #f4f9fd 100%)`,
      dim: 0,
    },
    tokens: {
      "--color-canvas": "rgba(244, 248, 252, 0.74)",
      "--color-surface": "rgba(255, 255, 255, 0.84)",
      "--color-elevated": "#ffffff",
      "--color-raised": "#eaf1f8",
      "--color-ink": "#14202c",
      "--color-ink-muted": "#506172",
      "--color-ink-subtle": "#8594a5",
      "--color-edge": "rgba(20, 44, 74, 0.13)",
      "--color-edge-soft": "rgba(20, 44, 74, 0.07)",
      "--color-accent": "#1597e5",
      "--color-accent-soft": "rgba(21, 151, 229, 0.14)",
      "--color-danger": "#e5484d",
    },
  },
  {
    ...BASE,
    id: "studio-aero" as ThemePresetId,
    get name() {
      return t("Aero");
    },
    get blurb() {
      return t("Glassy blue panels over a sunny sky, with the menu as a dock.");
    },
    swatch: ["#1f7fd6", "#5fb4f0", "#5fd35a"],
    fontPair: "system",
    background: {
      image:
        "radial-gradient(circle, rgba(255,255,255,0.2) 0.9px, transparent 1.3px) 0 0 / 12px 12px, " +
        `${AERO_SCENE} center / cover no-repeat, ` +
        "linear-gradient(180deg, #1f7fd6 0%, #5fb4f0 45%, #bfe6ff 75%, #e8f7ff 100%)",
      dim: 0,
    },
    tokens: {
      "--color-canvas": "rgba(8, 44, 88, 0.4)",
      "--color-surface": "rgba(22, 76, 138, 0.62)",
      "--color-elevated": "rgba(20, 68, 126, 0.96)",
      "--color-raised": "rgba(42, 102, 170, 0.96)",
      "--color-ink": "#ffffff",
      "--color-ink-muted": "rgba(236, 246, 255, 0.84)",
      "--color-ink-subtle": "rgba(212, 232, 252, 0.62)",
      "--color-edge": "rgba(255, 255, 255, 0.3)",
      "--color-edge-soft": "rgba(255, 255, 255, 0.16)",
      "--color-accent": "#5fd35a",
      "--color-accent-soft": "rgba(95, 211, 90, 0.24)",
      "--color-danger": "#ff5a5f",
    },
  },
  {
    ...BASE,
    id: "studio-cyanotype" as ThemePresetId,
    get name() {
      return t("Cyanotype");
    },
    get blurb() {
      return t("Deep blueprint blue with pale ink, like a sun print.");
    },
    swatch: ["#0d3a68", "#155089", "#eef7ff"],
    fontPair: "plex",
    background: {
      image:
        "radial-gradient(90% 70% at 50% 35%, rgba(255,255,255,0.07), transparent 70%), " +
        "repeating-linear-gradient(0deg, rgba(220,240,255,0.04) 0 1px, transparent 1px 32px), " +
        "repeating-linear-gradient(90deg, rgba(220,240,255,0.04) 0 1px, transparent 1px 32px), " +
        "linear-gradient(180deg, #11467c 0%, #0a2c52 100%)",
      dim: 0,
    },
    tokens: {
      "--color-canvas": "rgba(12, 54, 98, 0.62)",
      "--color-surface": "rgba(18, 72, 126, 0.86)",
      "--color-elevated": "#155089",
      "--color-raised": "#1b5c9b",
      "--color-ink": "#eef7ff",
      "--color-ink-muted": "#a9c8e6",
      "--color-ink-subtle": "#7097bd",
      "--color-edge": "rgba(225, 240, 255, 0.18)",
      "--color-edge-soft": "rgba(225, 240, 255, 0.09)",
      "--color-accent": "#f4fbff",
      "--color-accent-soft": "rgba(244, 251, 255, 0.14)",
      "--color-danger": "#ff7a6e",
    },
  },
  {
    ...BASE,
    id: "studio-petal" as ThemePresetId,
    get name() {
      return t("Petal");
    },
    get blurb() {
      return t("Soft lilac with pink highlights and outlined boxes.");
    },
    swatch: ["#f3e6fa", "#ffffff", "#e85fc0"],
    fontPair: "general-sans",
    background: {
      image:
        // ThemeBackdrop paints a value as CSS only when it starts with a gradient.
        "linear-gradient(rgba(255,255,255,0), rgba(255,255,255,0)), " +
        `${PETAL_DOODLES} 0 0 / 280px 280px repeat, ` +
        "radial-gradient(60% 50% at 12% 8%, rgba(255,182,230,0.6), transparent 70%), " +
        "radial-gradient(50% 45% at 92% 92%, rgba(196,160,255,0.55), transparent 70%), " +
        "linear-gradient(160deg, #f8ecfc 0%, #efe0f7 100%)",
      dim: 0,
    },
    tokens: {
      "--color-canvas": "rgba(247, 237, 252, 0.82)",
      "--color-surface": "#ffffff",
      "--color-elevated": "#ffffff",
      "--color-raised": "#f6ecfc",
      "--color-ink": "#3a1d5c",
      "--color-ink-muted": "#6c4d91",
      "--color-ink-subtle": "#a189bd",
      "--color-edge": "rgba(123, 77, 214, 0.55)",
      "--color-edge-soft": "rgba(123, 77, 214, 0.22)",
      "--color-accent": "#e85fc0",
      "--color-accent-soft": "rgba(232, 95, 192, 0.16)",
      "--color-danger": "#e5484d",
    },
  },
  {
    ...BASE,
    id: "studio-phantom" as ThemePresetId,
    get name() {
      return t("Phantom");
    },
    get blurb() {
      return t("Black and red, loud headings and a jagged edge.");
    },
    swatch: ["#0a0406", "#1d0b0e", "#e3182d"],
    fontPair: "cabinet-switzer",
    background: {
      image:
        "radial-gradient(120% 90% at 50% 50%, transparent 52%, rgba(160, 8, 24, 0.6) 100%), " +
        "linear-gradient(180deg, #140507 0%, #060203 100%)",
      dim: 0,
    },
    tokens: {
      "--color-canvas": "rgba(10, 4, 6, 0.84)",
      "--color-surface": "#150809",
      "--color-elevated": "#1e0b0e",
      "--color-raised": "#2b1015",
      "--color-ink": "#f8eeee",
      "--color-ink-muted": "#c0a4a7",
      "--color-ink-subtle": "#7f6064",
      "--color-edge": "rgba(227, 24, 45, 0.38)",
      "--color-edge-soft": "rgba(255, 255, 255, 0.07)",
      "--color-accent": "#e3182d",
      "--color-accent-soft": "rgba(227, 24, 45, 0.2)",
      "--color-danger": "#ff4d5e",
    },
  },
];

export const STUDIO_VARIANT_IDS: readonly string[] = STUDIO_VARIANTS.map((v) => v.id);
