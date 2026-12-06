import dotenv from "dotenv";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

dotenv.config({ path: ".env.local" });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const IS_PROD = process.env.NODE_ENV === "production";

const ALLOWED_ASPECT_RATIOS = new Set(["1:1", "3:4", "4:3", "9:16", "16:9"]);
const ALLOWED_IMAGE_SIZES = new Set(["1K", "2K", "4K"]);

const CONFIG_DIR =
  process.env.FLOWSPEAK_CONFIG_DIR || path.resolve(process.cwd(), ".flowspeak");
const CONFIG_PATH = path.join(CONFIG_DIR, "provider.json");

interface ProviderConfig {
  baseUrl: string;
  apiKey: string;
  chatModel: string;
  transcriptionModel: string;
  imageModel: string;
}

type PartialProviderConfig = Partial<Record<keyof ProviderConfig, string>>;

// --- Provider configuration -------------------------------------------------

function readStoredConfig(): PartialProviderConfig {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
    if (!raw || typeof raw !== "object") return {};
    const out: PartialProviderConfig = {};
    for (const key of ["baseUrl", "apiKey", "chatModel", "transcriptionModel", "imageModel"] as const) {
      if (typeof raw[key] === "string") out[key] = raw[key];
    }
    return out;
  } catch {
    return {};
  }
}

function envConfig(): PartialProviderConfig {
  return {
    baseUrl: process.env.OPENAI_BASE_URL,
    apiKey: process.env.OPENAI_API_KEY,
    chatModel: process.env.OPENAI_CHAT_MODEL,
    transcriptionModel: process.env.OPENAI_TRANSCRIBE_MODEL,
    imageModel: process.env.OPENAI_IMAGE_MODEL,
  };
}

function normalizeBaseUrl(value: string): string {
  let base = value.trim();
  while (base.endsWith("/")) base = base.slice(0, -1);
  return base;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function getProviderConfig(): ProviderConfig {
  const stored = readStoredConfig();
  const env = envConfig();
  // A value written to the provider file wins even when it is empty: clearing the
  // image model or the API key in the UI must disable it, not fall back to env.
  const pick = (key: keyof ProviderConfig, fallback: string) => {
    const fromFile = stored[key];
    if (fromFile !== undefined) return fromFile.trim();
    const fromEnv = env[key];
    if (fromEnv && fromEnv.trim()) return fromEnv.trim();
    return fallback;
  };

  return {
    baseUrl: normalizeBaseUrl(pick("baseUrl", "")),
    apiKey: pick("apiKey", ""),
    chatModel: pick("chatModel", "gpt-4o-mini"),
    transcriptionModel: pick("transcriptionModel", "whisper-1"),
    imageModel: pick("imageModel", ""),
  };
}

function configSource(): "file" | "env" | "none" {
  if (readStoredConfig().baseUrl) return "file";
  if (process.env.OPENAI_BASE_URL) return "env";
  return "none";
}

function publicStatus() {
  const cfg = getProviderConfig();
  return {
    configured: Boolean(cfg.baseUrl),
    baseUrl: cfg.baseUrl,
    chatModel: cfg.chatModel,
    transcriptionModel: cfg.transcriptionModel,
    imageModel: cfg.imageModel,
    hasApiKey: Boolean(cfg.apiKey),
    source: configSource(),
  };
}

function writeStoredConfig(patch: PartialProviderConfig): void {
  const next: PartialProviderConfig = { ...readStoredConfig(), ...patch };
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(CONFIG_DIR, 0o700);
  } catch {
    // best effort on shared filesystems
  }
  fs.writeFileSync(CONFIG_PATH, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  fs.chmodSync(CONFIG_PATH, 0o600);
}

// --- Upstream HTTP helpers --------------------------------------------------

interface UpstreamResult {
  ok: boolean;
  status: number;
  payload: any;
  text: string;
}

function authHeaders(cfg: ProviderConfig): Record<string, string> {
  return cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {};
}

function endpoint(cfg: ProviderConfig, suffix: string): string {
  return `${cfg.baseUrl}/${suffix}`;
}

async function upstreamJson(
  cfg: ProviderConfig,
  suffix: string,
  body: Record<string, unknown>,
  timeoutMs = 120_000
): Promise<UpstreamResult> {
  const response = await fetch(endpoint(cfg, suffix), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(cfg),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  let payload: any = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  return { ok: response.ok, status: response.status, payload, text };
}

function upstreamMessage(payload: any, fallback: string): string {
  if (!payload) return fallback;
  const error = payload.error;
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error.message === "string" && error.message.trim()) return error.message;
  if (typeof payload.message === "string" && payload.message.trim()) return payload.message;
  return fallback;
}

function chatText(payload: any): string {
  const choice = payload?.choices?.[0];
  const content = choice?.message?.content;
  if (typeof content === "string" && content.trim()) return content;
  if (Array.isArray(content)) {
    const joined = content
      .map((part: any) => (typeof part?.text === "string" ? part.text : ""))
      .join("")
      .trim();
    if (joined) return joined;
  }
  if (typeof choice?.text === "string" && choice.text.trim()) return choice.text;
  return "";
}

async function chatCompletion(
  system: string,
  user: string,
  options: { jsonMode?: boolean; maxTokens?: number } = {}
): Promise<string> {
  const cfg = getProviderConfig();
  if (!cfg.baseUrl) {
    const err = new Error(
      "AI provider is not configured. Open Settings > AI Provider and add an OpenAI-compatible endpoint."
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const jsonMode = options.jsonMode ?? true;
  const body: Record<string, unknown> = {
    model: cfg.chatModel,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.2,
    max_tokens: options.maxTokens ?? 4096,
  };
  if (jsonMode) body.response_format = { type: "json_object" };

  let result = await upstreamJson(cfg, "chat/completions", body);

  // Not every OpenAI-compatible server implements response_format. Retry once
  // without it when the provider rejects the request.
  if (!result.ok && jsonMode && result.status === 400) {
    delete body.response_format;
    result = await upstreamJson(cfg, "chat/completions", body);
  }

  if (!result.ok) {
    throw new Error(
      upstreamMessage(result.payload, `AI provider returned status ${result.status}.`)
    );
  }

  const text = chatText(result.payload);
  if (!text) {
    throw new Error("AI provider returned an empty response.");
  }
  return text;
}

function parseJsonLoose(text: string): any {
  const trimmed = text.trim().replace(/^﻿/, "");
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(unfenced);
  } catch {
    const start = unfenced.indexOf("{");
    const end = unfenced.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(unfenced.slice(start, end + 1));
      } catch {
        // fall through
      }
    }
    throw new Error("The model did not return valid JSON. Try a different chat model.");
  }
}

// --- Response shaping -------------------------------------------------------

function sanitizeGraph(raw: any, allowExternalSources: boolean) {
  const rawNodes = Array.isArray(raw?.nodes) ? raw.nodes : [];
  const nodes = rawNodes
    .map((node: any, index: number) => ({
      id:
        typeof node?.id === "string" && node.id.trim()
          ? node.id.trim()
          : `n${index + 1}`,
      label:
        typeof node?.label === "string" ? node.label.trim() : String(node?.label ?? "").trim(),
      ...(typeof node?.type === "string" && node.type.trim()
        ? { type: node.type.trim() }
        : {}),
    }))
    .filter((node: { label: string }) => node.label.length > 0);

  const ids = new Set(nodes.map((node: { id: string }) => node.id));
  const rawEdges = Array.isArray(raw?.edges) ? raw.edges : [];
  const edges = rawEdges
    .map((edge: any, index: number) => ({
      id:
        typeof edge?.id === "string" && edge.id.trim()
          ? edge.id.trim()
          : `e${index + 1}`,
      source: typeof edge?.source === "string" ? edge.source : "",
      target: typeof edge?.target === "string" ? edge.target : "",
      ...(typeof edge?.label === "string" && edge.label.trim()
        ? { label: edge.label.trim() }
        : {}),
    }))
    .filter((edge: { source: string; target: string }) => {
      if (!edge.source || !edge.target) return false;
      if (allowExternalSources) return true;
      return ids.has(edge.source) && ids.has(edge.target);
    });

  return { nodes, edges };
}

function sendApiError(res: Response, err: unknown, fallbackMessage: string): void {
  const errorObj = err as { status?: number; code?: number; message?: string } | null;
  const rawStatus = errorObj?.status ?? errorObj?.code;
  const status =
    typeof rawStatus === "number" && rawStatus >= 400 && rawStatus < 600
      ? rawStatus
      : 500;
  const message =
    typeof errorObj?.message === "string" && errorObj.message.trim().length > 0
      ? errorObj.message
      : fallbackMessage;

  console.error(`[API Error ${status}] ${fallbackMessage}:`, err);
  res.status(status).json({ error: message });
}

function requireText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string" || !value.trim()) {
    const err = new Error(`${field} is required.`) as Error & { status?: number };
    err.status = 400;
    throw err;
  }
  if (value.length > maxLength) {
    const err = new Error(`${field} exceeds the maximum allowed length.`) as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }
  return value;
}

function imageSizeFor(aspectRatio: string): string {
  switch (aspectRatio) {
    case "16:9":
    case "4:3":
      return "1536x1024";
    case "9:16":
    case "3:4":
      return "1024x1536";
    default:
      return "1024x1024";
  }
}

function imageFromPayload(payload: any): string | null {
  const first = payload?.data?.[0];
  if (typeof first?.b64_json === "string" && first.b64_json) {
    return `data:image/png;base64,${first.b64_json}`;
  }
  if (typeof first?.url === "string" && first.url) {
    return first.url;
  }
  return null;
}

function extensionForMime(mimeType: string): string {
  const map: Record<string, string> = {
    "audio/webm": "webm",
    "audio/ogg": "ogg",
    "audio/mp4": "m4a",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
  };
  return map[mimeType] || "webm";
}

async function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "25mb" }));

  // --- Provider settings ----------------------------------------------------

  app.get("/api/ai/config", (_req: Request, res: Response) => {
    res.json(publicStatus());
  });

  app.post("/api/ai/config", (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const patch: PartialProviderConfig = {};

      if (body.baseUrl !== undefined) {
        if (typeof body.baseUrl !== "string" || !body.baseUrl.trim()) {
          res.status(400).json({ error: "Base URL is required." });
          return;
        }
        if (!isHttpUrl(body.baseUrl.trim())) {
          res.status(400).json({ error: "Base URL must start with http:// or https://." });
          return;
        }
        patch.baseUrl = normalizeBaseUrl(body.baseUrl);
      }

      for (const key of ["chatModel", "transcriptionModel", "imageModel"] as const) {
        if (body[key] !== undefined) {
          if (typeof body[key] !== "string") {
            res.status(400).json({ error: `${key} must be a string.` });
            return;
          }
          patch[key] = body[key].trim();
        }
      }

      if (typeof body.apiKey === "string" && body.apiKey.trim()) {
        patch.apiKey = body.apiKey.trim();
      } else if (body.clearApiKey === true) {
        patch.apiKey = "";
      }

      writeStoredConfig(patch);
      res.json(publicStatus());
    } catch (err) {
      sendApiError(res, err, "Failed to save AI provider settings");
    }
  });

  app.post("/api/ai/config/test", async (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const stored = getProviderConfig();
      const baseUrl =
        typeof body.baseUrl === "string" && body.baseUrl.trim()
          ? normalizeBaseUrl(body.baseUrl)
          : stored.baseUrl;
      if (!baseUrl || !isHttpUrl(baseUrl)) {
        res.status(400).json({ error: "Enter a valid http(s) base URL first." });
        return;
      }
      const apiKey =
        typeof body.apiKey === "string" && body.apiKey.trim()
          ? body.apiKey.trim()
          : stored.apiKey;

      const response = await fetch(`${baseUrl}/models`, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
        signal: AbortSignal.timeout(20_000),
      });
      const text = await response.text();
      let payload: any = null;
      try {
        payload = text ? JSON.parse(text) : null;
      } catch {
        payload = null;
      }
      const models = Array.isArray(payload?.data)
        ? payload.data
            .map((model: any) => (typeof model?.id === "string" ? model.id : ""))
            .filter(Boolean)
            .slice(0, 50)
        : [];

      res.json({
        ok: response.ok,
        status: response.status,
        models,
        error: response.ok
          ? undefined
          : upstreamMessage(payload, `Provider returned status ${response.status}.`),
      });
    } catch (err) {
      const message =
        err instanceof Error && err.name === "TimeoutError"
          ? "The provider did not answer within 20 seconds."
          : err instanceof Error
            ? err.message
            : "Connection test failed.";
      res.status(200).json({ ok: false, status: 0, models: [], error: message });
    }
  });

  // --- Chat-backed endpoints ------------------------------------------------

  app.post("/api/ai/graph", async (req: Request, res: Response) => {
    try {
      const { prompt, customInstructions = "" } = req.body ?? {};
      requireText(prompt, "A non-empty prompt", 50_000);
      const safeInstructions =
        typeof customInstructions === "string" ? customInstructions.slice(0, 10_000) : "";

      const system = `You are an expert Diagram Engineer and Graph Data Converter.
Convert the user's input (natural language, Mermaid, Graphviz DOT, or procedural text) into a node/edge list.

Return ONLY a JSON object with this exact shape:
{"nodes":[{"id":"n1","label":"Short label","type":"default|input|output"}],"edges":[{"id":"e1","source":"n1","target":"n2","label":"optional edge label"}]}

Rules:
1. EXTRACT the key steps (nodes) and connections (edges).
2. NORMALIZE IDs to unique short strings (n1, n2, ...).
3. Keep labels concise but descriptive.
4. If the user provides diagram code, preserve its structure exactly.
5. Apply these custom instructions from the user: "${safeInstructions}"

If the input is vague, infer a logical workflow.`;

      const text = await chatCompletion(system, prompt);
      const data = sanitizeGraph(parseJsonLoose(text), false);
      if (data.nodes.length === 0) {
        throw new Error("The model returned no nodes. Rephrase the prompt or try another model.");
      }
      res.json(data);
    } catch (err) {
      sendApiError(res, err, "Failed to generate graph data");
    }
  });

  app.post("/api/ai/expand", async (req: Request, res: Response) => {
    try {
      const { nodeLabel, existingGraphContext = "" } = req.body ?? {};
      requireText(nodeLabel, "A non-empty node label", 2_000);
      const safeContext =
        typeof existingGraphContext === "string"
          ? existingGraphContext.slice(0, 50_000)
          : "";

      const system = `You are an expert Process Architect.
The user wants to expand one step of a workflow: "${nodeLabel}".
Generate 2 to 4 logical next steps or sub-steps.

Return ONLY a JSON object:
{"nodes":[{"id":"exp_1","label":"Next step"}],"edges":[{"id":"e1","source":"source_node","target":"exp_1","label":"optional"}]}

Use the id "source_node" for the existing node in every outgoing edge. New node IDs must be unique (exp_1, exp_2, ...).

Context of the existing graph:
${safeContext}`;

      const text = await chatCompletion(system, `Expand the node labeled: "${nodeLabel}"`);
      const data = sanitizeGraph(parseJsonLoose(text), true);
      if (data.nodes.length === 0) {
        throw new Error("The model returned no additional steps. Try a different model or instruction.");
      }
      res.json(data);
    } catch (err) {
      sendApiError(res, err, "Failed to expand node");
    }
  });

  app.post("/api/ai/diagram-code", async (req: Request, res: Response) => {
    try {
      const { prompt, useThinking = false } = req.body ?? {};
      requireText(prompt, "A non-empty prompt", 50_000);

      const system = `You are an expert software architect and Mermaid.js designer.
Translate the user's description into valid Mermaid syntax.

Return ONLY a JSON object:
{"mermaidCode":"graph TD\\n  A[Start] --> B[Next]","explanation":"One sentence about the structure"}

Rules:
- mermaidCode must be complete, valid Mermaid (no Markdown fences).
- Choose a sensible direction (TD or LR).
- Use subgraphs where they help organize the diagram.
- explanation is a brief note on the structure, not the code.`;

      const userPrompt = useThinking
        ? `${prompt}\n\nThink carefully about the structure before writing the final diagram.`
        : prompt;

      const text = await chatCompletion(system, userPrompt);
      const raw = parseJsonLoose(text);
      const mermaidCode =
        typeof raw?.mermaidCode === "string" ? raw.mermaidCode.trim() : "";
      if (!mermaidCode) {
        throw new Error("The model did not return Mermaid code. Try another model.");
      }
      res.json({
        mermaidCode,
        explanation:
          typeof raw?.explanation === "string" ? raw.explanation.trim() : "",
      });
    } catch (err) {
      sendApiError(res, err, "Failed to generate Mermaid diagram code");
    }
  });

  // --- Transcription --------------------------------------------------------

  app.post("/api/ai/transcribe", async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType } = req.body ?? {};
      if (typeof audioBase64 !== "string" || !audioBase64.trim()) {
        res.status(400).json({ error: "Audio data is required." });
        return;
      }
      if (typeof mimeType !== "string" || !mimeType.startsWith("audio/")) {
        res.status(400).json({ error: "A valid audio MIME type is required." });
        return;
      }

      const cfg = getProviderConfig();
      if (!cfg.baseUrl) {
        res.status(400).json({
          error:
            "AI provider is not configured. Open Settings > AI Provider and add an OpenAI-compatible endpoint.",
        });
        return;
      }
      if (!cfg.transcriptionModel) {
        res.status(400).json({
          error:
            "No transcription model is configured. Add one in Settings > AI Provider (for example whisper-1).",
        });
        return;
      }

      const audio = Buffer.from(audioBase64, "base64");
      const form = new FormData();
      form.append(
        "file",
        new Blob([audio], { type: mimeType }),
        `recording.${extensionForMime(mimeType)}`
      );
      form.append("model", cfg.transcriptionModel);
      form.append("response_format", "json");

      const response = await fetch(endpoint(cfg, "audio/transcriptions"), {
        method: "POST",
        headers: authHeaders(cfg),
        body: form,
        signal: AbortSignal.timeout(180_000),
      });
      const text = await response.text();
      if (!response.ok) {
        let payload: any = null;
        try {
          payload = text ? JSON.parse(text) : null;
        } catch {
          payload = null;
        }
        throw new Error(
          upstreamMessage(payload, `Transcription failed with status ${response.status}.`)
        );
      }

      let transcript = "";
      try {
        const payload = text ? JSON.parse(text) : null;
        if (typeof payload?.text === "string") transcript = payload.text;
      } catch {
        transcript = text;
      }
      res.json({ text: transcript.trim() });
    } catch (err) {
      sendApiError(res, err, "Failed to transcribe audio");
    }
  });

  // --- Image generation -----------------------------------------------------

  app.post("/api/ai/generate-image", async (req: Request, res: Response) => {
    try {
      const { prompt, aspectRatio = "1:1", size = "1K" } = req.body ?? {};
      requireText(prompt, "A non-empty image prompt", 10_000);
      if (typeof aspectRatio !== "string" || !ALLOWED_ASPECT_RATIOS.has(aspectRatio)) {
        res.status(400).json({ error: "Unsupported aspectRatio." });
        return;
      }
      if (typeof size !== "string" || !ALLOWED_IMAGE_SIZES.has(size)) {
        res.status(400).json({ error: "Unsupported image size." });
        return;
      }

      const cfg = getProviderConfig();
      if (!cfg.baseUrl || !cfg.imageModel) {
        res.status(400).json({
          error:
            "Image generation is not enabled. Set an image model in Settings > AI Provider (the endpoint must support /images/generations).",
        });
        return;
      }

      const result = await upstreamJson(
        cfg,
        "images/generations",
        {
          model: cfg.imageModel,
          prompt,
          n: 1,
          size: imageSizeFor(aspectRatio),
          response_format: "b64_json",
        },
        180_000
      );
      if (!result.ok) {
        throw new Error(
          upstreamMessage(result.payload, `Image provider returned status ${result.status}.`)
        );
      }
      const image = imageFromPayload(result.payload);
      if (!image) {
        throw new Error("The image provider returned no image data.");
      }
      res.json({ image });
    } catch (err) {
      sendApiError(res, err, "Failed to generate image");
    }
  });

  app.post("/api/ai/edit-image", async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType, prompt } = req.body ?? {};
      if (typeof imageBase64 !== "string" || !imageBase64.trim()) {
        res.status(400).json({ error: "Source image data is required." });
        return;
      }
      if (typeof mimeType !== "string" || !mimeType.startsWith("image/")) {
        res.status(400).json({ error: "A valid image MIME type is required." });
        return;
      }
      requireText(prompt, "A non-empty edit instruction", 10_000);

      const cfg = getProviderConfig();
      if (!cfg.baseUrl || !cfg.imageModel) {
        res.status(400).json({
          error:
            "Image editing is not enabled. Set an image model in Settings > AI Provider (the endpoint must support /images/edits).",
        });
        return;
      }

      const extension = mimeType.split("/")[1] || "png";
      const form = new FormData();
      form.append(
        "image",
        new Blob([Buffer.from(imageBase64, "base64")], { type: mimeType }),
        `source.${extension}`
      );
      form.append("prompt", prompt);
      form.append("model", cfg.imageModel);
      form.append("response_format", "b64_json");

      const response = await fetch(endpoint(cfg, "images/edits"), {
        method: "POST",
        headers: authHeaders(cfg),
        body: form,
        signal: AbortSignal.timeout(180_000),
      });
      const text = await response.text();
      let payload: any = null;
      try {
        payload = text ? JSON.parse(text) : null;
      } catch {
        payload = null;
      }
      if (!response.ok) {
        throw new Error(
          upstreamMessage(payload, `Image provider returned status ${response.status}.`)
        );
      }
      const image = imageFromPayload(payload);
      if (!image) {
        throw new Error("The image provider returned no image data.");
      }
      res.json({ image });
    } catch (err) {
      sendApiError(res, err, "Failed to edit image");
    }
  });

  // Return JSON 404 for unknown API paths
  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  // Frontend serving: Vite middleware in dev, built dist/ in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`FlowSpeak server running on http://${HOST}:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
