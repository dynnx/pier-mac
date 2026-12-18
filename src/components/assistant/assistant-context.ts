import { createContext, useContext } from "react";
import type { useAssistantRunner } from "./use-assistant-run";

export type AssistantRunner = ReturnType<typeof useAssistantRunner>;

export const AssistantRunnerContext = createContext<AssistantRunner | null>(null);

export function useRunner(): AssistantRunner {
  const runner = useContext(AssistantRunnerContext);
  if (!runner) throw new Error("useRunner outside AssistantHost");
  return runner;
}
