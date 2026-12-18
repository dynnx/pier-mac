import { X } from "lucide-react";
import { Tooltip } from "@/components/studio/tooltip";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";
import {
  closeAllTitleTabs,
  closeTitleTab,
  openTitleTab,
  prefersTitlePage,
  useTitleTabs,
  type TitleTab,
} from "@/views/detail/studio/title-panel-store";
import { RailTip, useRailOpen } from "./rail-open";

/**
 * The titles tucked away with the panel's minimize button, or open as a full page. They work like
 * browser tabs: click one to show it, and its X closes it for good. With nothing open this takes
 * no room at all.
 */
export function RailTitles() {
  const t = useT();
  const open = useRailOpen();
  const { tabs, activeId, minimized } = useTitleTabs();
  const { stackKinds, setNavStack } = useView();
  const onScreen = !minimized && stackKinds[stackKinds.length - 1] === "meta";
  // The floating panel has these same tabs along its top, so the pages keep their room.
  const panelShowsTabs =
    onScreen && !prefersTitlePage() && stackKinds.some((kind) => kind !== "meta");
  if (tabs.length === 0 || panelShowsTabs) return null;
  return (
    <div
      data-rail-titles
      role="group"
      aria-label={t("Open titles")}
      className={`flex w-full shrink-0 flex-col pt-1 ${open ? "px-3" : "items-center"}`}
    >
      {open ? (
        <div className="flex h-6 shrink-0 items-center border-t border-edge ps-[11px] pt-1 text-[11.5px] font-medium text-ink-subtle">
          <span className="min-w-0 flex-1 truncate">{t("Open titles")}</span>
          {tabs.length > 1 && (
            <Tooltip label={t("Close all titles")} side="top">
              <button
                type="button"
                aria-label={t("Close all titles")}
                onClick={() => closeAllTitleTabs(setNavStack)}
                className="grid h-6 w-6 place-items-center rounded-[6px] transition-colors hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
              >
                <X size={12} strokeWidth={2} aria-hidden />
              </button>
            </Tooltip>
          )}
        </div>
      ) : (
        <span aria-hidden data-rail-line className="mb-1 h-px w-6 shrink-0 rounded-full bg-edge" />
      )}
      <div
        className={`flex max-h-[132px] w-full min-h-0 flex-col gap-0.5 overflow-y-auto pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          open ? "" : "items-center"
        }`}
      >
        {tabs.map((tab) => (
          <TitleRow
            key={tab.id}
            tab={tab}
            active={onScreen && tab.id === activeId}
            onOpen={() => openTitleTab(tab.id, setNavStack)}
            onClose={() => closeTitleTab(tab.id, setNavStack)}
          />
        ))}
      </div>
    </div>
  );
}

function TitleRow({
  tab,
  active,
  onOpen,
  onClose,
}: {
  tab: TitleTab;
  active: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const open = useRailOpen();
  const name = tab.meta.name;
  const art = tab.meta.poster ? (
    <img
      src={tab.meta.poster}
      alt=""
      draggable={false}
      className={`shrink-0 rounded-[4px] object-cover ring-1 ring-edge-soft ${open ? "h-7 w-5" : "h-9 w-[26px]"}`}
    />
  ) : (
    <span
      className={`grid shrink-0 place-items-center rounded-[4px] bg-raised text-[11px] font-semibold text-ink ${open ? "h-7 w-5" : "h-9 w-[26px]"}`}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
  return (
    <RailTip label={name}>
      <div
        data-active={active ? "" : undefined}
        onAuxClick={(e) => {
          if (e.button !== 1) return;
          e.preventDefault();
          onClose();
        }}
        className={`studio-rail-title relative flex shrink-0 items-center rounded-[10px] text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink ${
          open ? "h-9 w-full min-w-0 pe-1" : "h-10 w-10"
        }`}
      >
        <button
          type="button"
          aria-label={name}
          aria-current={active ? "page" : undefined}
          onClick={onOpen}
          className={`flex h-full min-w-0 flex-1 items-center rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 ${
            open ? "gap-3 ps-[10px]" : "justify-center"
          }`}
        >
          {art}
          {open && (
            <span className="min-w-0 flex-1 truncate text-start text-[13px] font-medium">
              {name}
            </span>
          )}
        </button>
        <button
          type="button"
          aria-label={t("Close {title}", { title: name })}
          onClick={onClose}
          className={
            open
              ? "grid h-6 w-6 shrink-0 place-items-center rounded-[6px] text-ink-subtle transition-colors hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
              : "absolute end-0 top-0 grid h-4 w-4 place-items-center rounded-full bg-raised text-ink ring-2 ring-canvas transition-colors hover:bg-ink hover:text-canvas focus-visible:outline-none focus-visible:ring-ink/60"
          }
        >
          <X size={open ? 13 : 10} strokeWidth={2.2} aria-hidden />
        </button>
      </div>
    </RailTip>
  );
}
