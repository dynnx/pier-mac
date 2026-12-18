import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/studio";
import { useT } from "@/lib/i18n";
import { useTogether } from "@/lib/together/provider";
import { FIELD } from "./together-parts";

export function TogetherChat() {
  const { chat, sendChat, clientId } = useTogether();
  const t = useT();
  const listRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [chat.length]);

  const send = () => {
    if (!draft.trim()) return;
    sendChat(draft);
    setDraft("");
  };

  return (
    <div className="flex flex-col gap-2.5">
      {chat.length > 0 && (
        <div
          ref={listRef}
          role="log"
          aria-label={t("Chat")}
          className="flex max-h-44 flex-col gap-2 overflow-y-auto [scrollbar-width:thin]"
        >
          {chat.map((m, i) => (
            <p
              key={`${m.at}-${i}`}
              className="text-[15px] leading-5 text-ink [overflow-wrap:anywhere]"
            >
              {chat[i - 1]?.from !== m.from && (
                <span className="block text-[13px] text-ink-muted">
                  {m.from === clientId ? t("You") : m.name}
                </span>
              )}
              {m.text}
            </p>
          ))}
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          value={draft}
          data-tv-text-field=""
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("Message")}
          aria-label={t("Message")}
          className={FIELD}
        />
        <Button type="submit" className="h-10 text-[14px]" disabled={!draft.trim()}>
          {t("Send")}
        </Button>
      </form>
    </div>
  );
}
