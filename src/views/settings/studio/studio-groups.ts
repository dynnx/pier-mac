import { TOP_GROUPS } from "../groups";
import type { SectionId } from "../shared";

/**
 * Studio's settings navigation. The pills split the pages into what follows the person
 * (Personal) and what belongs to the app on this machine (App). Every page from TOP_GROUPS is
 * listed here; a page missing from this table still shows, under "More", so none is lost.
 */
export type StudioScope = "personal" | "app";

export type StudioNavGroup = {
  id: string;
  scope: StudioScope;
  label: string;
  sections: SectionId[];
};

const TABLE: StudioNavGroup[] = [
  {
    id: "preferences",
    scope: "personal",
    label: "Preferences",
    sections: ["basics", "language", "subtitles", "theme", "badges", "awardIcons"],
  },
  {
    id: "watching",
    scope: "personal",
    label: "Watching",
    sections: [
      "player",
      "playerLayout",
      "anime",
      "streaming",
      "streamFilters",
      "library",
      "plugins",
    ],
  },
  {
    id: "account",
    scope: "personal",
    label: "Account",
    sections: ["account", "trackers", "relay", "dmNotifications"],
  },
  { id: "automation", scope: "personal", label: "Automation", sections: ["webhooks"] },
  {
    id: "engine",
    scope: "app",
    label: "Engine & storage",
    sections: ["mpv", "shaders", "p2p", "storage"],
  },
  {
    id: "controls",
    scope: "app",
    label: "Controls & screens",
    sections: ["hotkeys", "controllers", "remotes", "tv", "bigPicture"],
  },
  { id: "system", scope: "app", label: "System", sections: ["updates", "advanced"] },
  { id: "help", scope: "app", label: "Help", sections: ["bug", "support", "licenses", "icons"] },
];

/** The groups with only the pages this build shows, plus any page the table forgot. */
export function studioNavGroups(): StudioNavGroup[] {
  const visible = new Set<SectionId>(TOP_GROUPS.flatMap((group) => group.children));
  const listed = new Set<SectionId>();
  const groups: StudioNavGroup[] = [];
  for (const group of TABLE) {
    const sections = group.sections.filter((id) => visible.has(id));
    sections.forEach((id) => listed.add(id));
    if (sections.length > 0) groups.push({ ...group, sections });
  }
  const rest = [...visible].filter((id) => !listed.has(id));
  if (rest.length > 0) groups.push({ id: "more", scope: "app", label: "More", sections: rest });
  return groups;
}

export function scopeOfSection(id: SectionId): StudioScope {
  return studioNavGroups().find((group) => group.sections.includes(id))?.scope ?? "personal";
}

/** Shorter names for a few pages, matching the reference's "General". */
export const STUDIO_LABELS: Partial<Record<SectionId, string>> = {
  basics: "General",
};
