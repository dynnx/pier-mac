/** The body tabs of the Studio title layout, and which detail section belongs to which. */
export type StudioDetailTab = "episodes" | "details" | "cast" | "related";

const CAST = new Set(["crew", "cast", "animeCharacters"]);
const RELATED = new Set([
  "collection",
  "moreLikeThis",
  "similar",
  "animeRelated",
  "animeAdaptations",
]);
const EPISODES = new Set(["episodeHeatmap", "animeAiring"]);

export function studioSectionTab(key: string, hasEpisodes: boolean): StudioDetailTab {
  if (CAST.has(key)) return "cast";
  if (RELATED.has(key)) return "related";
  if (hasEpisodes && EPISODES.has(key)) return "episodes";
  return "details";
}
