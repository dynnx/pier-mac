import { forwardRef, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useT } from "@/lib/i18n";
import { Popover } from "./overlay";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANT: Record<ButtonVariant, string> = {
  // White pill, dark text: the one main action on a screen.
  primary: "bg-[var(--studio-primary-bg)] text-[var(--studio-primary-ink)] hover:opacity-90",
  // Dark grey pill: every other action.
  secondary:
    "bg-raised text-ink hover:bg-[color-mix(in_srgb,var(--color-raised)_80%,var(--color-ink))]",
  ghost: "bg-transparent text-ink-muted hover:bg-[var(--studio-hover)] hover:text-ink",
  outline: "border border-edge bg-transparent text-ink hover:bg-[var(--studio-hover)]",
  danger: "bg-danger text-white hover:opacity-90",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3 text-[12.5px]",
  md: "h-9 gap-2 px-4 text-[13.5px]",
  lg: "h-11 gap-2 px-5 text-[14.5px]",
};

const ICON_SIZE: Record<ButtonSize, string> = {
  sm: "h-8 w-8",
  md: "h-9 w-9",
  lg: "h-11 w-11",
};

export const buttonBase =
  "inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-full font-medium transition-[background-color,opacity,color,transform] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas motion-reduce:active:scale-100";

/** Classes for something that should look like a Studio button but is not a <button>. */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md"): string {
  return `${buttonBase} ${VARIANT[variant]} ${SIZE[size]}`;
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  iconEnd?: ReactNode;
  loading?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "secondary",
    size = "md",
    icon,
    iconEnd,
    loading = false,
    className = "",
    children,
    type = "button",
    disabled,
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${buttonClass(variant, size)} ${className}`}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
        />
      ) : (
        icon
      )}
      {children}
      {iconEnd}
    </button>
  );
});

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  /** Read by screen readers. Also used as the native title unless `title` is given. */
  label: string;
  icon: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** A square with soft corners instead of a circle. */
  square?: boolean;
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    label,
    icon,
    variant = "ghost",
    size = "md",
    square = false,
    className = "",
    type = "button",
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      className={`${buttonBase} ${VARIANT[variant]} ${ICON_SIZE[size]} ${
        square ? "rounded-[10px]" : ""
      } ${className}`}
      {...rest}
    >
      {icon}
    </button>
  );
});

/**
 * Main action with a chevron for related choices, as in "▶ Resume | ▾". The chevron opens
 * `menu` (usually <MenuItem>s) in a popover under the button.
 */
export function SplitButton({
  label,
  icon,
  onClick,
  menu,
  menuLabel,
  variant = "primary",
  size = "lg",
  disabled = false,
  menuWidth = 240,
  className = "",
}: {
  label: ReactNode;
  icon?: ReactNode;
  onClick: () => void;
  /** Rendered in the popover. Receives a function that closes it. */
  menu: (close: () => void) => ReactNode;
  /** Accessible name of the chevron. Defaults to "More options". */
  menuLabel?: string;
  variant?: Extract<ButtonVariant, "primary" | "secondary">;
  size?: ButtonSize;
  disabled?: boolean;
  menuWidth?: number;
  className?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const divider =
    variant === "primary"
      ? "border-[color-mix(in_srgb,var(--studio-primary-ink)_18%,transparent)]"
      : "border-edge";
  return (
    <div ref={wrap} className={`inline-flex items-stretch ${className}`}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`${buttonClass(variant, size)} rounded-e-none pe-4`}
      >
        {icon}
        {label}
      </button>
      <button
        type="button"
        aria-label={menuLabel ?? t("More options")}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={`${buttonBase} ${VARIANT[variant]} ${
          size === "lg" ? "h-11 w-10" : size === "md" ? "h-9 w-9" : "h-8 w-8"
        } rounded-s-none border-s ${divider}`}
      >
        <ChevronDown
          size={16}
          strokeWidth={2}
          aria-hidden
          className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      <Popover anchorRef={wrap} open={open} onClose={() => setOpen(false)} width={menuWidth}>
        {menu(() => setOpen(false))}
      </Popover>
    </div>
  );
}
