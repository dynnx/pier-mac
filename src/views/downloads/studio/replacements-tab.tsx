import { useState, type ReactNode } from "react";
import { Link2 } from "lucide-react";
import { Badge, Button, EmptyState, Select, Toggle, staggerStyle } from "@/components/studio";
import {
  clearReplacement,
  deleteReplacedFile,
  setDeleteReplaced,
  useReplacements,
  type Replacement,
} from "@/lib/auto-download/replacements";
import { useT } from "@/lib/i18n";
import { useNow } from "../auto-download-controls";
import { episodeCode, relativeFromNow } from "./format";

type Filter = "all" | Replacement["status"];

export function DeleteReplacedCard() {
  const t = useT();
  const { deleteReplaced } = useReplacements();
  return (
    <div className="flex items-center gap-4 rounded-[var(--studio-radius-lg)] bg-surface px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium text-ink">
          {t("Delete replaced files automatically")}
        </p>
        <p className="mt-0.5 text-[12.5px] text-ink-muted">
          {t("Remove the old files once a better release is in your library.")}
        </p>
      </div>
      <Toggle
        label={t("Delete replaced files automatically")}
        checked={deleteReplaced}
        onChange={setDeleteReplaced}
      />
    </div>
  );
}

function useStatusLabel() {
  const t = useT();
  return (s: Replacement["status"]) =>
    s === "downloading" ? t("Downloading") : s === "replaced" ? t("Replaced") : t("Failed");
}

/** Files rules replaced with better releases, and the old files they left behind. */
export function ReplacementsTab() {
  const t = useT();
  const { items } = useReplacements();
  const statusLabel = useStatusLabel();
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const now = useNow();
  const shown = items.filter((r) => filter === "all" || r.status === filter);
  const selected = shown.find((r) => r.id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-5">
      <DeleteReplacedCard />
      <div>
        <Select
          label={t("Show replacements")}
          value={filter}
          options={[
            { value: "all", label: t("All replacements") },
            { value: "downloading", label: t("Downloading") },
            { value: "replaced", label: t("Replaced") },
            { value: "failed", label: t("Failed") },
          ]}
          onChange={(v) => setFilter(v as Filter)}
          width={200}
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {shown.length === 0 ? (
            <EmptyState
              icon={<Link2 size={22} aria-hidden />}
              title={t("No replacements")}
              description={t("Replaced files appear here when a rule downloads a better release.")}
            />
          ) : (
            <ul className="studio-stagger -mx-3 flex flex-col" data-tv-nav-zone="">
              {shown.map((r, i) => (
                <li key={r.id} style={staggerStyle(i)}>
                  <button
                    type="button"
                    data-tv-nav-cell=""
                    aria-pressed={r.id === selectedId}
                    onClick={() => setSelectedId(r.id)}
                    className={`flex w-full items-center gap-3 rounded-[var(--studio-radius-lg)] px-3 py-2.5 text-start transition-colors ${
                      r.id === selectedId ? "bg-raised" : "hover:bg-[var(--studio-hover)]"
                    }`}
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-[13.5px] font-medium text-ink">
                        {[r.title, episodeCode(r.season, r.episode)].filter(Boolean).join(" · ")}
                      </span>
                      <span className="truncate text-[12px] text-ink-subtle">
                        {relativeFromNow(r.at, now)}
                      </span>
                    </span>
                    <Badge
                      tone={
                        r.status === "failed"
                          ? "danger"
                          : r.status === "replaced"
                            ? "success"
                            : "neutral"
                      }
                    >
                      {statusLabel(r.status)}
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0 rounded-[var(--studio-radius-lg)] border border-edge-soft p-5">
          {selected ? (
            <ReplacementDetail key={selected.id} r={selected} />
          ) : (
            <p className="py-10 text-center text-[13px] text-ink-subtle">
              {t("Choose a replacement to see its files.")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function FileBlock({ label, name, note }: { label: string; name: string; note?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[12px] text-ink-subtle">{label}</span>
      <span className="break-all text-[13px] text-ink">{name || "—"}</span>
      {note && <span className="text-[12px] text-ink-muted">{note}</span>}
    </div>
  );
}

function ReplacementDetail({ r }: { r: Replacement }) {
  const t = useT();
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="studio-anim-fade-in flex flex-col gap-5">
      <h3 className="text-[15px] font-semibold text-ink">
        {[r.title, episodeCode(r.season, r.episode)].filter(Boolean).join(" · ")}
      </h3>
      <FileBlock
        label={t("Old file")}
        name={r.oldPath}
        note={[r.oldLabel, r.oldDeleted ? t("Deleted") : null].filter(Boolean).join(" · ")}
      />
      <FileBlock label={t("New release")} name={r.newLabel} />
      {problem && <p className="text-[12.5px] text-danger">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        {r.status === "replaced" && !r.oldDeleted && (
          <Button
            variant="danger"
            size="sm"
            loading={busy}
            onClick={() => {
              setProblem("");
              setBusy(true);
              deleteReplacedFile(r.id)
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("Delete old file")}
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={() => clearReplacement(r.id)}>
          {t("Remove from list")}
        </Button>
      </div>
    </div>
  );
}
