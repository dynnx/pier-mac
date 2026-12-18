import { useEffect, useState } from "react";
import { Button } from "@/components/studio";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { emitTogetherInvite } from "@/lib/together/invite";
import { useTogether } from "@/lib/together/provider";
import { interpretRoomEntry } from "@/lib/together/room-entry";
import { useView } from "@/lib/view";
import { FIELD, LABEL, More, SwitchRow } from "./together-parts";

/** Before a room: one button to open one, one field to join one. */
export function TogetherStart() {
  const {
    snapshot,
    displayName,
    setDisplayName,
    startSession,
    joinSession,
    leaveSession,
    retrySession,
  } = useTogether();
  const t = useT();
  const [entry, setEntry] = useState("");
  const [name, setName] = useState(displayName);
  const [unreadable, setUnreadable] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => setName(displayName), [displayName]);

  const commitName = () => {
    const next = name.trim();
    if (next && next !== displayName) setDisplayName(next);
  };

  const start = () => {
    commitName();
    setUnreadable(false);
    setStarting(true);
    startSession();
  };

  const join = () => {
    if (!entry.trim()) return;
    commitName();
    setStarting(false);
    const found = interpretRoomEntry(entry);
    const readable = found.kind === "code" || found.kind === "invite";
    setUnreadable(!readable);
    if (found.kind === "code") joinSession(found.code);
    else if (found.kind === "invite") emitTogetherInvite(found.invite);
  };

  if (snapshot.state === "connecting")
    return (
      <div className="flex flex-col items-center gap-4 py-8" role="status">
        <span
          aria-hidden
          className="h-6 w-6 animate-spin rounded-full border-2 border-ink-muted border-t-transparent motion-reduce:animate-none"
        />
        <p className="text-[15px] text-ink">
          {starting ? t("Opening your room…") : t("Looking for the room…")}
        </p>
        <Button onClick={leaveSession}>{t("Cancel")}</Button>
      </div>
    );

  const problem = unreadable
    ? t("That is not a room code or an invite link.")
    : snapshot.state === "error" && snapshot.lastError
      ? t(snapshot.lastError)
      : null;

  return (
    <>
      <Button
        variant="primary"
        size="lg"
        className="w-full text-[15px]"
        data-bp-autofocus="true"
        onClick={start}
      >
        {t("Start a room")}
      </Button>

      <form
        className="flex flex-col gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          join();
        }}
      >
        <label htmlFor="together-entry" className={LABEL}>
          {t("Or join a friend")}
        </label>
        <div className="flex gap-2">
          <input
            id="together-entry"
            dir="ltr"
            value={entry}
            data-tv-text-field=""
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              const v = e.target.value;
              setUnreadable(false);
              setEntry(v.length > 9 || v.includes(":") ? v : v.toUpperCase());
            }}
            placeholder={t("Code or link")}
            className={FIELD}
          />
          <Button type="submit" className="h-10 text-[14px]" disabled={!entry.trim()}>
            {t("Join")}
          </Button>
        </div>
      </form>

      {problem && (
        <div role="alert" className="studio-anim-fade-in flex items-center gap-3">
          <p className="min-w-0 flex-1 text-[15px] leading-5 text-danger">{problem}</p>
          {!unreadable && (
            <Button size="sm" className="text-[13px]" onClick={retrySession}>
              {t("Try again")}
            </Button>
          )}
        </div>
      )}

      <label className="flex flex-col gap-1.5">
        <span className={LABEL}>{t("Your name")}</span>
        <input
          value={name}
          data-tv-text-field=""
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          maxLength={32}
          className={FIELD}
        />
      </label>

      <Advanced />
    </>
  );
}

function Advanced() {
  const { useRelay, setUseRelay, closeModal } = useTogether();
  const { settings } = useSettings();
  const { openSettings } = useView();
  const t = useT();
  const hasRelay = !!settings.togetherRelayUrl;
  return (
    <More title={t("Advanced")}>
      <p className="text-[14px] leading-5 text-ink-muted">
        {t(
          "Friends see your name, your picture and what you are watching. They never get your video link, keys or sign-ins.",
        )}
      </p>
      <p className="pt-2 text-[14px] leading-5 text-ink-muted">
        {t(
          "Rooms work without setting anything up. Your own relay only helps if your network blocks them, or if a friend has an older Harbor.",
        )}
      </p>
      {hasRelay && (
        <SwitchRow title={t("Use my own relay")} checked={useRelay} onChange={setUseRelay} />
      )}
      <Button
        size="sm"
        className="mt-2 self-start text-[13px]"
        onClick={() => {
          closeModal();
          openSettings("relay");
        }}
      >
        {hasRelay ? t("Open relay settings") : t("Set up a relay")}
      </Button>
    </More>
  );
}
