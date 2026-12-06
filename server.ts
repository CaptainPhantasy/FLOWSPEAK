import dotenv from "dotenv";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config({ path: ".env.local" });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

const ALLOWED_ASPECT_RATIOS = new Set(["1:1", "3:4", "4:3", "9:16", "16:9"]);
const ALLOWED_IMAGE_SIZES = new Set(["1K", "2K", "4K"]);

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "PLACEHOLDER_API_KEY") {
    const err = new Error(
      "Gemini API key is not configured. Please check Settings > Secrets."
    ) as Error & { status?: number };
    err.status = 500;
    throw err;
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    cachedApiKey = apiKey;
  }

  return cachedClient;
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

function parseJsonResponse<T>(rawText: string | undefined, fallbackLabel: string): T {
  const text = (rawText ?? "").trim();
  if (!text) {
    throw new Error(`Empty response received for ${fallbackLabel}.`);
  }
  return JSON.parse(text) as T;
}

async function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "20mb" }));

  // 1. Generate structured Graph Data (Nodes/Edges)
  app.post("/api/gemini/graph", async (req: Request, res: Response) => {
    try {
      const { prompt, customInstructions = "" } = req.body ?? {};
      if (typeof prompt !== "string" || !prompt.trim()) {
        res.status(400).json({ error: "A non-empty prompt string is required." });
        return;
      }
      if (prompt.length > 50_000) {
        res.status(400).json({ error: "Prompt exceeds maximum allowed length." });
        return;
      }
      const safeInstructions =
        typeof customInstructions === "string"
          ? customInstructions.slice(0, 10_000)
          : "";

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              nodes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    label: { type: Type.STRING },
                    type: {
                      type: Type.STRING,
                      description: "default, input, or output",
                    },
                  },
                  required: ["id", "label"],
                },
              },
              edges: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    source: { type: Type.STRING },
                    target: { type: Type.STRING },
                    label: { type: Type.STRING },
                  },
                  required: ["id", "source", "target"],
                },
              },
            },
            required: ["nodes", "edges"],
          },
          systemInstruction: `You are an expert Diagram Engineer and Graph Data Converter.
Your task is to analyze the user's input (which may be Natural Language, Mermaid Code, Graphviz DOT, or any procedural text) and convert it into a structured Node/Edge list for a visual graph engine.

Rules:
1. EXTRACT: Identify the key steps (Nodes) and connections (Edges).
2. NORMALIZE: Ensure IDs are unique strings (e.g., 'n1', 'n2').
3. LABELS: Keep labels concise but descriptive.
4. ACCURACY: If the user provides code (Mermaid/DOT), represent it EXACTLY structurally.
5. CUSTOM INSTRUCTIONS: The user has provided these additional style/behavior rules: "${safeInstructions}"

If the input is vague, infer a logical workflow.`,
        },
      });

      const data = parseJsonResponse(response.text, "graph data");
      res.json(data);
    } catch (err) {
      sendApiError(res, err, "Failed to generate graph data");
    }
  });

  // 2. Expand a specific node into logical next steps/sub-steps
  app.post("/api/gemini/expand", async (req: Request, res: Response) => {
    try {
      const { nodeLabel, existingGraphContext = "" } = req.body ?? {};
      if (typeof nodeLabel !== "string" || !nodeLabel.trim()) {
        res.status(400).json({ error: "A non-empty nodeLabel string is required." });
        return;
      }
      if (nodeLabel.length > 2_000) {
        res.status(400).json({ error: "Node label exceeds maximum allowed length." });
        return;
      }
      const safeContext =
        typeof existingGraphContext === "string"
          ? existingGraphContext.slice(0, 50_000)
          : "";

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: `Expand the node labeled: "${nodeLabel}"`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              nodes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    label: { type: Type.STRING },
                    type: { type: Type.STRING },
                  },
                  required: ["id", "label"],
                },
              },
              edges: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    source: { type: Type.STRING },
                    target: { type: Type.STRING },
                    label: { type: Type.STRING },
                  },
                  required: ["id", "source", "target"],
                },
              },
            },
            required: ["nodes", "edges"],
          },
          systemInstruction: `You are an expert Process Architect.
The user wants to expand a specific step in a workflow: "${nodeLabel}".
Generate 2 to 4 logical NEXT steps or SUB-STEPS that follow this node.
Return ONLY the NEW nodes and the edges connecting the original node (use ID 'source_node') to these new nodes.
Ensure new node IDs are unique (e.g., 'exp_1', 'exp_2').

Context of the existing graph:
${safeContext}`,
        },
      });

      const data = parseJsonResponse(response.text, "node expansion");
      res.json(data);
    } catch (err) {
      sendApiError(res, err, "Failed to expand node");
    }
  });

  // 3. Generate Mermaid JS diagram code
  app.post("/api/gemini/diagram-code", async (req: Request, res: Response) => {
    try {
      const { prompt, useThinking = false } = req.body ?? {};
      if (typeof prompt !== "string" || !prompt.trim()) {
        res.status(400).json({ error: "A non-empty prompt string is required." });
        return;
      }
      if (prompt.length > 50_000) {
        res.status(400).json({ error: "Prompt exceeds maximum allowed length." });
        return;
      }

      const thinking = Boolean(useThinking);
      const model = thinking ? "gemini-3-pro-preview" : "gemini-3-flash-preview";

      const config: {
        responseMimeType: string;
        responseSchema: Record<string, unknown>;
        systemInstruction: string;
        thinkingConfig?: { thinkingBudget: number };
      } = {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            mermaidCode: {
              type: Type.STRING,
              description: "The raw Mermaid.js code block",
            },
            explanation: {
              type: Type.STRING,
              description: "Brief explanation of the diagram structure",
            },
          },
          required: ["mermaidCode", "explanation"],
        },
        systemInstruction: `You are an expert software architect and diagram designer.
Your goal is to translate user descriptions into valid Mermaid.js syntax.
- Return ONLY valid Mermaid code.
- Ensure direction (TD, LR) makes sense for the content.
- Use subgraphs where appropriate for organization.
- Style the nodes to be readable.`,
      };

      if (thinking) {
        config.thinkingConfig = { thinkingBudget: 32768 };
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config,
      });

      const data = parseJsonResponse(response.text, "diagram code");
      res.json(data);
    } catch (err) {
      sendApiError(res, err, "Failed to generate Mermaid diagram code");
    }
  });

  // 4. Transcribe audio recording
  app.post("/api/gemini/transcribe", async (req: Request, res: Response) => {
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

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: {
          parts: [
            {
              inlineData: {
                data: audioBase64,
                mimeType,
              },
            },
            {
              text: "Please transcribe this audio accurately. Return only the transcription text.",
            },
          ],
        },
      });

      res.json({ text: response.text || "" });
    } catch (err) {
      sendApiError(res, err, "Failed to transcribe audio");
    }
  });

  // 5. Generate image
  app.post("/api/gemini/generate-image", async (req: Request, res: Response) => {
    try {
      const { prompt, aspectRatio = "1:1", size = "1K" } = req.body ?? {};
      if (typeof prompt !== "string" || !prompt.trim()) {
        res.status(400).json({ error: "A non-empty image prompt is required." });
        return;
      }
      if (prompt.length > 10_000) {
        res.status(400).json({ error: "Prompt exceeds maximum allowed length." });
        return;
      }
      if (typeof aspectRatio !== "string" || !ALLOWED_ASPECT_RATIOS.has(aspectRatio)) {
        res.status(400).json({ error: "Unsupported aspectRatio." });
        return;
      }
      if (typeof size !== "string" || !ALLOWED_IMAGE_SIZES.has(size)) {
        res.status(400).json({ error: "Unsupported image size." });
        return;
      }

      const usePro = size === "2K" || size === "4K";
      const model = usePro ? "gemini-3-pro-image-preview" : "gemini-2.5-flash-image";
      const imageConfig: { aspectRatio: string; imageSize?: string } = { aspectRatio };
      if (usePro) {
        imageConfig.imageSize = size;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model,
        contents: { parts: [{ text: prompt }] },
        config: { imageConfig },
      });

      let image: string | null = null;
      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          image = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
          break;
        }
      }

      res.json({ image });
    } catch (err) {
      sendApiError(res, err, "Failed to generate image");
    }
  });

  // 6. Edit image
  app.post("/api/gemini/edit-image", async (req: Request, res: Response) => {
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
      if (typeof prompt !== "string" || !prompt.trim()) {
        res.status(400).json({ error: "A non-empty edit instruction is required." });
        return;
      }
      if (prompt.length > 10_000) {
        res.status(400).json({ error: "Prompt exceeds maximum allowed length." });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-image",
        contents: {
          parts: [
            {
              inlineData: {
                data: imageBase64,
                mimeType,
              },
            },
            { text: prompt },
          ],
        },
      });

      let image: string | null = null;
      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          image = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
          break;
        }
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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`FlowSpeak server running on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
