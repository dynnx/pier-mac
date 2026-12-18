import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  CalendarClock,
  Copy,
  Download,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Server,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  IconButton,
  MenuItem,
  MenuSeparator,
  Popover,
  Toggle,
  staggerStyle,
} from "@/components/studio";
import { confirmDialog } from "@/lib/dialog";
import { useT } from "@/lib/i18n";
import { playlistFormFrom, type PlaylistFormValue } from "@/lib/iptv/playlist-entry";
import type { IptvPlaylistSource } from "@/lib/iptv/types";
import { LiveSuggestions } from "../live-suggestions";
import { EMPTY_FORM, PlaylistForm } from "../source-picker/playlist-form";

type T = (key: string, vars?: Record<string, string | number>) => string;

function formatAgo(ms: number, t: T): string {
  const s = Math.floor(ms / 1000);
  if (s < 60) return t("just now");
  const m = Math.floor(s / 60);
  if (m < 60) return t("{m}m ago", { m });
  const h = Math.floor(m / 60);
  if (h < 24) return t("{h}h ago", { h });
  return t("{d}d ago", { d: Math.floor(h / 24) });
}

/** A source with channels but no guide of its own. Xtream lists carry their own guide. */
export function sourceLacksGuide(s: IptvPlaylistSource): boolean {
  return s.kind !== "epg" && s.kind !== "xtream" && !s.epgUrl?.trim();
}

/**
 * Every playlist and guide on one page: pick the one Live TV shows, switch lists on or off,
 * reorder, edit, copy, export, refresh and remove them, and add new or free ones.
 */
export function StudioSourcesTab({
  sources,
  activeId,
  channelCount,
  fetchedAt,
  loading,
  hiddenCount,
  onSelect,
  onAdd,
  onEdit,
  onRemove,
  onToggle,
  onMove,
  onMoveTop,
  onRefresh,
  onExport,
  onClearHidden,
}: {
  sources: IptvPlaylistSource[];
  activeId: string | null;
  channelCount: number | null;
  fetchedAt: number | null;
  loading: boolean;
  hiddenCount: number;
  onSelect: (id: string) => void;
  onAdd: (entry: PlaylistFormValue) => void;
  onEdit: (id: string, entry: PlaylistFormValue) => void;
  onRemove: (id: string) => void;
  onToggle: (id: string, on: boolean) => void;
  onMove: (id: string, delta: number) => void;
  onMoveTop: (id: string) => void;
  onRefresh: () => void;
  onExport: (id: string) => void;
  onClearHidden: () => void;
}) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<IptvPlaylistSource | null>(null);
  const hasGuideList = sources.some((s) => s.kind === "epg" && s.enabled !== false);

  return (
    <div className="flex flex-col gap-10 pb-16">
      <section>
        <div className="mb-4 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-[length:var(--studio-text-section)] font-semibold text-ink">
              {t("Your sources")}
            </h2>
            <p className="text-[12.5px] text-ink-muted">
              {t("Playlists and guides Live TV reads from. Only one playlist shows at a time.")}
            </p>
          </div>
          <Button variant="primary" icon={<Plus size={15} />} onClick={() => setAdding(true)}>
            {t("Add source")}
          </Button>
        </div>
        <ul className="studio-stagger flex flex-col gap-2">
          {sources.map((s, i) => (
            <SourceRow
              key={s.id}
              index={i}
              source={s}
              count={sources.length}
              active={s.id === activeId}
              noGuide={sourceLacksGuide(s) && !hasGuideList}
              channelCount={s.id === activeId ? channelCount : null}
              fetchedAt={s.id === activeId ? fetchedAt : null}
              loading={s.id === activeId && loading}
              onSelect={() => onSelect(s.id)}
              onEdit={() => setEditing(s)}
              onRemove={async () => {
                if (await confirmDialog(t('Remove playlist "{name}"?', { name: s.name })))
                  onRemove(s.id);
              }}
              onToggle={(on) => onToggle(s.id, on)}
              onMove={(d) => onMove(s.id, d)}
              onMoveTop={() => onMoveTop(s.id)}
              onRefresh={onRefresh}
              onExport={() => onExport(s.id)}
            />
          ))}
        </ul>
      </section>

      {hiddenCount > 0 && (
        <section className="flex items-center gap-3 rounded-[var(--studio-radius-lg)] bg-surface px-4 py-3">
          <p className="min-w-0 flex-1 text-[13px] text-ink-muted">
            {t("Hidden channels: {n}", { n: hiddenCount })}
          </p>
          <Button size="sm" variant="secondary" onClick={onClearHidden}>
            {t("Show all")}
          </Button>
        </section>
      )}

      <section>
        <h2 className="mb-1 text-[length:var(--studio-text-section)] font-semibold text-ink">
          {t("Free channels")}
        </h2>
        <p className="mb-4 text-[12.5px] text-ink-muted">
          {t("Add a free channel list in one click. You can switch it off later.")}
        </p>
        <LiveSuggestions onAdd={onAdd} />
      </section>

      {adding && (
        <Dialog onClose={() => setAdding(false)} title={t("Add source")} width={560}>
          <div className="px-5 pb-5">
            <PlaylistForm
              initial={EMPTY_FORM}
              submitLabel={t("Add")}
              onCancel={() => setAdding(false)}
              onSubmit={(v) => {
                onAdd(v);
                setAdding(false);
              }}
            />
          </div>
        </Dialog>
      )}
      {editing && (
        <Dialog onClose={() => setEditing(null)} title={t("Edit source")} width={560}>
          <div className="px-5 pb-5">
            <PlaylistForm
              initial={playlistFormFrom(editing)}
              submitLabel={t("Save")}
              onCancel={() => setEditing(null)}
              onSubmit={(v) => {
                onEdit(editing.id, v);
                setEditing(null);
              }}
            />
          </div>
        </Dialog>
      )}
    </div>
  );
}

function SourceRow({
  index,
  source,
  count,
  active,
  noGuide,
  channelCount,
  fetchedAt,
  loading,
  onSelect,
  onEdit,
  onRemove,
  onToggle,
  onMove,
  onMoveTop,
  onRefresh,
  onExport,
}: {
  index: number;
  source: IptvPlaylistSource;
  count: number;
  active: boolean;
  noGuide: boolean;
  channelCount: number | null;
  fetchedAt: number | null;
  loading: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onToggle: (on: boolean) => void;
  onMove: (delta: number) => void;
  onMoveTop: () => void;
  onRefresh: () => void;
  onExport: () => void;
}) {
  const t = useT();
  const moreRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const on = source.enabled !== false;
  const guideOnly = source.kind === "epg";
  const Icon = guideOnly ? CalendarClock : source.kind === "xtream" ? Server : List;
  const kind = guideOnly ? t("Guide") : source.kind === "xtream" ? "Xtream" : "M3U";
  const meta = [
    kind,
    channelCount != null ? t("{n} channels", { n: channelCount.toLocaleString() }) : null,
    fetchedAt ? t("Last updated {ago}", { ago: formatAgo(Date.now() - fetchedAt, t) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const close = () => setOpen(false);

  return (
    <li
      style={staggerStyle(index)}
      className={`flex items-center gap-3 rounded-[var(--studio-radius-lg)] bg-surface px-4 py-3 transition-opacity ${
        on ? "" : "opacity-60"
      }`}
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--studio-radius-md)] bg-raised text-ink-muted">
        <Icon size={17} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span dir="auto" className="truncate text-[14px] font-medium text-ink">
            {source.name}
          </span>
          {active && <Badge tone="solid">{t("Showing")}</Badge>}
          {noGuide && on && <Badge tone="outline">{t("No guide")}</Badge>}
          {!on && <Badge tone="outline">{t("Off")}</Badge>}
        </span>
        <span className="block truncate text-[12px] text-ink-subtle">{meta}</span>
      </span>
      {!active && on && !guideOnly && (
        <Button size="sm" variant="secondary" onClick={onSelect}>
          {t("Show")}
        </Button>
      )}
      {active && (
        <IconButton
          label={t("Refresh playlist")}
          size="sm"
          icon={
            <RefreshCw
              size={14}
              className={loading ? "animate-spin motion-reduce:animate-none" : ""}
            />
          }
          onClick={onRefresh}
        />
      )}
      <Toggle
        checked={on}
        onChange={onToggle}
        label={
          on
            ? t("Switch off {name}", { name: source.name })
            : t("Switch on {name}", { name: source.name })
        }
      />
      <IconButton
        ref={moreRef}
        label={t("More options")}
        size="sm"
        icon={<MoreHorizontal size={16} />}
        onClick={() => setOpen((v) => !v)}
      />
      <Popover anchorRef={moreRef} open={open} onClose={close} width={230}>
        <MenuItem
          icon={<Pencil size={14} />}
          label={t("Edit")}
          onSelect={() => {
            close();
            onEdit();
          }}
        />
        <MenuItem
          icon={<ArrowUpToLine size={14} />}
          label={t("Move to top")}
          disabled={index === 0}
          onSelect={() => {
            close();
            onMoveTop();
          }}
        />
        <MenuItem
          icon={<ArrowUp size={14} />}
          label={t("Move up")}
          disabled={index === 0}
          onSelect={() => onMove(-1)}
        />
        <MenuItem
          icon={<ArrowDown size={14} />}
          label={t("Move down")}
          disabled={index === count - 1}
          onSelect={() => onMove(1)}
        />
        <MenuSeparator />
        <MenuItem
          icon={<Copy size={14} />}
          label={copied ? t("Copied to clipboard") : t("Copy URL")}
          onSelect={async () => {
            try {
              await navigator.clipboard.writeText(source.url);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1200);
            } catch {}
          }}
        />
        {active && !!channelCount && (
          <MenuItem
            icon={<Download size={14} />}
            label={t("Export .m3u")}
            onSelect={() => {
              close();
              onExport();
            }}
          />
        )}
        <MenuSeparator />
        <MenuItem
          icon={<Trash2 size={14} />}
          label={t("Remove")}
          danger
          onSelect={() => {
            close();
            onRemove();
          }}
        />
      </Popover>
    </li>
  );
}
