import { memo } from "react";
import type { ComponentProps } from "react";
import type { PlayerSnapshot } from "@/lib/player/bridge";
import { mapErrorSourceKey } from "@/lib/player/html5/error-map";
import type { PlayerSrc } from "@/lib/view";
import { isLivePlaybackSrc } from "@/lib/player/live-src";
import { useIsStudio } from "@/chrome/studio/use-studio";
import { useActiveKid } from "@/lib/profiles";
import { StudioLiveLoader } from "@/views/live/studio/studio-live-loader";
import { CinematicPlayerLoader } from "./cinematic-player-loader";
import { LiveChannelError } from "./live-channel-error";
import { LocalFileError } from "./local-file-error";

export const LoaderLayer = memo(function LoaderLayer({
  src,
  snap,
  isLocalSrc,
  forceShow,
  sourceFailed,
  onCancel,
  onExit,
  engineStats,
  onShowingChange,
  onRetry,
  onBrowseChannels,
}: {
  src: PlayerSrc;
  snap: PlayerSnapshot;
  isLocalSrc: boolean;
  forceShow: boolean;
  sourceFailed: boolean;
  onCancel: () => void;
  onExit?: () => void;
  engineStats: ComponentProps<typeof CinematicPlayerLoader>["engineStats"];
  onShowingChange: (showing: boolean) => void;
  onRetry: () => void;
  onBrowseChannels?: () => void;
}) {
  const isLiveSrc = isLivePlaybackSrc(src);
  const studioLive = useIsStudio() && !useActiveKid() && isLiveSrc;
  return (
    <>
      {(isLocalSrc || isLiveSrc) && snap.errorCode != null ? null : studioLive ? (
        <StudioLiveLoader
          src={src}
          snap={snap}
          forceShow={forceShow}
          onCancel={onCancel}
          onShowingChange={onShowingChange}
        />
      ) : (
        <CinematicPlayerLoader
          src={src}
          snap={snap}
          forceShow={forceShow}
          failed={sourceFailed && !isLocalSrc && !isLiveSrc}
          onCancel={onCancel}
          onExit={onExit}
          engineStats={engineStats}
          onShowingChange={onShowingChange}
        />
      )}

      {isLocalSrc && snap.errorCode != null && (
        <LocalFileError
          path={src.url}
          errorSourceKey={mapErrorSourceKey(snap.errorCode)}
          errorDetail={snap.errorMessage}
          onBack={onCancel}
          onRetry={onRetry}
        />
      )}

      {!isLocalSrc && isLiveSrc && snap.errorCode != null && (
        <LiveChannelError
          channelName={src.title ?? src.meta.name}
          onBack={onCancel}
          onRetry={onRetry}
          onBrowse={onBrowseChannels}
        />
      )}
    </>
  );
});
