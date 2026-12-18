import { useT } from "@/lib/i18n";

/** The runner records short English reasons; this shows them in the interface language. */
export function useRuleErrorText(): (raw: string) => string {
  const t = useT();
  return (raw) =>
    raw === "couldn't load episodes"
      ? t("Couldn't load episodes")
      : raw === "no sources found"
        ? t("No sources found")
        : raw === "rule removed"
          ? t("The rule was removed.")
          : raw;
}
