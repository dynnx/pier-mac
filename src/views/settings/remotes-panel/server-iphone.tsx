import { useMemo, useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n";
import { addressForPhone, serverRemotePlace, subscribeServerRemote } from "@/lib/server/phone-remote";
import { QR_DARK, QR_LIGHT, buildHandoffQr } from "@/lib/tv-handoff/handoff-qr";
import { ROW_DESC } from "../kit";

/** Where an iPhone finds this page: what to type, and the same as a code to scan. */
export function ServerAddress() {
  const t = useT();
  const place = useSyncExternalStore(subscribeServerRemote, serverRemotePlace, serverRemotePlace);
  const address = place && addressForPhone(window.location, place.addresses);
  const qr = useMemo(
    () => (address ? buildHandoffQr(`harbor://link?address=${encodeURIComponent(address)}`) : null),
    [address],
  );
  if (!place) return null;
  if (!address)
    return (
      <p className={`max-w-[70ch] ${ROW_DESC}`}>
        {t("Open this page with the address other devices at home use, not localhost. The iPhone needs that address.")}
      </p>
    );
  return (
    <div className="flex flex-wrap items-center gap-5 pb-4" role="status">
      {qr && (
        <svg viewBox={qr.viewBox} shapeRendering="crispEdges" className="h-[132px] w-[132px] shrink-0" role="img" aria-hidden>
          <rect width={qr.extent} height={qr.extent} rx={1.5} fill={QR_LIGHT} />
          <path d={qr.path} fill={QR_DARK} />
        </svg>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="select-text text-[20px] font-semibold tabular-nums text-ink">{address}</p>
        <p className={`max-w-[60ch] ${ROW_DESC}`}>
          {place.announced
            ? t("On the iPhone, open TV remote and choose “{name}”. Both need the same Wi-Fi.", { name: place.name })
            : t("On the iPhone, open TV remote, choose Add by address and type this. Or scan the code with its camera.")}
        </p>
      </div>
    </div>
  );
}
