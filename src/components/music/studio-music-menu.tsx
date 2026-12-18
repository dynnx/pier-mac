import { useRef, useState, type ReactNode } from "react";
import { HoverTooltip } from "@/components/hover-tooltip";
import { MoreHorizontal } from "@/components/icons/music-icons";
import { MenuItem, MenuSeparator, Popover } from "@/components/studio";
import { useT } from "@/lib/i18n";

export type StudioMusicMenuEntry =
  | {
      id: string;
      label: string;
      hint?: string;
      checked?: boolean;
      disabled?: boolean;
      onSelect: () => void;
    }
  | { id: string; separator: true };

/** One quiet button that holds a page's less used actions as words. */
export function StudioMusicMenu({
  entries,
  label,
  trigger,
  width = 232,
}: {
  entries: StudioMusicMenuEntry[];
  /** The button's name, also shown on hover. */
  label?: string;
  /** Text for the button; three dots when left out. */
  trigger?: ReactNode;
  width?: number;
}) {
  const t = useT();
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const name = label ?? t("common.more");
  const close = () => {
    setOpen(false);
    anchor.current?.focus({ preventScroll: true });
  };
  const button = (
    <button
      ref={anchor}
      type="button"
      className={trigger ? "studio-music-picker" : "studio-music-icon"}
      aria-label={name}
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={() => setOpen((value) => !value)}
    >
      {trigger ?? <MoreHorizontal size={20} aria-hidden="true" />}
    </button>
  );
  return (
    <>
      {trigger ? (
        button
      ) : (
        <HoverTooltip label={name} align="end" disabled={open}>
          {button}
        </HoverTooltip>
      )}
      <Popover anchorRef={anchor} open={open} onClose={close} width={width}>
        {entries.map((entry) =>
          "separator" in entry ? (
            <MenuSeparator key={entry.id} />
          ) : (
            <MenuItem
              key={entry.id}
              label={entry.label}
              hint={entry.hint}
              checked={entry.checked}
              disabled={entry.disabled}
              onSelect={() => {
                close();
                entry.onSelect();
              }}
            />
          ),
        )}
      </Popover>
    </>
  );
}
