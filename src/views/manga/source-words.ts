import type { SourceFailure } from "@/lib/manga/source-failure";
import type { useT } from "@/lib/i18n";

/** Which source failed and why, in one sentence. */
export function sourceFailureLine(
  t: ReturnType<typeof useT>,
  source: string,
  why: SourceFailure | undefined,
): string {
  switch (why) {
    case "offline":
      return t("You are offline, so {source} can't be reached.", { source });
    case "down":
      return t("{source} is down right now.", { source });
    case "slow":
      return t("{source} is taking too long to answer.", { source });
    case "blocked":
      return t("{source} is blocking Harbor right now.", { source });
    case "busy":
      return t("{source} wants a short break. Try again in a minute.", { source });
    case "changed":
      return t("{source} has changed, and its extension can't read it. It may need an update.", {
        source,
      });
    case "empty":
      return t("{source} has no pages for this chapter.", { source });
    default:
      return t("{source} is not answering.", { source });
  }
}
