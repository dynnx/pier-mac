import { useEffect, useState } from "react";
import { Blocks, CheckCircle2, ChevronRight, CircleSlash, Store } from "lucide-react";
import { AddonLogo } from "@/components/addon-logo";
import {
  Button,
  EmptyState,
  SearchField,
  SegmentedPills,
  Skeleton,
  Toggle,
  staggerStyle,
} from "@/components/studio";
import { ADDON_LIST_SAVED, isAddonEnabled, setAddonEnabled } from "@/lib/addon-store";
import type { ResolvedAddon } from "@/lib/addons-store/store";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";
import { PANEL } from "./shared";

type Show = "all" | "on" | "off";

const idOf = (r: ResolvedAddon) => r.manifest?.id ?? r.curated?.id ?? r.transportUrl;

/** What an add-on is used for, read from the resources its manifest declares. */
function usesOf(t: (k: string) => string, r: ResolvedAddon): string[] {
  const names = new Set(
    (r.manifest?.resources ?? []).map((res) => (typeof res === "string" ? res : res.name)),
  );
  if ((r.manifest?.catalogs?.length ?? 0) > 0) names.add("catalog");
  const out: string[] = [];
  if (names.has("stream")) out.push(t("Streams"));
  if (names.has("catalog")) out.push(t("Catalogs"));
  if (names.has("meta")) out.push(t("Metadata"));
  if (names.has("subtitles")) out.push(t("Subtitles"));
  return out;
}

/**
 * The installed Stremio add-ons as a list of connected services: what each is used for, whether
 * it is answering, a switch to pause it, and its own page a click away.
 */
export function AddonsPane({
  installed,
  loading,
  onAddLink,
}: {
  installed: ResolvedAddon[];
  loading: boolean;
  onAddLink: () => void;
}) {
  const t = useT();
  const { openAddonDetail, setView } = useView();
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [, setTick] = useState(0);

  // The switch state lives in the add-on store; another surface turning one off re-reads it here.
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    window.addEventListener("harbor:addons-changed", bump);
    window.addEventListener(ADDON_LIST_SAVED, bump);
    return () => {
      window.removeEventListener("harbor:addons-changed", bump);
      window.removeEventListener(ADDON_LIST_SAVED, bump);
    };
  }, []);

  const q = query.trim().toLowerCase();
  // Read on every render: the switch state lives in the add-on store, and the tick above renders
  // again when it changes.
  const rows = installed.filter((r) => {
    const name = `${r.manifest?.name ?? ""} ${r.manifest?.description ?? ""}`.toLowerCase();
    if (q && !name.includes(q)) return false;
    const on = isAddonEnabled(r.transportUrl);
    return show === "all" || (show === "on" ? on : !on);
  });

  const toggle = (r: ResolvedAddon, next: boolean) => {
    setAddonEnabled(r.transportUrl, next);
    window.dispatchEvent(
      new CustomEvent("harbor:addons-changed", { detail: { id: idOf(r), enabled: next } }),
    );
  };

  const header = (
    <div className="flex flex-wrap items-center gap-2">
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder={t("Search add-ons")}
        size="sm"
        className="w-[260px]"
      />
      <SegmentedPills<Show>
        label={t("Show")}
        size="sm"
        options={[
          { id: "all", label: t("All") },
          { id: "on", label: t("Turned on") },
          { id: "off", label: t("Turned off") },
        ]}
        value={show}
        onChange={setShow}
      />
      <div className="ms-auto flex items-center gap-2">
        <Button icon={<Store size={15} />} onClick={() => setView("addons")}>
          {t("Add-on store")}
        </Button>
        <Button onClick={onAddLink}>{t("Add-on link")}</Button>
      </div>
    </div>
  );

  if (loading && installed.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <div className={`${PANEL} flex flex-col gap-1 p-2`}>
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-14" rounded="md" />
          ))}
        </div>
      </div>
    );
  }

  if (installed.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <EmptyState
          className="studio-anim-fade-up py-20"
          icon={<Blocks size={22} strokeWidth={1.8} />}
          title={t("No add-ons installed")}
          description={t(
            "Add-ons bring catalogs, streams and subtitles. Find some in the add-on store.",
          )}
          action={
            <Button variant="primary" onClick={() => setView("addons")}>
              {t("Add-on store")}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {header}
      {rows.length === 0 ? (
        <EmptyState
          className="studio-anim-fade-in py-16"
          title={t("No add-ons match")}
          description={t("Try another search or filter.")}
        />
      ) : (
        <div
          key={show}
          className={`${PANEL} studio-stagger flex flex-col divide-y divide-edge-soft overflow-hidden`}
        >
          {rows.map((r, i) => {
            const on = isAddonEnabled(r.transportUrl);
            const name = r.manifest?.name ?? r.transportUrl;
            const uses = usesOf(t, r);
            return (
              <div
                key={r.transportUrl}
                style={staggerStyle(i)}
                className="group relative flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-[var(--studio-hover)]"
              >
                <button
                  type="button"
                  aria-label={name}
                  onClick={() => openAddonDetail(idOf(r))}
                  className="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/40"
                />
                <span className="pointer-events-none grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-[var(--studio-radius-md)] bg-elevated">
                  <AddonLogo
                    addonId={idOf(r)}
                    addonName={name}
                    manifestLogo={r.manifest?.logo ?? null}
                    size="xl"
                  />
                </span>
                <div className="pointer-events-none min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium text-ink">{name}</p>
                  <p className="truncate text-[12px] text-ink-subtle">
                    {[r.manifest?.version ? `v${r.manifest.version}` : null, ...uses]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {on ? (
                  <span className="pointer-events-none inline-flex shrink-0 items-center gap-1.5 text-[12.5px] text-success">
                    <CheckCircle2 size={14} strokeWidth={2.2} aria-hidden />
                    {t("Ready")}
                  </span>
                ) : (
                  <span className="pointer-events-none inline-flex shrink-0 items-center gap-1.5 text-[12.5px] text-ink-subtle">
                    <CircleSlash size={13} aria-hidden />
                    {t("Turned off")}
                  </span>
                )}
                <span className="relative z-[1]">
                  <Toggle checked={on} label={name} onChange={(v) => toggle(r, v)} />
                </span>
                <ChevronRight
                  size={16}
                  aria-hidden
                  className="dir-icon pointer-events-none shrink-0 text-ink-subtle transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
