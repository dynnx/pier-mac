import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, CircleSlash, Loader2 } from "lucide-react";
import { useT } from "@/lib/i18n";
import {
  pluginKinds,
  usePluginKindsVersion,
  type KindAdapter,
  type PluginKind,
  type PluginView,
  type RepoView,
} from "@/lib/plugins";
import { harborServer } from "@/lib/server/info";
import { errorText } from "@/views/settings/plugins-panel/copy";

/** They need a way to reach other sites: the app's own, or Harbor Server's. */
export const canRunPlugins = () =>
  typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || harborServer() !== null);

export type PluginItem = { plugin: PluginView; adapter: KindAdapter };
export type RepoItem = { repo: RepoView; adapter: KindAdapter };

/** Everything installed and every repository, read again whenever a kind reports a change. */
export function usePluginData(): { plugins: PluginItem[]; repos: RepoItem[] } {
  usePluginKindsVersion();
  const kinds = canRunPlugins() ? pluginKinds() : [];
  return {
    plugins: kinds.flatMap((adapter) => adapter.plugins().map((plugin) => ({ plugin, adapter }))),
    repos: kinds.flatMap((adapter) => adapter.repos().map((repo) => ({ repo, adapter }))),
  };
}

/** One action at a time per surface, with the last failure kept to show beside it. */
export function useRunner() {
  const t = useT();
  const tRef = useRef(t);
  tRef.current = t;
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const run = useCallback(async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setErrors((cur) => {
      if (!(key in cur)) return cur;
      const next = { ...cur };
      delete next[key];
      return next;
    });
    try {
      await fn();
    } catch (e) {
      setErrors((cur) => ({ ...cur, [key]: errorText(tRef.current, e) }));
    } finally {
      setBusy(null);
    }
  }, []);
  return { busy, errors, run };
}

/** A two-step press: the first arms it for three seconds, the second does it. */
export function useArm() {
  const [armed, setArmed] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );
  const arm = useCallback(
    (key: string, action: () => void) => {
      if (timer.current) window.clearTimeout(timer.current);
      if (armed !== key) {
        setArmed(key);
        timer.current = window.setTimeout(() => setArmed(null), 3000);
        return;
      }
      setArmed(null);
      action();
    },
    [armed],
  );
  return { armed, arm };
}

export type Health = "ready" | "off" | "attention" | "update" | "locked";

/** Which of the four looks a plugin's state gets on a card or a row. */
export function healthOf(p: PluginView): Health {
  switch (p.state) {
    case "ok":
      return "ready";
    case "off":
      return "off";
    case "update":
      return "update";
    case "incompatible":
    case "repo-disabled":
    case "hidden-adult":
      return "locked";
    default:
      return "attention";
  }
}

/** "✓ Ready" in green, "Turned off" in grey, "Needs attention" in red. */
export function StatusLabel({ health, className = "" }: { health: Health; className?: string }) {
  const t = useT();
  if (health === "ready" || health === "update") {
    return (
      <span className={`inline-flex items-center gap-1.5 text-[12.5px] text-success ${className}`}>
        <CheckCircle2 size={14} strokeWidth={2.2} aria-hidden />
        {t("Ready")}
      </span>
    );
  }
  if (health === "attention") {
    return (
      <span className={`inline-flex items-center gap-1.5 text-[12.5px] text-danger ${className}`}>
        <AlertCircle size={14} strokeWidth={2.2} aria-hidden />
        {t("Needs attention")}
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12.5px] text-ink-subtle ${className}`}>
      <CircleSlash size={13} strokeWidth={2} aria-hidden />
      {health === "locked" ? t("Unavailable") : t("Turned off")}
    </span>
  );
}

export function Spinner({ size = 14 }: { size?: number }) {
  return <Loader2 size={size} className="animate-spin" aria-hidden />;
}

export const KIND_ORDER: PluginKind[] = ["stream", "manga", "ebook"];

/** A thin rounded panel, the surface every Studio plugin card and group sits on. */
export const PANEL = "rounded-[var(--studio-radius-lg)] bg-surface";
