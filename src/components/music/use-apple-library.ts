import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { APPLE_MUSIC, APPLE_MUSIC_COVERS_EVENT } from "@/lib/music/apple-music";
import { connectSource, loadConnectorLibrary } from "@/lib/music/catalog";
import type { MusicCatalogRow } from "@/lib/music/types";

export type AppleLibraryStatus = "idle" | "loading" | "ready" | "error";

/** Reads the Music app's library while `enabled`, and keeps it fresh as covers arrive. */
export function useAppleLibrary(enabled: boolean) {
  const [rows, setRows] = useState<MusicCatalogRow[]>([]);
  const [status, setStatus] = useState<AppleLibraryStatus>("idle");
  const [error, setError] = useState("");
  // Counts full reads, so a list built from them knows when to read again.
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);

  const load = (again: boolean) => {
    const run = ++generation.current;
    const current = () => run === generation.current;
    setStatus("loading");
    setError("");
    void (async () => {
      try {
        if (again) await connectSource(APPLE_MUSIC, {});
        const next = await loadConnectorLibrary(APPLE_MUSIC);
        if (!current()) return;
        setRows(next);
        setStatus("ready");
        setRevision((value) => value + 1);
      } catch (cause) {
        if (!current()) return;
        setError(cause instanceof Error ? cause.message : String(cause));
        setStatus("error");
      }
    })();
  };

  useEffect(() => {
    if (!enabled) return;
    load(false);
    // Covers trickle in after the first visit; the shelves stay up while they are filled in.
    const covers = listen(APPLE_MUSIC_COVERS_EVENT, () => {
      const run = generation.current;
      void loadConnectorLibrary(APPLE_MUSIC)
        .then((next) => {
          if (run === generation.current) setRows(next);
        })
        .catch(() => {});
    });
    return () => {
      generation.current += 1;
      void covers.then((stop) => stop()).catch(() => {});
    };
  }, [enabled]);

  return { rows, status, error, revision, refresh: () => load(true) };
}
