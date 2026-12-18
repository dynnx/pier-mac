import { useEffect, useRef, useState } from "react";
import { Row, RowSkeletonCard } from "@/components/row";
import { StreamingRail } from "@/components/streaming-rail";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { CATALOG_REQUEST_TIMEOUT_MS, withTimeout } from "@/lib/progressive-rows";
import { CATEGORIES, fetchCategoryBatch } from "@/lib/providers/service-catalog";
import { SERVICES, providerIdsFor } from "@/lib/providers/streaming";
import { useSettings, type StreamingService } from "@/lib/settings";
import { useView } from "@/lib/view";
import { bpStreamingTab } from "@/views/big-picture/bp-home-mix";
import { bpMixTitles } from "@/views/big-picture/use-bp-service-rows";
import { useMixSizes } from "./home-look";
import { LogoCard, MIX_FOCUS } from "./wide-card";

const CARDS = 14;
const LOADING = 6;
const KEEP_MS = 30 * 60_000;
const LAST_TAB = "harbor.home.streamingTab.v1";
const NO_METAS: Meta[] = [];

const popular = new Map<string, { at: number; metas: Meta[] }>();

function keptTitles(key: string): Meta[] | undefined {
  const entry = popular.get(key);
  return entry && Date.now() - entry.at < KEEP_MS ? entry.metas : undefined;
}

function readLastTab(): StreamingService | null {
  try {
    const saved = localStorage.getItem(LAST_TAB);
    return saved && saved in SERVICES ? (saved as StreamingService) : null;
  } catch {
    return null;
  }
}

function writeLastTab(service: StreamingService): void {
  try {
    localStorage.setItem(LAST_TAB, service);
  } catch {
    // A full or blocked store only means the first tab opens next time.
  }
}

/** What is popular on a service right now, or null while it loads. */
function useServiceTitles(service: StreamingService | null): Meta[] | null {
  const { settings } = useSettings();
  const { tmdbKey, region } = settings;
  const key = `${service}:${region}`;
  const [loaded, setLoaded] = useState<{ key: string; metas: Meta[] }>();
  useEffect(() => {
    if (!service || !tmdbKey || keptTitles(key)) return;
    let alive = true;
    withTimeout(
      fetchCategoryBatch(tmdbKey, providerIdsFor(SERVICES[service]), region, CATEGORIES[0], 0, 1),
      CATALOG_REQUEST_TIMEOUT_MS,
    )
      .then((batch) => bpMixTitles(batch.movies, batch.series).slice(0, CARDS))
      .catch(() => NO_METAS)
      .then((metas) => {
        if (metas.length > 0) popular.set(key, { at: Date.now(), metas });
        if (alive) setLoaded({ key, metas });
      });
    return () => {
      alive = false;
    };
  }, [key, service, tmdbKey, region]);
  return keptTitles(key) ?? (loaded?.key === key ? loaded.metas : null);
}

function Tabs({
  services,
  value,
  label,
  onPick,
}: {
  services: StreamingService[];
  value: StreamingService;
  label: string;
  onPick: (service: StreamingService) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="mix-tabs -my-2 ms-2 flex min-w-0 flex-1 items-center gap-5 self-center overflow-x-auto"
    >
      {services.map((service) => (
        <button
          key={service}
          type="button"
          role="tab"
          aria-selected={service === value}
          onClick={(e) => {
            onPick(service);
            e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
          }}
          className={`mix-tab h-11 shrink-0 whitespace-nowrap text-[15px] font-medium transition-colors hover:text-ink aria-selected:text-ink ${MIX_FOCUS} focus-visible:ring-inset focus-visible:ring-offset-0 ${
            service === value ? "text-ink" : "text-ink-muted"
          }`}
        >
          {SERVICES[service].name}
        </button>
      ))}
    </div>
  );
}

/** Streaming as one row: the services as text tabs, and what is popular on the chosen one. */
export function StreamingMixRow({ services }: { services: StreamingService[] }) {
  const t = useT();
  const { settings } = useSettings();
  const { openService } = useView();
  const { wide } = useMixSizes();
  const [picked, setPicked] = useState(readLastTab);
  const rowRef = useRef<HTMLDivElement>(null);
  const service = bpStreamingTab(services, picked);
  const metas = useServiceTitles(service);

  useEffect(() => {
    rowRef.current?.querySelector(".harbor-row-track")?.scrollTo({ left: 0 });
  }, [service]);

  if (!service) return null;
  // The titles of a service come from TMDB. Without it the services stay tiles to open.
  if (!settings.tmdbKey) return <StreamingRail services={services} />;

  const title = t("Your Streaming");
  const pick = (next: StreamingService) => {
    writeLastTab(next);
    setPicked(next);
  };
  // One list: the row gives every child a place, so an empty one would leave a gap.
  const tiles = !metas ? (
    Array.from({ length: LOADING }, (_, i) => (
      <RowSkeletonCard key={`loading-${i}`} shape="landscape" />
    ))
  ) : metas.length > 0 ? (
    metas.map((meta) => <LogoCard key={`${service}:${meta.id}`} meta={meta} />)
  ) : (
    <p key="none" className="flex aspect-video items-center text-[15px] text-ink-muted">
      {t("Nothing to show here right now.")}
    </p>
  );
  return (
    <div ref={rowRef}>
      <Row
        title={title}
        titleClassName="shrink-0 text-ink"
        titleExtra={<Tabs services={services} value={service} label={title} onPick={pick} />}
        min={wide}
        shape="landscape"
        onViewAll={() => openService(service)}
      >
        {tiles}
      </Row>
    </div>
  );
}
