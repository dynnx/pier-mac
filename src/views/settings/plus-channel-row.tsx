import { useState } from "react";
import { FlaskConical } from "./icons";
import { useT } from "@/lib/i18n";
import { normalUpdateChannel, type NormalUpdateChannel } from "@/lib/updater/channel";
import { checkForUpdate, setUpdateChannel, updateChannelLocked } from "@/lib/updater/use-update";
import { SettingRow } from "./kit";
import { Segmented } from "./shared";

const CHANNELS: ReadonlyArray<{ value: NormalUpdateChannel; label: string }> = [
  { value: "stable", label: "Public" },
  { value: "beta", label: "Beta" },
];

/** Harbor Plus only: Public gets GitHub releases, Beta also gets pre-releases (src/lib/updater/plus.ts). */
export function PlusChannelRow() {
  const t = useT();
  const [channel, setChannel] = useState(normalUpdateChannel);
  const choose = (next: NormalUpdateChannel) => {
    if (next === channel || updateChannelLocked() || !setUpdateChannel(next)) return;
    setChannel(next);
    void checkForUpdate(true);
  };
  return (
    <SettingRow
      wide
      icon={<FlaskConical size={20} strokeWidth={2} className="text-ink-muted" />}
      label={t("Update channel")}
      desc={
        channel === "beta"
          ? t("Beta gets test builds first, plus every public release.")
          : t("Public gets finished releases only.")
      }
    >
      <Segmented value={channel} options={CHANNELS} onChange={choose} />
    </SettingRow>
  );
}
