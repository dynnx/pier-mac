import { useMemo } from "react";
import {
  recentChannels,
  recordChannelPlay,
  useChannelStatsVersion,
  type ChannelStat,
} from "@/lib/iptv/channel-stats";
import { liveChannelSource } from "@/lib/iptv/playback-source";
import type { IptvChannel } from "@/lib/iptv/types";
import { useTabLocked } from "@/lib/parental";
import { useSettings } from "@/lib/settings";
import type { PlayerSrc } from "@/lib/view";

/** Live channels count as "continue watching" for a day after they were last on. */
export const LIVE_RECENT_MS = 24 * 60 * 60 * 1000;

/** Channels played in the last day, newest first. None while Live TV is locked or the owner keeps it out. */
export function useRecentLiveChannels(limit: number): ChannelStat[] {
  const version = useChannelStatsVersion();
  const locked = useTabLocked("liveTv");
  const { cwLiveTv } = useSettings().settings;
  return useMemo(() => {
    if (locked || !cwLiveTv) return [];
    const since = Date.now() - LIVE_RECENT_MS;
    return recentChannels(limit).filter((stat) => stat.lastAt >= since);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, locked, cwLiveTv, limit]);
}

function statToChannel(stat: ChannelStat): IptvChannel {
  return {
    id: stat.id,
    tvgId: null,
    name: stat.name,
    logo: stat.logo,
    group: stat.group,
    url: stat.url,
    catchupSource: null,
    durationSec: null,
    attrs: {},
  };
}

/** Plays a remembered channel the way Live TV does, and counts the play. */
export function playLiveStat(stat: ChannelStat, openPlayer: (src: PlayerSrc) => void): void {
  const channel = statToChannel(stat);
  recordChannelPlay(channel);
  openPlayer(liveChannelSource(channel));
}

/** Two letters for a channel tile without a logo: "NBC News NOW" → "NN". */
export function channelInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toLocaleUpperCase();
  return (words[0][0] + words[1][0]).toLocaleUpperCase();
}
