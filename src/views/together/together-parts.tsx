import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Toggle } from "@/components/studio";

export const FIELD =
  "h-10 w-full min-w-0 rounded-[var(--studio-radius-md)] border border-edge bg-canvas px-3 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-subtle focus:border-ink/40 focus:ring-2 focus:ring-ink/15";
export const LABEL = "text-[13px] font-medium text-ink-muted";

/** A closed line of text that opens what most people never need. */
export function More({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 items-center gap-1.5 self-start rounded-[var(--studio-radius-md)] text-[14px] font-medium text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
      >
        {title}
        <ChevronDown
          size={15}
          aria-hidden
          className={`transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div id={id} className="studio-anim-fade-in flex flex-col gap-1 pt-1">
          {children}
        </div>
      )}
    </div>
  );
}

export function SwitchRow({
  title,
  checked,
  onChange,
  disabled,
}: {
  title: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-4 py-1.5">
      <span className={`text-[15px] leading-5 ${disabled ? "text-ink-subtle" : "text-ink"}`}>
        {title}
      </span>
      <Toggle checked={checked} onChange={onChange} label={title} disabled={disabled} />
    </div>
  );
}
