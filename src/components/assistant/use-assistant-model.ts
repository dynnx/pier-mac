import { useMemo } from "react";
import {
  AI_MODELS,
  DEFAULT_AI_MODEL,
  GROQ_MODELS,
  aiKey,
  migrateModelId,
  modelLabelFor,
  providerTabFor,
  type AiModel,
  type AiProviderTab,
} from "@/lib/ai-models";
import { pruneToCatalog, useGroqCatalog, useOpenRouterCatalog } from "@/lib/ai-live-models";
import { useSettings } from "@/lib/settings";
import { useAssistantModelOverride, writeAssistantModel } from "./ui-store";

export type AssistantModel = {
  /** The service the chat goes to; nothing is sent anywhere else. */
  service: AiProviderTab;
  serviceName: string;
  apiKey: string;
  model: string;
  modelLabel: string;
  models: AiModel[];
  ready: boolean;
  setModel: (id: string) => void;
};

export const SERVICE_NAME: Record<AiProviderTab, string> = {
  openrouter: "OpenRouter",
  groq: "Groq",
};

/**
 * The provider and model the assistant uses: the AI service and key from Settings, AI search,
 * and a model that can be picked in the composer without changing the search model.
 */
export function useAssistantModel(): AssistantModel {
  const { settings } = useSettings();
  const override = useAssistantModelOverride();
  const service: AiProviderTab = settings.aiSearchProvider === "groq" ? "groq" : "openrouter";
  const apiKey = aiKey(settings).trim();
  // The assistant host is always mounted, so ask openrouter.ai only once it is the chosen service.
  const orCatalog = useOpenRouterCatalog(service === "openrouter" && apiKey.length > 0);
  const groqCatalog = useGroqCatalog(settings.aiGroqKey);
  const models = useMemo(
    () =>
      service === "groq"
        ? pruneToCatalog(GROQ_MODELS, groqCatalog)
        : pruneToCatalog(AI_MODELS, orCatalog),
    [service, orCatalog, groqCatalog],
  );
  const fallback = service === "groq" ? (models[0]?.id ?? GROQ_MODELS[0].id) : DEFAULT_AI_MODEL;
  const fromSettings = migrateModelId(settings.aiSearchModel.trim());
  const model =
    override && providerTabFor(override) === service
      ? override
      : fromSettings && providerTabFor(fromSettings) === service
        ? fromSettings
        : fallback;
  return {
    service,
    serviceName: SERVICE_NAME[service],
    apiKey,
    model,
    modelLabel: modelLabelFor(model),
    models,
    ready: apiKey.length > 0,
    setModel: writeAssistantModel,
  };
}
