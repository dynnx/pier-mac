import { useId, useState } from "react";
import { ChevronDown, ChevronRight, CircleCheck, CircleX, LoaderCircle } from "lucide-react";
import { staggerStyle } from "@/components/studio";
import { useT } from "@/lib/i18n";
import type { AssistantStep } from "./chat-store";

function StepIcon({ status }: { status: AssistantStep["status"] }) {
  if (status === "running") {
    return (
      <LoaderCircle
        size={14}
        strokeWidth={2}
        className="shrink-0 animate-spin text-ink-muted motion-reduce:animate-none"
      />
    );
  }
  if (status === "error")
    return <CircleX size={14} strokeWidth={2} className="shrink-0 text-danger" />;
  return <CircleCheck size={14} strokeWidth={2} className="shrink-0 text-ink-subtle" />;
}

function StepList({ steps, id }: { steps: AssistantStep[]; id: string }) {
  return (
    <ol id={id} className="studio-stagger mt-2 flex flex-col gap-1.5 border-s border-edge ps-3">
      {steps.map((s, i) => (
        <li
          key={s.id}
          className="studio-anim-fade-up flex min-w-0 items-center gap-2 text-[12.5px] leading-5 text-ink-muted"
          style={staggerStyle(i)}
        >
          <StepIcon status={s.status} />
          <span className={`truncate ${s.status === "error" ? "text-danger" : ""}`}>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The step log above an answer: "Working…" with the live list while the reply runs, then a
 * folded "Done in N steps" line that opens the same list.
 */
export function StepLog({ steps, working }: { steps: AssistantStep[]; working: boolean }) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [openWhileWorking, setOpenWhileWorking] = useState(true);

  if (working) {
    return (
      <div className="studio-anim-fade-in">
        <button
          type="button"
          aria-expanded={openWhileWorking}
          aria-controls={id}
          onClick={() => setOpenWhileWorking((v) => !v)}
          className="inline-flex items-center gap-1 rounded-[var(--studio-radius-xs)] text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
        >
          <span className="ai-text-shimmer">{t("Working…")}</span>
          <ChevronDown
            size={14}
            strokeWidth={2}
            className={`text-ink-subtle transition-transform duration-150 ${openWhileWorking ? "" : "-rotate-90"}`}
          />
        </button>
        {openWhileWorking && steps.length > 0 && <StepList steps={steps} id={id} />}
      </div>
    );
  }

  if (steps.length === 0) return null;
  const failed = steps.some((s) => s.status === "error");
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-[var(--studio-radius-xs)] text-[12.5px] text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
      >
        {failed ? (
          <CircleX size={14} strokeWidth={2} className="text-danger" />
        ) : (
          <CircleCheck size={14} strokeWidth={2} />
        )}
        <span>
          {steps.length === 1 ? t("Done in 1 step") : t("Done in {n} steps", { n: steps.length })}
        </span>
        <ChevronRight
          size={13}
          strokeWidth={2}
          className={`transition-transform duration-150 ${open ? "rotate-90" : ""}`}
        />
      </button>
      {open && <StepList steps={steps} id={id} />}
    </div>
  );
}
