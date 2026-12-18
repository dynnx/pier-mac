import { useEffect, useMemo, useState } from "react";
import { SearchField, SegmentedPills } from "@/components/studio";
import { isNuvioProviderActive } from "@/lib/active-profile-id";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { useProfiles } from "@/lib/profiles";
import { harborServer } from "@/lib/server/info";
import { useSettings } from "@/lib/settings";
import { useNavSearch } from "../nav";
import { SECTION_ICONS } from "../section-icons";
import { SetIcon } from "../set-icon";
import { settingsAnchor, type SectionId } from "../shared";
import { scopeOfSection, studioNavGroups, STUDIO_LABELS, type StudioScope } from "./studio-groups";
import "./studio-settings.css";

const IS_WEB = typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);

/** "Ana on this computer": who is signed in and where these settings live. */
function useAccountLine(): string {
  const t = useT();
  const { user } = useAuth();
  const { activeProfile } = useProfiles();
  const { settings } = useSettings();
  const isNuvio = settings.accountProvider === "nuvio" || isNuvioProviderActive();
  const name = isNuvio
    ? activeProfile?.name || t("profile.fallback")
    : (activeProfile?.name ??
      user?.fullname ??
      user?.email?.split("@")[0] ??
      t("profile.fallback"));
  if (harborServer()) return t("{name} on Harbor Server", { name });
  if (IS_WEB) return t("{name} on the web", { name });
  return t("{name} on this computer", { name });
}

export function studioSectionLabel(
  id: SectionId,
  meta: Record<SectionId, { label: string; sub: string }>,
): string {
  return STUDIO_LABELS[id] ?? meta[id].label;
}

/**
 * The left column of Studio settings: title, who and where, search, the Personal / App pills
 * and the grouped page list. While searching, the list turns into matching pages and settings.
 */
export function StudioSettingsNav({
  active,
  meta,
  query,
  setQuery,
  onSelect,
  onJump,
}: {
  active: SectionId;
  meta: Record<SectionId, { label: string; sub: string }>;
  query: string;
  setQuery: (value: string) => void;
  onSelect: (id: SectionId) => void;
  onJump: (id: SectionId, anchor?: string, tab?: string) => void;
}) {
  const t = useT();
  const account = useAccountLine();
  const groups = useMemo(() => studioNavGroups(), []);
  const [scope, setScope] = useState<StudioScope>(() => scopeOfSection(active));
  useEffect(() => setScope(scopeOfSection(active)), [active]);

  const trimmed = query.trim().toLowerCase();
  const { matches, optionMatches } = useNavSearch(trimmed);
  const searching = trimmed.length > 0;

  const submit = () => {
    if (matches && matches.length > 0) {
      onSelect(matches[0].id);
      setQuery("");
      return;
    }
    const first = optionMatches?.[0];
    if (first) {
      onJump(
        first.section,
        first.anchorTitle ? settingsAnchor(first.anchorTitle) : undefined,
        first.tab,
      );
      setQuery("");
    }
  };

  return (
    <nav
      id="hset-page-navigation"
      data-harbor-sidebar
      data-tv-nav-zone
      className="sset-nav"
      aria-label={t("Settings")}
    >
      <div className="sset-nav-top">
        <p className="sset-brand">{t("Settings")}</p>
        <p className="sset-account" title={account}>
          {account}
        </p>
        <SearchField
          value={query}
          onChange={setQuery}
          onSubmit={submit}
          size="sm"
          placeholder={t("Search settings")}
          className="sset-search"
        />
        {!searching && (
          <SegmentedPills
            className="sset-pills"
            size="sm"
            label={t("Settings")}
            value={scope}
            onChange={setScope}
            options={[
              { id: "personal", label: t("Personal") },
              { id: "app", label: harborServer() ? t("Server") : t("App") },
            ]}
          />
        )}
      </div>

      <div className="sset-nav-list" key={searching ? "search" : scope}>
        {searching ? (
          <SearchResults
            pages={matches ?? []}
            options={optionMatches ?? []}
            active={active}
            meta={meta}
            onSelect={(id) => {
              onSelect(id);
              setQuery("");
            }}
            onJump={(id, anchor, tab) => {
              onJump(id, anchor, tab);
              setQuery("");
            }}
          />
        ) : (
          groups
            .filter((group) => group.scope === scope)
            .map((group) => (
              <div
                key={group.id}
                className="sset-nav-group"
                role="group"
                aria-label={t(group.label)}
              >
                <p className="sset-nav-label">{t(group.label)}</p>
                {group.sections.map((id) => (
                  <NavItem
                    key={id}
                    id={id}
                    label={t(studioSectionLabel(id, meta))}
                    on={id === active}
                    onPick={onSelect}
                  />
                ))}
              </div>
            ))
        )}
      </div>
    </nav>
  );
}

function NavItem({
  id,
  label,
  on,
  onPick,
}: {
  id: SectionId;
  label: string;
  on: boolean;
  onPick: (id: SectionId) => void;
}) {
  return (
    <button
      type="button"
      data-tv-nav-cell
      className="sset-nav-item"
      aria-current={on ? "page" : undefined}
      onClick={() => onPick(id)}
    >
      <span className="sset-nav-icon" aria-hidden>
        <SetIcon name={SECTION_ICONS[id]} size={16} />
      </span>
      <span className="sset-nav-text">{label}</span>
    </button>
  );
}

function SearchResults({
  pages,
  options,
  active,
  meta,
  onSelect,
  onJump,
}: {
  pages: Array<{ id: SectionId; label: string }>;
  options: Array<{ label: string; section: SectionId; tab?: string; anchorTitle?: string }>;
  active: SectionId;
  meta: Record<SectionId, { label: string; sub: string }>;
  onSelect: (id: SectionId) => void;
  onJump: (id: SectionId, anchor?: string, tab?: string) => void;
}) {
  const t = useT();
  if (pages.length === 0 && options.length === 0) {
    return <p className="sset-nav-empty">{t("No settings match that.")}</p>;
  }
  return (
    <>
      {pages.length > 0 && (
        <div className="sset-nav-group">
          <p className="sset-nav-label">{t("Pages")}</p>
          {pages.map((page) => (
            <NavItem
              key={page.id}
              id={page.id}
              label={t(STUDIO_LABELS[page.id] ?? page.label)}
              on={page.id === active}
              onPick={onSelect}
            />
          ))}
        </div>
      )}
      {options.length > 0 && (
        <div className="sset-nav-group">
          <p className="sset-nav-label">{t("Settings")}</p>
          {options.slice(0, 24).map((option, i) => (
            <button
              key={`${option.section}-${option.label}-${i}`}
              type="button"
              data-tv-nav-cell
              className="sset-nav-item sset-nav-result"
              onClick={() =>
                onJump(
                  option.section,
                  option.anchorTitle ? settingsAnchor(option.anchorTitle) : undefined,
                  option.tab,
                )
              }
            >
              <span className="sset-nav-icon" aria-hidden>
                <SetIcon name={SECTION_ICONS[option.section]} size={16} />
              </span>
              <span className="sset-nav-stack">
                <span className="sset-nav-text">{t(option.label)}</span>
                <span className="sset-nav-where">
                  {t(studioSectionLabel(option.section, meta))}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
