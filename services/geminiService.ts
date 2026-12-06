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

// --- Internal Fetch Helper ---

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
    const message =
      payload && typeof payload.error === "string"
        ? payload.error
        : `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return payload as T;
}

// --- Client API Functions ---

/**
 * Generates structured Graph Data (Nodes/Edges) from any text input via server-side Gemini API.
 */
export const generateGraphData = async (
  prompt: string,
  customInstructions: string = ""
): Promise<GraphData> => {
  return postJson<GraphData>("/api/gemini/graph", {
    prompt,
    customInstructions,
  });
};

/**
 * Expands a specific node by generating logical next steps/children via server-side Gemini API.
 */
export const expandNode = async (
  nodeLabel: string,
  existingGraphContext: string
): Promise<GraphData> => {
  return postJson<GraphData>("/api/gemini/expand", {
    nodeLabel,
    existingGraphContext,
  });
};

/**
 * Generates Mermaid JS code from a natural language prompt via server-side Gemini API.
 */
export const generateDiagramCode = async (
  prompt: string,
  useThinking: boolean
): Promise<DiagramResponse> => {
  return postJson<DiagramResponse>("/api/gemini/diagram-code", {
    prompt,
    useThinking,
  });
};

/**
 * Transcribes audio via server-side Gemini API.
 */
export const transcribeAudio = async (
  audioBase64: string,
  mimeType: string
): Promise<string> => {
  const data = await postJson<{ text: string }>("/api/gemini/transcribe", {
    audioBase64,
    mimeType,
  });
  return data.text || "";
};

/**
 * Generates an image via server-side Gemini API.
 */
export const generateImage = async (
  params: ImageGenerationParams
): Promise<string | null> => {
  const data = await postJson<{ image: string | null }>(
    "/api/gemini/generate-image",
    {
      prompt: params.prompt,
      aspectRatio: params.aspectRatio ?? "1:1",
      size: params.size ?? "1K",
    }
  );
  return data.image ?? null;
};

/**
 * Edits an image via server-side Gemini API.
 */
export const editImage = async (params: {
  imageBase64: string;
  mimeType: string;
  prompt: string;
}): Promise<string | null> => {
  const data = await postJson<{ image: string | null }>(
    "/api/gemini/edit-image",
    {
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      prompt: params.prompt,
    }
  );
  return data.image ?? null;
};