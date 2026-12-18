import type { ReactNode } from "react";
import { CheckCircle2, ChevronRight, CircleSlash, Cloud, Github } from "lucide-react";
import anilistLogo from "@/assets/anilist.png";
import letterboxdLogo from "@/assets/addon-logos/letterboxd.png";
import malLogo from "@/assets/mal.png";
import simklLogo from "@/assets/simkl.png";
import traktLogo from "@/assets/trakt.png";
import { staggerStyle } from "@/components/studio";
import { useAnilist } from "@/lib/anilist/provider";
import { useCloudState } from "@/lib/cloud/use-github-account";
import { useDebridClients } from "@/lib/debrid/registry";
import { useT } from "@/lib/i18n";
import { useMal } from "@/lib/mal/provider";
import { useSettings } from "@/lib/settings";
import { useSimkl } from "@/lib/simkl/provider";
import { useTrakt } from "@/lib/trakt/provider";
import { useView, type SettingsSection } from "@/lib/view";
import { PANEL } from "./shared";

type Service = {
  id: string;
  name: string;
  use: string;
  icon: ReactNode;
  /** The account name when one is known, "" when connected without one, null when not connected. */
  account: string | null;
  section: SettingsSection;
};

function Logo({ src }: { src: string }) {
  return <img src={src} alt="" className="h-6 w-6 object-contain" draggable={false} />;
}

/**
 * Every account Harbor links to, in one list: whether each is connected, as whom, and a click
 * through to the Settings page that connects or disconnects it. It reads the same stores those
 * pages use, so nothing here can disagree with them.
 */
export function ServicesPane() {
  const t = useT();
  const { openSettings } = useView();
  const { settings } = useSettings();
  const trakt = useTrakt();
  const anilist = useAnilist();
  const mal = useMal();
  const simkl = useSimkl();
  const cloud = useCloudState();
  const debrid = useDebridClients();

  const services: Service[] = [
    {
      id: "debrid",
      name: t("Debrid services"),
      use: t("Cached streams"),
      icon: <Cloud size={18} strokeWidth={1.9} className="text-ink-muted" />,
      account: debrid.length > 0 ? t("{count} connected", { count: debrid.length }) : null,
      section: "streaming",
    },
    {
      id: "trakt",
      name: "Trakt",
      use: t("Watch history and scrobbling"),
      icon: <Logo src={traktLogo} />,
      account: trakt.isConnected ? (trakt.username ?? "") : null,
      section: "trakt",
    },
    {
      id: "anilist",
      name: "AniList",
      use: t("Anime and manga lists"),
      icon: <Logo src={anilistLogo} />,
      account: anilist.isConnected ? (anilist.userName ?? "") : null,
      section: "anilist",
    },
    {
      id: "mal",
      name: "MyAnimeList",
      use: t("Anime and manga lists"),
      icon: <Logo src={malLogo} />,
      account: mal.isConnected ? (mal.userName ?? "") : null,
      section: "mal",
    },
    {
      id: "simkl",
      name: "Simkl",
      use: t("Watch history and scrobbling"),
      icon: <Logo src={simklLogo} />,
      account: simkl.isConnected ? (simkl.username ?? "") : null,
      section: "simkl",
    },
    {
      id: "letterboxd",
      name: "Letterboxd",
      use: t("Film lists"),
      icon: <Logo src={letterboxdLogo} />,
      account: settings.letterboxd.enabled ? "" : null,
      section: "letterboxd",
    },
    {
      id: "github",
      name: "GitHub",
      use: t("Sync between your devices"),
      icon: <Github size={18} strokeWidth={1.9} className="text-ink-muted" />,
      account: cloud.user ? cloud.user.login : null,
      section: "account",
    },
  ];

  return (
    <div className="flex max-w-[880px] flex-col gap-3">
      <p className="text-[13px] text-ink-muted">
        {t("Accounts Harbor links to. Open one to connect or disconnect it.")}
      </p>
      <div
        className={`${PANEL} studio-stagger flex flex-col divide-y divide-edge-soft overflow-hidden`}
      >
        {services.map((s, i) => {
          const connected = s.account !== null;
          return (
            <button
              key={s.id}
              type="button"
              style={staggerStyle(i)}
              onClick={() => openSettings(s.section)}
              className="group flex items-center gap-3 px-4 py-3 text-start transition-colors duration-150 hover:bg-[var(--studio-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/40"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-[var(--studio-radius-md)] bg-elevated">
                {s.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium text-ink">{s.name}</span>
                <span className="block truncate text-[12px] text-ink-subtle">
                  {s.account ? `${s.use} · ${s.account}` : s.use}
                </span>
              </span>
              {connected ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 text-[12.5px] text-success">
                  <CheckCircle2 size={14} strokeWidth={2.2} aria-hidden />
                  {t("Connected")}
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1.5 text-[12.5px] text-ink-subtle">
                  <CircleSlash size={13} aria-hidden />
                  {t("Not connected")}
                </span>
              )}
              <ChevronRight
                size={16}
                aria-hidden
                className="dir-icon shrink-0 text-ink-subtle transition-transform duration-150 group-hover:translate-x-0.5"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
