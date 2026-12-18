import { useState } from "react";
import type { NewEpisode } from "@/lib/new-episodes";

/**
 * The picture for an episode card. One that is not out yet often has no still of its own, so a
 * picture that fails gives way to the show's wide art, then its poster, then nothing.
 */
export function useEpisodeArt(ep: NewEpisode) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const wide = /^tt\d+$/.test(ep.seriesId)
    ? `https://images.metahub.space/background/medium/${ep.seriesId}/img`
    : null;
  const art = [ep.still, wide, ep.poster].find((url) => !!url && !failed.includes(url)) ?? null;
  const onError = () => art && setFailed((before) => [...before, art]);
  return { art, onError };
}
