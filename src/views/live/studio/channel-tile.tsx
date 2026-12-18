import { useState } from "react";
import type { IptvChannel } from "@/lib/iptv/types";

/** Two letters for a channel with no logo: "NBC News NOW" → "NN". */
export function channelInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "TV";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** The number the playlist gives a channel, or its place in the list. */
export function channelNumber(ch: IptvChannel, index: number): string {
  const n = ch.attrs?.["tvg-chno"] || ch.attrs?.["channel-number"] || ch.attrs?.["tvg-num"];
  if (n && /^\d{1,5}(\.\d+)?$/.test(n.trim())) return n.trim();
  return String(index + 1);
}

const SIZES = {
  sm: "h-[34px] w-[46px] rounded-[8px] text-[11px]",
  md: "h-[44px] w-[60px] rounded-[8px] text-[13px]",
  lg: "h-[60px] w-[90px] rounded-[10px] text-[17px]",
  xl: "h-[135px] w-[210px] rounded-[var(--studio-radius-lg)] text-[34px]",
} as const;

/** A channel's logo on a raised rounded tile, or its initials when there is no logo. */
export function ChannelTile({
  channel,
  size = "sm",
  className = "",
}: {
  channel: Pick<IptvChannel, "name" | "logo">;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const logo = channel.logo && failed !== channel.logo ? channel.logo : null;
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center overflow-hidden bg-raised font-semibold tracking-[0.02em] text-ink-muted ${SIZES[size]} ${className}`}
    >
      {logo ? (
        <img
          src={logo}
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(logo)}
          className="h-[72%] w-[78%] object-contain"
        />
      ) : (
        <span>{channelInitials(channel.name)}</span>
      )}
    </span>
  );
}
