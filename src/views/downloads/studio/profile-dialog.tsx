import { useMemo, useState } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";
import { Button, Dialog, IconButton, Select } from "@/components/studio";
import {
  RESOLUTION_CHOICES,
  evaluateRelease,
  profileById,
  randomId,
  removeProfile,
  saveProfile,
  type DownloadProfile,
  type ProfileCondition,
  type ProfileScope,
} from "@/lib/auto-download/profiles";
import { useT } from "@/lib/i18n";
import { inputClass } from "./format";

type Kind = ProfileCondition["kind"];

const KIND_ORDER: Kind[] = [
  "prefer",
  "avoid",
  "require",
  "block",
  "maxResolution",
  "minResolution",
];

function resolutionLabel(h: number): string {
  return h === 2160 ? "4K" : `${h}p`;
}

/** Create or edit a download profile, and try release names against it before saving. */
export function ProfileDialog({
  profileId,
  onClose,
  onSaved,
}: {
  profileId: string | null;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const t = useT();
  const existing = profileById(profileId);
  const [name, setName] = useState(existing?.name ?? "");
  const [scope, setScope] = useState<ProfileScope>(existing?.scope ?? "selected");
  const [conditions, setConditions] = useState<ProfileCondition[]>(existing?.conditions ?? []);
  const [samples, setSamples] = useState("");
  const [tried, setTried] = useState<string[] | null>(null);

  const kindLabel: Record<Kind, string> = {
    prefer: t("Prefer"),
    avoid: t("Avoid"),
    require: t("Must include"),
    block: t("Never download"),
    maxResolution: t("Highest resolution"),
    minResolution: t("Lowest resolution"),
  };

  const scopes: { id: ProfileScope; title: string; description: string }[] = [
    {
      id: "all",
      title: t("All downloads"),
      description: t("Rules and downloads you start yourself."),
    },
    {
      id: "automatic",
      title: t("All automatic downloads"),
      description: t("Every rule, along with the rule's own profile."),
    },
    { id: "manual", title: t("Manual downloads"), description: t("Downloads you start yourself.") },
    {
      id: "selected",
      title: t("Only where selected"),
      description: t("Rules that select this profile."),
    },
  ];

  const draft: DownloadProfile = useMemo(
    () => ({
      id: existing?.id ?? "draft",
      name: name.trim(),
      scope,
      conditions: conditions.filter((c) => typeof c.value === "number" || c.value.trim()),
      createdAt: existing?.createdAt ?? Date.now(),
    }),
    [existing?.id, existing?.createdAt, name, scope, conditions],
  );

  const setKind = (id: string, kind: Kind) =>
    setConditions((list) =>
      list.map((c) => {
        if (c.id !== id) return c;
        if (kind === "maxResolution" || kind === "minResolution")
          return { id, kind, value: typeof c.value === "number" ? c.value : 1080 };
        return { id, kind, value: typeof c.value === "string" ? c.value : "" };
      }),
    );
  const setValue = (id: string, value: string | number) =>
    setConditions((list) =>
      list.map((c) => (c.id === id ? ({ ...c, value } as ProfileCondition) : c)),
    );

  const save = () => {
    if (!draft.name) return;
    const id = existing?.id ?? randomId();
    saveProfile({ ...draft, id });
    onSaved?.(id);
    onClose();
  };

  const results = tried?.map((line) => ({ line, verdict: evaluateRelease([draft], line) }));

  return (
    <Dialog
      onClose={onClose}
      title={existing ? t("Edit profile") : t("New profile")}
      width={640}
      footer={
        <>
          {existing && (
            <Button
              variant="danger"
              className="me-auto"
              icon={<Trash2 size={14} aria-hidden />}
              onClick={() => {
                removeProfile(existing.id);
                onClose();
              }}
            >
              {t("Delete")}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" disabled={!draft.name} onClick={save}>
            {t("Save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6 pt-1">
        <label className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-ink">{t("Name")}</span>
          <input
            data-tv-text-field=""
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] font-medium text-ink">{t("Applies to")}</legend>
          <div
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            role="radiogroup"
            data-tv-nav-zone=""
          >
            {scopes.map((s) => {
              const on = s.id === scope;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-tv-nav-cell=""
                  onClick={() => setScope(s.id)}
                  className={`flex flex-col gap-1 rounded-[var(--studio-radius-lg)] border px-4 py-3 text-start transition-[border-color,background-color] duration-150 ${
                    on
                      ? "border-ink/70 bg-elevated"
                      : "border-edge-soft hover:bg-[var(--studio-hover)]"
                  }`}
                >
                  <span className="text-[13px] font-medium text-ink">{s.title}</span>
                  <span className="text-[12px] leading-[17px] text-ink-muted">{s.description}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <section className="flex flex-col gap-2">
          <h3 className="text-[13px] font-medium text-ink">{t("What to download")}</h3>
          {conditions.length === 0 ? (
            <p className="text-[12.5px] text-ink-subtle">{t("No conditions yet.")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {conditions.map((c) => (
                <li key={c.id} className="studio-anim-fade-up flex items-center gap-2">
                  <Select
                    label={t("Condition")}
                    value={c.kind}
                    options={KIND_ORDER.map((k) => ({ value: k, label: kindLabel[k] }))}
                    onChange={(v) => setKind(c.id, v as Kind)}
                    width={180}
                  />
                  {typeof c.value === "number" ? (
                    <Select
                      label={kindLabel[c.kind]}
                      value={String(c.value)}
                      options={RESOLUTION_CHOICES.map((h) => ({
                        value: String(h),
                        label: resolutionLabel(h),
                      }))}
                      onChange={(v) => setValue(c.id, Number(v))}
                      width={120}
                    />
                  ) : (
                    <input
                      data-tv-text-field=""
                      className={`${inputClass} flex-1`}
                      value={c.value}
                      placeholder={t("A word, codec or release group")}
                      aria-label={kindLabel[c.kind]}
                      onChange={(e) => setValue(c.id, e.target.value)}
                    />
                  )}
                  <IconButton
                    label={t("Remove condition")}
                    icon={<X size={15} aria-hidden />}
                    onClick={() => setConditions((list) => list.filter((x) => x.id !== c.id))}
                  />
                </li>
              ))}
            </ul>
          )}
          <div>
            <Button
              variant="ghost"
              size="sm"
              icon={<Plus size={14} aria-hidden />}
              onClick={() =>
                setConditions((list) => [...list, { id: randomId(), kind: "prefer", value: "" }])
              }
            >
              {t("Add condition")}
            </Button>
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-[13px] font-medium text-ink">{t("Try a release name")}</h3>
          <textarea
            data-tv-text-field=""
            rows={3}
            value={samples}
            placeholder={t("One release name per line")}
            onChange={(e) => setSamples(e.target.value)}
            className={`${inputClass} h-auto resize-y py-2 font-mono text-[12px]`}
          />
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              disabled={!samples.trim()}
              onClick={() =>
                setTried(
                  samples
                    .split("\n")
                    .map((l) => l.trim())
                    .filter(Boolean),
                )
              }
            >
              {t("Try")}
            </Button>
          </div>
          {results && (
            <ul className="studio-anim-fade-in flex flex-col gap-1.5">
              {results.map(({ line, verdict }, i) => (
                <li key={i} className="flex items-start gap-2 text-[12px]">
                  {verdict.allowed ? (
                    <Check
                      size={14}
                      className="mt-px shrink-0 text-success"
                      aria-label={t("Allowed")}
                    />
                  ) : (
                    <X
                      size={14}
                      className="mt-px shrink-0 text-danger"
                      aria-label={t("Rejected")}
                    />
                  )}
                  <span className="min-w-0 flex-1 break-all font-mono text-ink-muted">{line}</span>
                  <span className="shrink-0 tabular-nums text-ink-subtle">
                    {verdict.allowed ? t("Score {score}", { score: verdict.score }) : t("Rejected")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Dialog>
  );
}
