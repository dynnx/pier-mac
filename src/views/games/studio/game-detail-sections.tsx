import { useEffect, useRef, useState, type RefObject } from "react";
import { UnderlineTabs, useReducedMotion, type TabItem } from "@/components/studio";
import { useT } from "@/lib/i18n";

type SectionId = "overview" | "sources" | "news" | "reviews" | "related";

// Each tab jumps to a block the detail page already renders; tabs for missing blocks are left out.
const SECTIONS: { id: SectionId; label: string; selector: string }[] = [
  { id: "overview", label: "Overview", selector: ".games-detail-flow-intro" },
  { id: "sources", label: "games.studio.getGame", selector: ".games-detail-source-target" },
  { id: "news", label: "News", selector: ".games-updates" },
  { id: "reviews", label: "games.community.reviews", selector: ".games-reviews" },
  { id: "related", label: "More like this", selector: ".games-detail-explore" },
];

const INACTIVE = "[data-layer-inactive], [hidden], [inert]";

function present(root: HTMLElement) {
  return SECTIONS.filter(({ selector }) => {
    const node = root.querySelector<HTMLElement>(selector);
    return !!node && node.childElementCount > 0;
  }).map(({ id }) => id);
}

/**
 * Studio's Episodes · Details · Cast line for a game: sticky underline tabs under the hero that
 * scroll to each part of the page and follow the scroll position. Only the Studio look renders it.
 */
export function GameDetailSections({
  root,
  active,
  gameId,
}: {
  root: RefObject<HTMLElement | null>;
  active: boolean;
  gameId: string;
}) {
  const t = useT();
  const reduced = useReducedMotion();
  const bar = useRef<HTMLDivElement>(null);
  const [ids, setIds] = useState<SectionId[]>([]);
  const [current, setCurrent] = useState<SectionId>("overview");
  const jumping = useRef(0);

  // Sections arrive as their data loads; watch the page and keep only the ones that exist.
  useEffect(() => {
    const node = root.current;
    if (!node || !active) return;
    let frame = 0;
    const sync = () => {
      frame = 0;
      const next = present(node);
      setIds((previous) => (previous.join() === next.join() ? previous : next));
    };
    sync();
    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(sync);
    });
    observer.observe(node, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [root, active, gameId]);

  useEffect(() => setCurrent("overview"), [gameId]);

  // Follow the scroll: the last section whose top has passed under the bar is the current one.
  useEffect(() => {
    const node = root.current;
    const scroller = node?.closest<HTMLElement>(".games-view");
    if (!node || !scroller || !active || ids.length < 2) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (jumping.current > performance.now() || node.closest(INACTIVE)) return;
      const line = (bar.current?.getBoundingClientRect().bottom ?? 0) + 24;
      let next: SectionId = ids[0];
      for (const id of ids) {
        const target = node.querySelector<HTMLElement>(
          SECTIONS.find((section) => section.id === id)!.selector,
        );
        if (target && target.getBoundingClientRect().top <= line) next = id;
      }
      setCurrent(next);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [root, active, ids]);

  if (ids.length < 2) return null;
  const tabs: TabItem<SectionId>[] = SECTIONS.filter(({ id }) => ids.includes(id)).map(
    ({ id, label }) => ({ id, label: t(label) }),
  );
  const jump = (id: SectionId) => {
    const node = root.current;
    const scroller = node?.closest<HTMLElement>(".games-view");
    const target = node?.querySelector<HTMLElement>(
      SECTIONS.find((section) => section.id === id)!.selector,
    );
    if (!scroller || !target) return;
    setCurrent(id);
    // Hold the highlight on the chosen tab while the smooth scroll passes the others.
    jumping.current = performance.now() + (reduced ? 0 : 700);
    const offset = (bar.current?.getBoundingClientRect().bottom ?? 0) + 12;
    scroller.scrollTo({
      top: scroller.scrollTop + target.getBoundingClientRect().top - offset,
      behavior: reduced ? "auto" : "smooth",
    });
  };
  return (
    <div ref={bar} className="games-studio-sections games-inset studio-anim-fade-in">
      <UnderlineTabs
        tabs={tabs}
        value={ids.includes(current) ? current : ids[0]}
        onChange={jump}
        label={t("games.studio.sections")}
      />
    </div>
  );
}
