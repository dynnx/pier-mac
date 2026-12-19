import type { RefObject } from "react";
import { LayoutDashboard, ListTree, Palette } from "lucide-react";
import { setNavEditMode, useNavEditMode } from "@/chrome/nav-edit-mode";
import { MenuItem, MenuLabel, MenuSeparator, Popover } from "@/components/studio/overlay";
import { useT } from "@/lib/i18n";
import { useParental } from "@/lib/parental";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { studioMenuStyle, useStudioTop } from "./rail-open";

/** What a person can take off the menu, besides Big Picture, which has its own setting. */
export type RailButtonId = "assistant" | "notices" | "together";

/**
 * Everything about how the menu and Home look: arranging the pages, the Home layout, the theme, and
 * which extras the menu shows. Opens over the profile picture, from the menu that sits there.
 */
export function RailCustomize({
  anchorRef,
  open,
  onClose,
  canOpen,
  hasAssistant,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  canOpen: boolean;
  hasAssistant: boolean;
}) {
  const t = useT();
  const editing = useNavEditMode();
  const { locked } = useParental();
  const { settings, update } = useSettings();
  const style = studioMenuStyle(settings.studioMenuStyle);
  const top = useStudioTop();
  const { openSettings } = useView();
  const leave = (then: () => void) => () => {
    onClose();
    then();
  };
  const hidden = settings.studioRailHidden;
  const button = (id: RailButtonId, label: string) => (
    <MenuItem
      label={label}
      checked={!hidden.includes(id)}
      onSelect={() =>
        update({
          studioRailHidden: hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id],
        })
      }
    />
  );
  return (
      <Popover anchorRef={anchorRef} open={open} onClose={onClose} width={264}>
        <MenuItem
          icon={<ListTree size={15} />}
          label={editing ? t("Done editing") : t("Move or hide pages")}
          onSelect={leave(() => setNavEditMode(!editing))}
        />
        {!locked && (
          <>
            <MenuItem
              icon={<LayoutDashboard size={15} />}
              label={t("Customize Home")}
              onSelect={leave(() => openSettings("library", "home", "Home layout"))}
            />
            <MenuItem
              icon={<Palette size={15} />}
              label={t("Theme and colors")}
              onSelect={leave(() => openSettings("theme"))}
            />
          </>
        )}
        <MenuSeparator />
        <MenuLabel>{t("Show in the menu")}</MenuLabel>
        {canOpen && (
          <MenuItem
            label={t("Collapse sidebar")}
            checked={settings.studioMenuHidden}
            onSelect={() => update({ studioMenuHidden: !settings.studioMenuHidden })}
          />
        )}
        {canOpen && (
          <MenuItem
            label={t("Classic menu")}
            checked={style === "classic"}
            onSelect={() =>
              update({ studioMenuStyle: style === "classic" ? "floating" : "classic" })
            }
          />
        )}
        {!top && (
          <MenuItem
            label={t("Recently watched titles")}
            checked={settings.studioRailRecents}
            onSelect={() => update({ studioRailRecents: !settings.studioRailRecents })}
          />
        )}
        {hasAssistant && button("assistant", t("Assistant"))}
        <MenuItem
          label={t("Big Picture")}
          checked={settings.bigPictureButton}
          onSelect={() => update({ bigPictureButton: !settings.bigPictureButton })}
        />
        {button("notices", t("Notices and tasks"))}
        {button("together", t("Watch Together"))}
      </Popover>
  );
}
