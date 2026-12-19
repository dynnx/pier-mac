import { useEffect, useRef, useState, type RefObject } from "react";
import { Lock } from "lucide-react";
import { AccountMenu } from "@/chrome/account-menu/account-menu";
import { TogetherButton } from "@/chrome/topbar";
import { NotificationCenter } from "@/components/notification-center/notification-center";
import { enterBigPicture } from "@/lib/big-picture";
import { useT } from "@/lib/i18n";
import { useActiveKid, useProfiles } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { SFX } from "@/lib/sfx";
import { useTogether } from "@/lib/together/provider";
import type { View } from "@/lib/view";
import { shouldOfferBigPicture } from "@/views/big-picture/bp-logic";
import { RailCustomize, type RailButtonId } from "./rail-customize";
import { FlyoutRow, RailFlyout } from "./rail-flyout";
import type { RailGroupId } from "./rail-groups";
import { RailLabel, RailTip, railItemClass, useRailOpen } from "./rail-open";

/** The list that is open beside the rail, the button it belongs to, and how it was opened. */
export type OpenFlyout = { id: RailGroupId | "account"; anchor: HTMLElement; keyboard: boolean };

/**
 * The bell, and under it the profile picture with the menu for everything that is not a page. A
 * Watch Together room shows its own button above them for as long as it lasts.
 */
export function RailFoot({
  canOpen,
  hasAssistant,
  locked,
  live,
  settingsEntry,
  flyout,
  onToggle,
  onClose,
  go,
}: {
  canOpen: boolean;
  hasAssistant: boolean;
  locked: boolean;
  live: boolean;
  settingsEntry?: { item: { view: View; label: string }; gated: boolean };
  flyout: OpenFlyout | null;
  onToggle: (e: React.MouseEvent<HTMLElement>) => void;
  onClose: () => void;
  go: (view: View, gated?: boolean) => void;
}) {
  const t = useT();
  const open = useRailOpen();
  const { settings } = useSettings();
  const shown = (id: RailButtonId) => !settings.studioRailHidden.includes(id);
  const { together, inRoom } = useRoomButton(live);

  const profile = useRef<HTMLDivElement>(null);
  const openAccount = useRef<() => void>(() => {});
  const [customizing, setCustomizing] = useState(false);
  const profileClass = `studio-rail-item flex shrink-0 items-center rounded-full aria-expanded:bg-[var(--studio-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 ${
    open ? "h-[46px] w-full gap-2.5 px-1.5 hover:bg-[var(--studio-hover)]" : "h-11 w-11 justify-center"
  }`;

  return (
    <div
      data-rail-foot
      className={`flex shrink-0 flex-col pt-2 ${open ? "items-stretch gap-0.5 px-2.5" : "items-center gap-2.5"}`}
    >
      {together && (
        <RailTip label={t("Watch Together")}>
          {open ? (
            <TogetherButton
              variant="ghost"
              popoverPlacement="above-left"
              rowLabel={inRoom ? undefined : t("Watch Together")}
            />
          ) : (
            <TogetherButton
              variant="ghost"
              popoverPlacement="above-left"
              iconClassName={railItemClass(false)}
            />
          )}
        </RailTip>
      )}
      {/* The bell draws its own tooltip, with the unread and running counts. */}
      <NotificationCenter trigger={shown("notices")} besideRail />
      <div ref={profile} className={open ? "w-full" : undefined}>
        {locked ? (
          <RailTip label={t("chrome.locked")} disabled={!!flyout}>
            <button
              type="button"
              aria-label={t("chrome.locked")}
              aria-haspopup="menu"
              aria-expanded={!!flyout}
              onClick={onToggle}
              className={profileClass}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-edge-soft bg-elevated text-ink-subtle">
                <Lock size={15} aria-hidden />
              </span>
              <RailLabel>{t("chrome.locked")}</RailLabel>
            </button>
          </RailTip>
        ) : (
          <AccountMenu
            trigger="avatar"
            placement="up"
            align="start"
            triggerClassName={profileClass}
            showName={open}
            menuBefore={{ expanded: !!flyout, onToggle, openRef: openAccount }}
          />
        )}
      </div>
      {flyout && (
        <AccountList
          flyout={flyout}
          locked={locked}
          live={live}
          settingsEntry={settingsEntry}
          openAccount={openAccount}
          onCustomize={() => setCustomizing(true)}
          onClose={onClose}
          go={go}
        />
      )}
      <RailCustomize
        anchorRef={profile}
        open={customizing}
        onClose={() => setCustomizing(false)}
        canOpen={canOpen}
        hasAssistant={hasAssistant}
      />
    </div>
  );
}

/**
 * The button of a Watch Together room. It owns the room's panel, so it stays on screen for as long
 * as that is open.
 */
export function useRoomButton(live: boolean): { together: boolean; inRoom: boolean } {
  const { snapshot, modalOwner } = useTogether();
  const inRoom = snapshot.state === "joined";
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (modalOwner === "auto") setAsked(true);
    else if (modalOwner === null) setAsked(false);
  }, [modalOwner]);
  return { together: !live && (inRoom || asked || modalOwner === "auto"), inRoom };
}

/** The list under the profile picture: everything that is not a page. */
export function AccountList({
  flyout,
  locked,
  live,
  settingsEntry,
  openAccount,
  onCustomize,
  onClose,
  go,
  below,
}: {
  flyout: Pick<OpenFlyout, "anchor" | "keyboard">;
  locked: boolean;
  live: boolean;
  settingsEntry?: { item: { view: View; label: string }; gated: boolean };
  openAccount: RefObject<() => void>;
  onCustomize: () => void;
  onClose: () => void;
  go: (view: View, gated?: boolean) => void;
  below?: boolean;
}) {
  const t = useT();
  const { settings } = useSettings();
  const shown = (id: RailButtonId) => !settings.studioRailHidden.includes(id);
  const kid = useActiveKid();
  const { openPicker } = useProfiles();
  const { openModal } = useTogether();
  const bigPicture = shouldOfferBigPicture({
    kidProfileActive: kid !== null,
    buttonEnabled: settings.bigPictureButton,
    suppressedByChrome: false,
  });
  const then = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <RailFlyout
      anchor={flyout.anchor}
      focusFirst={flyout.keyboard}
      label={t("Account")}
      onClose={onClose}
      below={below}
    >
      {settingsEntry && (
        <FlyoutRow
          label={t(settingsEntry.item.label)}
          hint={settingsEntry.gated && <Lock size={12} aria-hidden />}
          onSelect={() => go(settingsEntry.item.view, settingsEntry.gated)}
        />
      )}
      {!locked && (
        <FlyoutRow
          label={t("profile.switch")}
          // A kid profile asks for the parent's PIN, which its own list takes care of.
          onSelect={then(() => (kid ? openAccount.current() : openPicker({ kind: "list" })))}
        />
      )}
      {!locked && !kid && (
        <FlyoutRow label={t("Account")} onSelect={then(() => openAccount.current())} />
      )}
      {!live && shown("together") && (
        <FlyoutRow
          label={t("Watch Together")}
          // "auto" is taken over by the room's button, which shows up with it.
          onSelect={then(() => openModal("auto"))}
        />
      )}
      {bigPicture && (
        <FlyoutRow
          label={t("Big Picture")}
          onSelect={then(() => {
            SFX.open();
            enterBigPicture();
          })}
        />
      )}
      <FlyoutRow label={t("Customize menu")} onSelect={then(onCustomize)} />
    </RailFlyout>
  );
}
