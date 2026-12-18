import { Dialog } from "@/components/studio";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";
import { TitleSearch } from "./title-search";

/** Finds a title and opens its page, where its releases can be downloaded. */
export function SearchReleasesDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { openMeta } = useView();
  return (
    <Dialog
      onClose={onClose}
      title={t("Search releases")}
      description={t("Find a title, then pick a release to download from its page.")}
      width={560}
    >
      <TitleSearch
        autoFocus
        onPick={(meta) => {
          onClose();
          openMeta(meta);
        }}
      />
    </Dialog>
  );
}
