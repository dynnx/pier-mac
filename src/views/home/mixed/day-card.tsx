import { useState, type MouseEvent } from "react";
import { MIX_FOCUS, MIX_LINE } from "./wide-card";

/** What comes out when: a small poster beside the day, the name and the episode. No box. */
export function DayCard({
  poster,
  day,
  name,
  line,
  hint,
  onOpen,
  onContextMenu,
}: {
  poster?: string | null;
  day: string;
  name: string;
  line: string;
  hint?: string;
  onOpen: () => void;
  onContextMenu?: (e: MouseEvent) => void;
}) {
  const [broken, setBroken] = useState<string>();
  const src = poster && poster !== broken ? poster : undefined;
  return (
    <button
      type="button"
      onClick={onOpen}
      onContextMenu={onContextMenu}
      title={hint}
      data-no-card-ring
      className={`mix-card flex w-full min-w-0 items-center gap-3.5 rounded-lg text-start ${MIX_FOCUS}`}
    >
      <span className="relative block aspect-[2/3] w-[78px] shrink-0 overflow-hidden rounded-lg bg-elevated">
        {src && (
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setBroken(src)}
            className="mix-picture absolute inset-0 h-full w-full object-cover"
          />
        )}
      </span>
      <span className="block min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-5 text-ink">{day}</span>
        <span className="mt-0.5 line-clamp-2 text-[14.5px] font-medium leading-[1.35] text-ink">
          {name}
        </span>
        {line && <span className={`mt-0.5 ${MIX_LINE}`}>{line}</span>}
      </span>
    </button>
  );
}
