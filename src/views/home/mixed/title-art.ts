import { useEffect, useMemo, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { prepareExpandingCardArtwork } from "@/lib/expanding-card-artwork";
import { sizeImageUrl } from "@/lib/img-size";
import { peekCachedLogo, resolveLogo } from "@/lib/logo";
import { useSettings } from "@/lib/settings";

/** The title's logo, or undefined while there is none. */
export function useTitleLogo(meta: Meta): string | undefined {
  const { settings } = useSettings();
  const { tmdbKey } = settings;
  const [found, setFound] = useState<{ id: string; logo: string | undefined }>();
  const cached = peekCachedLogo(tmdbKey, meta);
  useEffect(() => {
    if (cached) return;
    let alive = true;
    resolveLogo(tmdbKey, meta)
      .then((logo) => {
        if (alive) setFound({ id: meta.id, logo });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [cached, meta, tmdbKey]);
  return cached ?? (found?.id === meta.id ? found.logo : undefined);
}

/** A wide picture the title already carries. Some lists repeat the poster there, which is not one. */
export function ownWideArt(meta: Meta, banner?: string): string | undefined {
  if (banner) return banner;
  return meta.background && meta.background !== meta.poster ? meta.background : undefined;
}

type WideArt = {
  src: string | undefined;
  /** Only the poster is left. */
  portrait: boolean;
  onError: () => void;
};

/**
 * A wide picture for a title: its own, then whatever a lookup finds, then the poster. `wait`
 * holds the lookup back while a better picture may still come.
 */
export function useWideArt(meta: Meta, width: number, banner?: string, wait = false): WideArt {
  const { settings } = useSettings();
  const { tmdbKey } = settings;
  const [failed, setFailed] = useState<readonly string[]>([]);
  const [found, setFound] = useState<{ id: string; url: string | undefined }>();

  const own = useMemo(
    () =>
      [banner, ownWideArt(meta)]
        .filter((url): url is string => !!url)
        .map((url) => sizeImageUrl(url, width))
        .find((url) => !failed.includes(url)),
    [banner, meta, width, failed],
  );
  const searched = found?.id === meta.id;
  useEffect(() => {
    if (own || searched || wait) return;
    let alive = true;
    prepareExpandingCardArtwork(meta, tmdbKey)
      .catch(() => undefined)
      .then((url) => {
        if (alive) setFound({ id: meta.id, url });
      });
    return () => {
      alive = false;
    };
  }, [own, searched, wait, meta, tmdbKey]);

  const looked = searched && found.url && !failed.includes(found.url) ? found.url : undefined;
  const wide = own ?? looked;
  const src = wide ?? (searched ? meta.poster : undefined);
  return {
    src: src && !failed.includes(src) ? src : undefined,
    portrait: !wide,
    onError: () => src && setFailed((had) => [...had, src]),
  };
}
