import { useSyncExternalStore, type ReactNode } from "react";

/**
 * Extra buttons other areas add to the Studio rail without editing it, for example the
 * Assistant. `slot: "bottom"` sits above the bell; `slot: "utility"` sits after Settings.
 * Register from an effect and call the returned function on unmount.
 */
export type StudioRailAction = {
  id: string;
  /** A translation key; the rail runs it through t(). */
  label: string;
  icon: (active: boolean) => ReactNode;
  onSelect: () => void;
  slot: "bottom" | "utility";
  active?: boolean;
  badge?: number;
  /** Lower comes first. */
  order?: number;
};

let actions: StudioRailAction[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

export function registerStudioRailAction(action: StudioRailAction): () => void {
  actions = [...actions.filter((a) => a.id !== action.id), action].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0),
  );
  emit();
  return () => {
    const next = actions.filter((a) => a !== action);
    if (next.length === actions.length) return;
    actions = next;
    emit();
  };
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const getSnapshot = () => actions;

export function useStudioRailActions(): StudioRailAction[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
