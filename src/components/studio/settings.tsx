import { Children, Fragment, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Dropdown, type DropdownOption } from "@/components/dropdown";

/** A titled block of settings: 17px title, grey line, then a grouped card of rows. */
export function SettingsSection({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`mb-8 ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex items-end gap-3">
          <div className="min-w-0 flex-1">
            {title && <h3 className="text-[17px] font-semibold leading-6 text-ink">{title}</h3>}
            {description && (
              <p className="mt-0.5 text-[12.5px] leading-5 text-ink-muted">{description}</p>
            )}
          </div>
          {action}
        </div>
      )}
      <SettingsGroup>{children}</SettingsGroup>
    </section>
  );
}

/** The rounded card that holds rows, with hairlines between them. */
export function SettingsGroup({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <div
      className={`overflow-hidden rounded-[var(--studio-radius-lg)] border border-edge-soft bg-surface ${className}`}
    >
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 && <div aria-hidden className="mx-4 h-px bg-edge-soft" />}
          {row}
        </Fragment>
      ))}
    </div>
  );
}

/**
 * One setting: title and grey description on the left, its control on the right. With
 * `onClick` and no control the whole row is a button with a chevron.
 */
export function SettingsRow({
  title,
  description,
  icon,
  control,
  onClick,
  disabled = false,
  className = "",
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  control?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const body = (
    <>
      {icon && (
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[var(--studio-radius-md)] bg-raised text-ink-muted">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium leading-5 text-ink">{title}</span>
        {description && (
          <span className="mt-0.5 block text-[12.5px] leading-[18px] text-ink-muted">
            {description}
          </span>
        )}
      </span>
    </>
  );
  const rowClass = `flex min-h-[60px] w-full items-center gap-4 px-4 py-3 text-start ${
    disabled ? "pointer-events-none opacity-50" : ""
  } ${className}`;
  if (onClick && !control) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`${rowClass} transition-colors hover:bg-[var(--studio-hover)]`}
      >
        {body}
        <ChevronRight size={16} className="dir-icon shrink-0 text-ink-subtle" aria-hidden />
      </button>
    );
  }
  return (
    <div className={rowClass}>
      {body}
      {control && <div className="flex shrink-0 items-center gap-2">{control}</div>}
    </div>
  );
}

/** Studio's switch: a white knob that slides over a dark track; the track lightens when on. */
export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 disabled:opacity-45 ${
        checked ? "bg-ink/80" : "bg-raised"
      }`}
    >
      <span
        aria-hidden
        className={`absolute top-[3px] h-4 w-4 rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition-[inset-inline-start,background-color] duration-200 ease-[var(--studio-ease)] motion-reduce:transition-none ${
          checked ? "start-[19px] bg-canvas" : "start-[3px] bg-ink"
        }`}
      />
    </button>
  );
}

/** Harbor's dropdown with Studio's dark pill trigger. */
export function Select({
  value,
  options,
  onChange,
  label,
  placeholder,
  width = 240,
  disabled = false,
}: {
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  width?: number;
  disabled?: boolean;
}) {
  return (
    <div style={{ width }} className="max-w-full">
      <Dropdown
        value={value}
        options={options}
        onChange={onChange}
        ariaLabel={label}
        placeholder={placeholder}
        size="sm"
        disabled={disabled}
        className="[&>button]:rounded-full [&>button]:bg-raised [&>button:hover]:bg-[color-mix(in_srgb,var(--color-raised)_85%,var(--color-ink))]"
      />
    </div>
  );
}
