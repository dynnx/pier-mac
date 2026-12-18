import { useEffect, useRef, useState } from "react";
import { Button, Dialog, SegmentedPills } from "@/components/studio";
import { useT } from "@/lib/i18n";
import { addRepoAnyKind, type RepoView } from "@/lib/plugins";
import { addressesToTrust, confirmStranger } from "@/lib/plugins/trust";
import { harborServer } from "@/lib/server/info";
import { splitRepoLinks } from "@/lib/streams/plugins";
import { errorText, skippedText } from "@/views/settings/plugins-panel/copy";
import { Spinner } from "./shared";

export type AddMode = "repository" | "addon";

/**
 * "Add plugin": a repository link, read the way Settings reads it (with the same trust prompt for
 * a host the user has not used before), or a Stremio add-on link, handed to the add-on installer.
 */
export function AddDialog({
  open,
  initialMode,
  onClose,
  onAdded,
  onAddonLink,
}: {
  open: boolean;
  initialMode: AddMode;
  onClose: () => void;
  onAdded: (message: string) => void;
  onAddonLink: (url: string) => void;
}) {
  const t = useT();
  const [mode, setMode] = useState<AddMode>(initialMode);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setLink("");
    setError(null);
    const id = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(id);
  }, [open, initialMode]);

  const addRepos = async () => {
    const links = splitRepoLinks(link);
    if (!links.length || busy) return;
    if (!(await confirmStranger(t, addressesToTrust(links)))) return;
    setBusy(true);
    setError(null);
    let last: RepoView | null = null;
    let lastError: string | null = null;
    for (const l of links) {
      try {
        last = await addRepoAnyKind(l);
      } catch (e) {
        lastError = errorText(t, e);
      }
    }
    setBusy(false);
    if (lastError) setError(lastError);
    if (last) {
      onAdded(
        [
          last.entries.length === 1
            ? t("Added {repo} with {count} provider.", { repo: last.name, count: 1 })
            : t("Added {repo} with {count} providers.", {
                repo: last.name,
                count: last.entries.length,
              }),
          last.skipped ? skippedText(t, last.skipped) : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
      if (!lastError) onClose();
    }
  };

  const submit = () => {
    if (!link.trim()) return;
    if (mode === "addon") {
      onAddonLink(link.trim());
      onClose();
      return;
    }
    void addRepos();
  };

  const hint =
    mode === "repository"
      ? `${t(
          harborServer()
            ? "Paste the manifest link of a repository you trust. Harbor reads its own plugin repositories and provider-script repositories as they are, and installs nothing until you choose to."
            : "Paste the manifest link of a repository you trust. Harbor reads its own plugin repositories, provider-script repositories and Android extension repositories as they are, and installs nothing until you choose to.",
        )} ${t("Lists made for LNReader (books) and Aidoku (manga) work too.")}`
      : t("Paste a Stremio add-on link. You can review it before it is installed.");

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("Add plugin")}
      width={520}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={busy || !link.trim()}
            icon={busy ? <Spinner /> : undefined}
            onClick={submit}
          >
            {busy ? t("Checking…") : mode === "addon" ? t("Continue") : t("Add")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <SegmentedPills<AddMode>
          label={t("Add plugin")}
          className="w-full"
          options={[
            { id: "repository", label: t("Repository link") },
            { id: "addon", label: t("Add-on link") },
          ]}
          value={mode}
          onChange={(m) => {
            setMode(m);
            setError(null);
          }}
        />
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-medium text-ink">
            {mode === "repository" ? t("Repository link") : t("Add-on link")}
          </span>
          <input
            ref={inputRef}
            dir="ltr"
            value={link}
            data-tv-text-field=""
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            onPaste={() => window.setTimeout(() => setLink((v) => v.trim()), 0)}
            placeholder={
              mode === "repository"
                ? "https://github.com/user/repo"
                : "https://example.com/manifest.json"
            }
            inputMode="url"
            autoCapitalize="off"
            autoComplete="off"
            spellCheck={false}
            className="h-10 rounded-[var(--studio-radius-md)] border border-edge bg-canvas px-3 font-mono text-[13px] text-ink outline-none transition-shadow placeholder:text-ink-subtle focus:border-ink/40 focus:ring-2 focus:ring-ink/15"
          />
          <span className="text-[12px] leading-[17px] text-ink-subtle">{hint}</span>
        </label>
        {error && <p className="studio-anim-fade-in text-[12.5px] text-danger">{error}</p>}
      </div>
    </Dialog>
  );
}
