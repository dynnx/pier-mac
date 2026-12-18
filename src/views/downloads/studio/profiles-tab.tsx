import { useState } from "react";
import { ListChecks, Plus } from "lucide-react";
import { Button, EmptyState, staggerStyle } from "@/components/studio";
import { useAutoDownload } from "@/lib/auto-download";
import { useDownloadProfiles, type DownloadProfile } from "@/lib/auto-download/profiles";
import { useT } from "@/lib/i18n";
import { ProfileDialog } from "./profile-dialog";

export function useScopeLabel(): (scope: DownloadProfile["scope"]) => string {
  const t = useT();
  return (scope) =>
    scope === "all"
      ? t("All downloads")
      : scope === "automatic"
        ? t("All automatic downloads")
        : scope === "manual"
          ? t("Manual downloads")
          : t("Only where selected");
}

export function ProfilesTab({ onNew }: { onNew: () => void }) {
  const t = useT();
  const profiles = useDownloadProfiles();
  const rules = useAutoDownload();
  const scopeLabel = useScopeLabel();
  const [editing, setEditing] = useState<string | null>(null);

  if (profiles.length === 0)
    return (
      <EmptyState
        icon={<ListChecks size={22} aria-hidden />}
        title={t("No profiles yet")}
        description={t(
          "A profile lists the resolutions, codecs and release groups to prefer or avoid.",
        )}
        action={
          <Button variant="primary" icon={<Plus size={15} aria-hidden />} onClick={onNew}>
            {t("New profile")}
          </Button>
        }
      />
    );

  return (
    <>
      <ul className="studio-stagger -mx-3 flex flex-col" data-tv-nav-zone="">
        {profiles.map((p, i) => {
          const used = rules.filter((r) => r.profileId === p.id).length;
          return (
            <li key={p.id} style={staggerStyle(i)}>
              <button
                type="button"
                data-tv-nav-cell=""
                onClick={() => setEditing(p.id)}
                className="flex w-full items-center gap-4 rounded-[var(--studio-radius-lg)] px-3 py-3 text-start transition-colors hover:bg-[var(--studio-hover)]"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--studio-radius-md)] bg-elevated text-ink-muted">
                  <ListChecks size={18} aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[13.5px] font-medium text-ink">
                    {p.name || t("Untitled profile")}
                  </span>
                  <span className="truncate text-[12.5px] text-ink-muted">
                    {[
                      scopeLabel(p.scope),
                      p.conditions.length === 1
                        ? t("1 condition")
                        : t("{count} conditions", { count: p.conditions.length }),
                      used > 0
                        ? used === 1
                          ? t("used by 1 rule")
                          : t("used by {count} rules", { count: used })
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {editing && <ProfileDialog profileId={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
