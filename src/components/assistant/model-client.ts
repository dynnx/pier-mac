import { supportsSampling, type AiProviderTab } from "@/lib/ai-models";
import { HARBOR_API_BASE } from "@/lib/config/endpoints";
import { safeFetchWithTimeout } from "@/lib/safe-fetch";

const REQUEST_TIMEOUT_MS = 90_000;

/** The two services Harbor's AI settings support. Requests go only to the one the user set up. */
const ENDPOINT: Record<AiProviderTab, string> = {
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
};

export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type WireMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ToolSpec = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

export type AssistantErrorKind =
  | "auth"
  | "credits"
  | "model"
  | "too-big"
  | "rate"
  | "empty"
  | "no-tools"
  | "status"
  | "network";

export class AssistantError extends Error {
  readonly kind: AssistantErrorKind;
  readonly status?: number;

  constructor(kind: AssistantErrorKind, status?: number, detail?: string) {
    super(detail ? `${kind}: ${detail}` : kind);
    this.name = "AssistantError";
    this.kind = kind;
    this.status = status;
  }
}

function classify(status: number, detail: string): AssistantError {
  const short = detail.slice(0, 200);
  if (/tool|function.?call/i.test(detail) && (status === 400 || status === 404)) {
    return new AssistantError("no-tools", status, short);
  }
  if (status === 401 || status === 403) return new AssistantError("auth", status, short);
  if (status === 402) return new AssistantError("credits", status, short);
  if (status === 404) return new AssistantError("model", status, short);
  if (status === 413) return new AssistantError("too-big", status, short);
  if (status === 429) return new AssistantError("rate", status, short);
  return new AssistantError("status", status, short);
}

export async function chatCompletion({
  service,
  apiKey,
  model,
  messages,
  tools,
  signal,
}: {
  service: AiProviderTab;
  apiKey: string;
  model: string;
  messages: WireMessage[];
  tools?: ToolSpec[];
  signal: AbortSignal;
}): Promise<{ content: string; toolCalls: ToolCall[] }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  if (service === "openrouter") {
    headers["HTTP-Referer"] = HARBOR_API_BASE;
    headers["X-Title"] = "Harbor";
  }
  let res: Response;
  try {
    res = await safeFetchWithTimeout(
      ENDPOINT[service],
      {
        method: "POST",
        headers,
        signal,
        body: JSON.stringify({
          model,
          ...(supportsSampling(model) ? { temperature: 0.3 } : {}),
          max_tokens: 1600,
          messages,
          ...(tools && tools.length > 0 ? { tools, tool_choice: "auto" } : {}),
        }),
      },
      REQUEST_TIMEOUT_MS,
    );
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AssistantError("network", undefined, String(error).slice(0, 200));
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw classify(res.status, detail);
  }
  const data = (await res.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string | null; tool_calls?: ToolCall[] } }>;
    error?: { message?: string; code?: number };
  } | null;
  if (data?.error) {
    const code = typeof data.error.code === "number" ? data.error.code : 0;
    throw classify(code, data.error.message ?? "");
  }
  const message = data?.choices?.[0]?.message;
  const content = typeof message?.content === "string" ? message.content : "";
  const toolCalls = Array.isArray(message?.tool_calls)
    ? message.tool_calls.filter(
        (c) => c && typeof c.id === "string" && typeof c.function?.name === "string",
      )
    : [];
  if (!content.trim() && toolCalls.length === 0) throw new AssistantError("empty");
  return { content, toolCalls };
}
