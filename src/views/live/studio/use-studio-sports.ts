import { useCallback, useEffect, useRef, useState } from "react";
import { fetchSports, type SportsGame } from "@/lib/sports/espn";

/**
 * Today's games for the Live TV page. Same polling as the classic Live home, plus a manual
 * refresh and a loading flag for the first answer.
 */
export function useStudioSports(opts: { enabled: boolean; leagues: string[] }): {
  games: SportsGame[];
  loading: boolean;
  refreshing: boolean;
  refresh: () => void;
} {
  const { enabled, leagues } = opts;
  const [games, setGames] = useState<SportsGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const key = leagues.join(",");
  const tickRef = useRef<(manual: boolean) => void>(() => {});

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setLoading(true);
    const tick = (manual: boolean) => {
      if (!manual && document.visibilityState !== "visible") return;
      if (manual) setRefreshing(true);
      fetchSports(leagues)
        .then((g) => {
          if (!cancelled) setGames(g);
        })
        .catch(() => {})
        .finally(() => {
          if (cancelled) return;
          setLoading(false);
          if (manual) setRefreshing(false);
        });
    };
    tickRef.current = tick;
    tick(false);
    // Each league is a request of its own, so a long list is read less often.
    const timer = window.setInterval(() => tick(false), leagues.length > 10 ? 45_000 : 12_000);
    const onVis = () => {
      if (document.visibilityState === "visible") tick(false);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      tickRef.current = () => {};
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);

  const refresh = useCallback(() => tickRef.current(true), []);
  return { games, loading, refreshing, refresh };
}
