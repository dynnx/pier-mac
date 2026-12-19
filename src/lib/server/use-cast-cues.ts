import { useEffect, type RefObject } from "react";
import type { PlayerBridge, PlayerSnapshot } from "@/lib/player/bridge";
import { subtitleTrackDownloadHeaders } from "@/lib/subtitles/provider-auth";
import { prepareSubtitle } from "@/lib/subtitles/prepare";
import { provideCastCues } from "./cast";
import { harborServer } from "./info";

/**
 * The TV gets the lines of a subtitle, not its address: the player has usually read them already,
 * and the server can't open the sites and sign-ins they come from.
 */
export function useServerCastCues(
  bridgeRef: RefObject<PlayerBridge | null>,
  snapRef: RefObject<PlayerSnapshot>,
): void {
  useEffect(() => {
    if (!harborServer()) return;
    return provideCastCues(async (url) => {
      const { subtitleTracks, subDelaySec } = snapRef.current;
      const track = subtitleTracks.find((one) => one.external && one.url === url);
      if (!track) return [];
      let cues = track.selected ? bridgeRef.current?.getSelectedTrackCues?.() : null;
      if (!cues) {
        const prepared = await prepareSubtitle({
          url,
          format: track.format,
          language: track.lang,
          release: track.release,
          allowLocalNetwork: track.localTrusted === true,
          requestHeaders: subtitleTrackDownloadHeaders(
            track.downloadAuth,
            url,
            track.providerDerived ?? Boolean(track.provider),
          ),
        });
        prepared.cleanup();
        cues = prepared.cues;
      }
      const late = subDelaySec || 0;
      return cues
        .map(({ start, end, text }) => ({ start: Math.max(0, start + late), end: end + late, text }))
        .filter((cue) => cue.end > cue.start);
    });
  }, [bridgeRef, snapRef]);
}
