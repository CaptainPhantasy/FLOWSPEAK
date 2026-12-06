// --- Types ---

export interface DiagramResponse {
  mermaidCode: string;
  explanation: string;
}

export interface GraphData {
  nodes: { id: string; label: string; type?: string }[];
  edges: { id: string; source: string; target: string; label?: string }[];
}

export interface ImageGenerationParams {
  prompt: string;
  aspectRatio?: "1:1" | "3:4" | "4:3" | "9:16" | "16:9";
  size?: "1K" | "2K" | "4K";
}

export interface ProviderStatus {
  configured: boolean;
  baseUrl: string;
  chatModel: string;
  transcriptionModel: string;
  imageModel: string;
  hasApiKey: boolean;
  source: "file" | "env" | "none";
}

export interface ProviderConfigInput {
  baseUrl: string;
  apiKey?: string;
  clearApiKey?: boolean;
  chatModel?: string;
  transcriptionModel?: string;
  imageModel?: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  status: number;
  models: string[];
  error?: string;
}

// --- Internal Fetch Helper ---

function errorMessageFrom(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const record = payload as Record<string, unknown>;
  const error = record.error;
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  if (typeof record.message === "string" && record.message.trim()) return record.message;
  return fallback;
}

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(errorMessageFrom(payload, `Request failed with status ${response.status}`));
  }

  return payload as T;
}

// --- Provider Settings ---

export const getProviderStatus = async (): Promise<ProviderStatus> => {
  const response = await fetch("/api/ai/config");
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(errorMessageFrom(payload, "Could not read AI provider settings."));
  }
  return payload as ProviderStatus;
};

export const saveProviderConfig = async (
  input: ProviderConfigInput
): Promise<ProviderStatus> => {
  return postJson<ProviderStatus>("/api/ai/config", { ...input });
};

export const testProviderConnection = async (
  input: Pick<ProviderConfigInput, "baseUrl" | "apiKey">
): Promise<ConnectionTestResult> => {
  const response = await fetch("/api/ai/config/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ baseUrl: input.baseUrl, apiKey: input.apiKey }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      models: [],
      error: errorMessageFrom(payload, "Connection test failed."),
    };
  }
  return payload as ConnectionTestResult;
};

// --- Client API Functions ---

/**
 * Generates structured Graph Data (Nodes/Edges) from any text input via the configured OpenAI-compatible provider.
 */
export const generateGraphData = async (
  prompt: string,
  customInstructions: string = ""
): Promise<GraphData> => {
  return postJson<GraphData>("/api/ai/graph", {
    prompt,
    customInstructions,
  });
};

/**
 * Expands a specific node by generating logical next steps/children.
 */
export const expandNode = async (
  nodeLabel: string,
  existingGraphContext: string
): Promise<GraphData> => {
  return postJson<GraphData>("/api/ai/expand", {
    nodeLabel,
    existingGraphContext,
  });
};

/**
 * Generates Mermaid JS code from a natural language prompt.
 */
export const generateDiagramCode = async (
  prompt: string,
  useThinking: boolean
): Promise<DiagramResponse> => {
  return postJson<DiagramResponse>("/api/ai/diagram-code", {
    prompt,
    useThinking,
  });
};

/**
 * Transcribes audio through the provider's /audio/transcriptions endpoint.
 */
export const transcribeAudio = async (
  audioBase64: string,
  mimeType: string
): Promise<string> => {
  const data = await postJson<{ text: string }>("/api/ai/transcribe", {
    audioBase64,
    mimeType,
  });
  return data.text || "";
};

/**
 * Generates an image through the provider's /images/generations endpoint.
 */
export const generateImage = async (
  params: ImageGenerationParams
): Promise<string | null> => {
  const data = await postJson<{ image: string | null }>("/api/ai/generate-image", {
    prompt: params.prompt,
    aspectRatio: params.aspectRatio ?? "1:1",
    size: params.size ?? "1K",
  });
  return data.image ?? null;
};

/**
 * Edits an image through the provider's /images/edits endpoint.
 */
export const editImage = async (params: {
  imageBase64: string;
  mimeType: string;
  prompt: string;
}): Promise<string | null> => {
  const data = await postJson<{ image: string | null }>("/api/ai/edit-image", {
    imageBase64: params.imageBase64,
    mimeType: params.mimeType,
    prompt: params.prompt,
  });
  return data.image ?? null;
};
