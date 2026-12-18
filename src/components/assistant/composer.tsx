import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  ArrowUp,
  AtSign,
  ChevronDown,
  Clapperboard,
  Download,
  FolderHeart,
  Library,
  Plus,
  Settings2,
  Slash,
  SquarePen,
  Square,
} from "lucide-react";
import { AnchoredMenu } from "@/components/anchored-menu";
import {
  IconButton,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuSurface,
  Popover,
  Tooltip,
} from "@/components/studio";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { releaseText } from "@/lib/release-info";
import { searchCinemeta } from "@/lib/search";
import { setDraft, useAssistantUi } from "./ui-store";
import type { AssistantModel } from "./use-assistant-model";

type Command = {
  id: string;
  label: string;
  hint: string;
  icon: ReactNode;
  run: () => void;
};

type Suggest =
  | { kind: "command"; query: string }
  | { kind: "title"; query: string; start: number; end: number }
  | null;

function detectSuggest(text: string, caret: number): Suggest {
  if (text.startsWith("/") && !text.includes("\n") && caret <= text.length) {
    const q = text.slice(1);
    if (!/\s{2}/.test(q) && q.length <= 24)
      return { kind: "command", query: q.trim().toLowerCase() };
  }
  const before = text.slice(0, caret);
  const at = /(^|\s)@([^\s@][^@\n]{0,40})?$/.exec(before);
  if (at) {
    const start = before.length - (at[2]?.length ?? 0) - 1;
    return { kind: "title", query: (at[2] ?? "").trim(), start, end: caret };
  }
  return null;
}

function yearOf(m: Meta): string {
  return /\d{4}/.exec(releaseText(m.releaseInfo))?.[0] ?? "";
}

export function Composer({
  model,
  running,
  onSend,
  onStop,
  onNewChat,
  onOpenAiSettings,
  autoFocus,
}: {
  model: AssistantModel;
  running: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  onNewChat: () => void;
  onOpenAiSettings: () => void;
  autoFocus?: boolean;
}) {
  const t = useT();
  const { draft, focusTick } = useAssistantUi();
  const boxRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const plusRef = useRef<HTMLButtonElement>(null);
  const modelRef = useRef<HTMLButtonElement>(null);
  const [plusOpen, setPlusOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [caret, setCaret] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [titleHits, setTitleHits] = useState<Meta[]>([]);
  const [titleLoading, setTitleLoading] = useState(false);

  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [draft]);

  useEffect(() => {
    if (focusTick === 0 && !autoFocus) return;
    const el = areaRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, [focusTick, autoFocus]);

  const insertAtCaret = useCallback(
    (text: string) => {
      const el = areaRef.current;
      const pos = el?.selectionStart ?? draft.length;
      const needsSpace = pos > 0 && !/\s$/.test(draft.slice(0, pos));
      const next = `${draft.slice(0, pos)}${needsSpace ? " " : ""}${text}${draft.slice(pos)}`;
      setDraft(next);
      const at = pos + text.length + (needsSpace ? 1 : 0);
      requestAnimationFrame(() => {
        areaRef.current?.focus();
        areaRef.current?.setSelectionRange(at, at);
        setCaret(at);
      });
    },
    [draft],
  );

  const commands: Command[] = useMemo(
    () => [
      {
        id: "new",
        label: t("New chat"),
        hint: "/new",
        icon: <SquarePen size={15} strokeWidth={1.75} />,
        run: () => {
          setDraft("");
          onNewChat();
        },
      },
      {
        id: "downloads",
        label: t("Check my downloads"),
        hint: "/downloads",
        icon: <Download size={15} strokeWidth={1.75} />,
        run: () => onSend(t("Check my downloads")),
      },
      {
        id: "collections",
        label: t("Show my collections"),
        hint: "/collections",
        icon: <FolderHeart size={15} strokeWidth={1.75} />,
        run: () => onSend(t("Show my collections")),
      },
      {
        id: "library",
        label: t("What's in my library?"),
        hint: "/library",
        icon: <Library size={15} strokeWidth={1.75} />,
        run: () => onSend(t("What's in my library?")),
      },
      {
        id: "find",
        label: t("Find something new"),
        hint: "/find",
        icon: <Clapperboard size={15} strokeWidth={1.75} />,
        run: () => onSend(t("Find me something new to watch based on what I like.")),
      },
      {
        id: "settings",
        label: t("AI settings"),
        hint: "/settings",
        icon: <Settings2 size={15} strokeWidth={1.75} />,
        run: () => {
          setDraft("");
          onOpenAiSettings();
        },
      },
    ],
    [t, onNewChat, onSend, onOpenAiSettings],
  );

  const suggest = detectSuggest(draft, caret);
  const suggestKey = suggest ? `${suggest.kind}:${suggest.query}` : null;
  const showSuggest = suggest !== null && suggestKey !== dismissed;

  const filteredCommands =
    suggest?.kind === "command"
      ? commands.filter(
          (c) =>
            c.hint.slice(1).startsWith(suggest.query) ||
            c.label.toLowerCase().includes(suggest.query),
        )
      : [];

  const titleQuery = suggest?.kind === "title" ? suggest.query : "";
  useEffect(() => {
    if (titleQuery.length < 2) {
      setTitleHits([]);
      setTitleLoading(false);
      return;
    }
    const controller = new AbortController();
    setTitleLoading(true);
    const timer = window.setTimeout(() => {
      searchCinemeta(titleQuery, controller.signal)
        .then((res) => {
          if (controller.signal.aborted) return;
          setTitleHits([...res.movies, ...res.series].slice(0, 7));
        })
        .catch(() => {
          if (!controller.signal.aborted) setTitleHits([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setTitleLoading(false);
        });
    }, 220);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [titleQuery]);

  useEffect(() => setActive(0), [suggestKey]);

  const pickTitle = (m: Meta) => {
    if (suggest?.kind !== "title") return;
    const year = yearOf(m);
    const label = year ? `${m.name} (${year}) ` : `${m.name} `;
    const next = `${draft.slice(0, suggest.start)}${label}${draft.slice(suggest.end)}`;
    setDraft(next);
    const at = suggest.start + label.length;
    requestAnimationFrame(() => {
      areaRef.current?.focus();
      areaRef.current?.setSelectionRange(at, at);
      setCaret(at);
    });
  };

  const pickCommand = (c: Command) => {
    setDraft("");
    setCaret(0);
    c.run();
  };

  const optionCount =
    suggest?.kind === "command"
      ? filteredCommands.length
      : suggest?.kind === "title"
        ? titleHits.length
        : 0;

  const submit = () => {
    const text = draft.trim();
    if (!text || running || !model.ready) return;
    setDraft("");
    setCaret(0);
    onSend(text);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (showSuggest && optionCount > 0) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setActive((i) => (i + (e.key === "ArrowDown" ? 1 : optionCount - 1)) % optionCount);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        if (suggest?.kind === "command") {
          const c = filteredCommands[active];
          if (c) pickCommand(c);
        } else if (suggest?.kind === "title") {
          const m = titleHits[active];
          if (m) pickTitle(m);
        }
        return;
      }
    }
    if (showSuggest && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setDismissed(suggestKey);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const canSend = draft.trim().length > 0 && model.ready;

  return (
    <div
      ref={boxRef}
      className="rounded-[var(--studio-radius-xl)] border border-edge bg-surface shadow-[var(--studio-shadow-card)] transition-colors focus-within:border-[color-mix(in_srgb,var(--color-ink)_22%,transparent)]"
    >
      <textarea
        ref={areaRef}
        data-tv-text-field=""
        rows={1}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setCaret(e.target.selectionStart ?? e.target.value.length);
          setDismissed(null);
        }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
        onKeyDown={onKeyDown}
        placeholder={t("Ask anything, @ to add a title, / for commands")}
        aria-label={t("Message the assistant")}
        className="block max-h-[200px] min-h-[52px] w-full resize-none bg-transparent px-4 pb-1 pt-3.5 text-[14px] leading-[1.5] text-ink outline-none placeholder:text-ink-subtle"
      />
      <div className="flex items-center gap-1.5 px-2.5 pb-2.5 pt-1">
        <Tooltip label={t("Add")} side="top">
          <IconButton
            ref={plusRef}
            label={t("Add")}
            size="sm"
            icon={<Plus size={16} strokeWidth={1.75} />}
            aria-haspopup="menu"
            aria-expanded={plusOpen}
            onClick={() => setPlusOpen((v) => !v)}
          />
        </Tooltip>
        <Popover anchorRef={plusRef} open={plusOpen} onClose={() => setPlusOpen(false)} width={220}>
          <MenuItem
            icon={<AtSign size={15} strokeWidth={1.75} />}
            label={t("Add a title")}
            hint="@"
            onSelect={() => {
              setPlusOpen(false);
              insertAtCaret("@");
            }}
          />
          <MenuItem
            icon={<Slash size={15} strokeWidth={1.75} />}
            label={t("Commands")}
            hint="/"
            onSelect={() => {
              setPlusOpen(false);
              setDraft("/");
              requestAnimationFrame(() => {
                areaRef.current?.focus();
                areaRef.current?.setSelectionRange(1, 1);
                setCaret(1);
              });
            }}
          />
          <MenuSeparator />
          <MenuItem
            icon={<SquarePen size={15} strokeWidth={1.75} />}
            label={t("New chat")}
            onSelect={() => {
              setPlusOpen(false);
              onNewChat();
            }}
          />
        </Popover>
        <button
          ref={modelRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={modelOpen}
          onClick={() => setModelOpen((v) => !v)}
          className="inline-flex h-8 min-w-0 max-w-[60%] items-center gap-1 rounded-full px-2.5 text-[12.5px] text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
        >
          <span className="truncate">{model.modelLabel}</span>
          <ChevronDown size={13} strokeWidth={2} className="shrink-0" />
        </button>
        <Popover
          anchorRef={modelRef}
          open={modelOpen}
          onClose={() => setModelOpen(false)}
          width={280}
          className="max-h-[360px]"
        >
          <MenuLabel>{model.serviceName}</MenuLabel>
          {model.models.map((m) => (
            <MenuItem
              key={m.id}
              label={m.label}
              hint={m.free ? t("Free") : undefined}
              checked={m.id === model.model}
              onSelect={() => {
                model.setModel(m.id);
                setModelOpen(false);
              }}
            />
          ))}
          <MenuSeparator />
          <MenuItem
            icon={<Settings2 size={15} strokeWidth={1.75} />}
            label={t("AI settings")}
            onSelect={() => {
              setModelOpen(false);
              onOpenAiSettings();
            }}
          />
        </Popover>
        <div className="ms-auto">
          {running ? (
            <Tooltip label={t("Stop")} side="top">
              <button
                type="button"
                aria-label={t("Stop")}
                onClick={onStop}
                className="grid h-8 w-8 place-items-center rounded-full bg-[var(--studio-primary-bg)] text-[var(--studio-primary-ink)] transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-95 motion-reduce:active:scale-100"
              >
                <Square size={11} strokeWidth={0} fill="currentColor" />
              </button>
            </Tooltip>
          ) : (
            <Tooltip label={t("Send")} side="top" disabled={!canSend}>
              <button
                type="button"
                aria-label={t("Send")}
                disabled={!canSend}
                onClick={submit}
                className="grid h-8 w-8 place-items-center rounded-full bg-[var(--studio-primary-bg)] text-[var(--studio-primary-ink)] transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-95 disabled:bg-raised disabled:text-ink-subtle motion-reduce:active:scale-100"
              >
                <ArrowUp size={16} strokeWidth={2.25} />
              </button>
            </Tooltip>
          )}
        </div>
      </div>
      <AnchoredMenu
        anchorRef={boxRef}
        open={showSuggest && (suggest?.kind === "command" ? filteredCommands.length > 0 : true)}
        onClose={() => setDismissed(suggestKey)}
        backdrop={false}
      >
        <MenuSurface
          label={suggest?.kind === "command" ? t("Commands") : t("Add a title")}
          className="max-h-[320px]"
        >
          {suggest?.kind === "command" &&
            filteredCommands.map((c, i) => (
              <div
                key={c.id}
                className={
                  i === active ? "rounded-[var(--studio-radius-sm)] bg-[var(--studio-hover)]" : ""
                }
              >
                <MenuItem
                  icon={c.icon}
                  label={c.label}
                  hint={c.hint}
                  onSelect={() => pickCommand(c)}
                />
              </div>
            ))}
          {suggest?.kind === "title" && (
            <>
              <MenuLabel>{t("Add a title")}</MenuLabel>
              {titleQuery.length < 2 ? (
                <div className="px-3 py-2 text-[12.5px] text-ink-subtle">
                  {t("Type a title name")}
                </div>
              ) : titleHits.length === 0 ? (
                <div className="px-3 py-2 text-[12.5px] text-ink-subtle">
                  {titleLoading ? t("Searching…") : t("No titles found")}
                </div>
              ) : (
                titleHits.map((m, i) => (
                  <div
                    key={m.id}
                    className={
                      i === active
                        ? "rounded-[var(--studio-radius-sm)] bg-[var(--studio-hover)]"
                        : ""
                    }
                  >
                    <MenuItem
                      icon={
                        m.poster ? (
                          <img
                            src={m.poster}
                            alt=""
                            className="h-6 w-4 rounded-[2px] object-cover"
                          />
                        ) : (
                          <Clapperboard size={15} strokeWidth={1.75} />
                        )
                      }
                      label={m.name}
                      hint={[yearOf(m), m.type === "series" ? t("Series") : t("Movie")]
                        .filter(Boolean)
                        .join(", ")}
                      onSelect={() => pickTitle(m)}
                    />
                  </div>
                ))
              )}
            </>
          )}
        </MenuSurface>
      </AnchoredMenu>
    </div>
  );
}
