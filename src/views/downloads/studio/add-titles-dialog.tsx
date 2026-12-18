import { Button, Dialog } from "@/components/studio";
import { addAutoDownload, useAutoDownload } from "@/lib/auto-download";
import { useT } from "@/lib/i18n";
import { saveAutoDownloadChange } from "../auto-download-feedback";
import { TitleSearch } from "./title-search";

/** Quick follows: each picked series gets a rule with the default settings. */
export function AddTitlesDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const rules = useAutoDownload();
  return (
    <Dialog
      onClose={onClose}
      title={t("Add titles")}
      description={t(
        "New episodes of these series download automatically with the default settings.",
      )}
      width={560}
      footer={
        <Button variant="primary" onClick={onClose}>
          {t("Done")}
        </Button>
      }
    >
      <TitleSearch
        seriesOnly
        autoFocus
        isPicked={(id) => rules.some((r) => r.id === id)}
        onPick={(meta) => saveAutoDownloadChange(() => addAutoDownload(meta))}
      />
    </Dialog>
  );
}
