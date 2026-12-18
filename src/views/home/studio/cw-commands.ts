/**
 * The Studio hero resumes a Continue watching title through the same commands as its card, so
 * a saved source, local copy or media server copy plays exactly as it does from the row.
 * Each mounted ContinueCard registers its commands here under the item id while Studio is on.
 */
export type CwCardCommands = {
  play: () => Promise<void>;
  chooseSource: () => Promise<void>;
};

const registry = new Map<string, CwCardCommands>();

export function registerCwCommands(id: string, commands: CwCardCommands): () => void {
  registry.set(id, commands);
  return () => {
    if (registry.get(id) === commands) registry.delete(id);
  };
}

export function cwCommandsFor(id: string): CwCardCommands | undefined {
  return registry.get(id);
}
