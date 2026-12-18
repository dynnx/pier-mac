import { ExternalLink } from "lucide-react";
import { Button, SettingsGroup, SettingsRow, SettingsSection, Toggle } from "@/components/studio";
import { useT } from "@/lib/i18n";
import { useSettings, type Settings } from "@/lib/settings";
import { useView } from "@/lib/view";

type BoolKey =
  | "pluginsEnabled"
  | "pluginsOutsideTab"
  | "pluginsGroupByRepo"
  | "pluginsBackground"
  | "pluginsPosterLanguages"
  | "pluginsPosterQuality";

/** The same switches as Settings › Plugins, so nothing has to be looked for in two places. */
export function SettingsPane() {
  const t = useT();
  const { settings, update } = useSettings();
  const { openSettings } = useView();
  const waitSeconds = Math.max(8, Math.min(120, settings.addonTimeoutSec ?? 30));

  const rows: Array<{ key: BoolKey; title: string; description: string }> = [
    {
      key: "pluginsEnabled",
      title: t("Use plugins"),
      description: t(
        "Pause or resume every plugin at once, without removing anything. The switch below decides where they are asked.",
      ),
    },
    {
      key: "pluginsOutsideTab",
      title: t("Use plugins outside the Plugins page"),
      description: t(
        "Let Android extensions, which stand up rows of their own, be asked from Home, Discover, Catalogs, search and the Play button too. A plugin with no rows of its own has nowhere else to be found, so it is asked either way.",
      ),
    },
    {
      key: "pluginsGroupByRepo",
      title: t("Group by repository"),
      description: t(
        "Show one source per repository in the picker instead of one per plugin. Useful when a repository ships many small providers.",
      ),
    },
    {
      key: "pluginsBackground",
      title: t("Also use plugins for background checks"),
      description: t(
        "Let auto-download and the next-episode prefetch ask plugins too. Off keeps plugins out of background work.",
      ),
    },
  ];
  const posterRows: Array<{ key: BoolKey; title: string; description: string }> = [
    {
      key: "pluginsPosterLanguages",
      title: t("Show languages on plugin posters"),
      description: t(
        "Some plugins name a listing after everything it carries, so its languages are in the title. Harbor reads them back out and badges the poster. Shown only when the plugin provides it.",
      ),
    },
    {
      key: "pluginsPosterQuality",
      title: t("Show quality on plugin posters"),
      description: t(
        "Badge the resolutions a plugin's listing names, best first, and count the rest. Shown only when the plugin provides it.",
      ),
    },
  ];

  const toggleRow = (r: { key: BoolKey; title: string; description: string }) => (
    <SettingsRow
      key={r.key}
      title={r.title}
      description={r.description}
      control={
        <Toggle
          checked={settings[r.key] as Settings[BoolKey]}
          label={r.title}
          onChange={(v) => update({ [r.key]: v } as Partial<Settings>)}
        />
      }
    />
  );

  return (
    <div className="studio-stagger flex max-w-[880px] flex-col gap-8">
      <SettingsSection
        title={t("Use plugins")}
        description={t(
          "Plugins look for streams on sites Harbor does not know about. Everything here was installed by you, from repositories you chose.",
        )}
      >
        <SettingsGroup>
          {rows.map(toggleRow)}
          <SettingsRow
            title={t("Wait time")}
            description={t(
              "Plugins share the addon wait time, {n} seconds unless you changed it under Streaming sources.",
              { n: waitSeconds },
            )}
          />
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection title={t("Posters")}>
        <SettingsGroup>{posterRows.map(toggleRow)}</SettingsGroup>
      </SettingsSection>

      <SettingsSection title={t("Checking for updates")}>
        <SettingsGroup>
          <SettingsRow
            title={t("Check repositories daily")}
            description={t(
              "Once a day, look for newer versions and show an Update button here. Harbor never installs an update by itself.",
            )}
            control={
              <Toggle
                checked={settings.pluginsAutoCheck}
                label={t("Check repositories daily")}
                onChange={(v) => update({ pluginsAutoCheck: v })}
              />
            }
          />
        </SettingsGroup>
      </SettingsSection>

      <div>
        <Button
          variant="ghost"
          iconEnd={<ExternalLink size={14} />}
          onClick={() => openSettings("plugins")}
        >
          {t("Open in Settings")}
        </Button>
      </div>
    </div>
  );
}
