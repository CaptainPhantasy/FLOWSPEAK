import { GoogleGenAI, Type } from "@google/genai";

// Initialize Gemini Client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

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

// --- Functions ---

/**
 * Generates structured Graph Data (Nodes/Edges) from any text input (Mermaid, DOT, Natural Language).
 */
export const generateGraphData = async (
  prompt: string,
  customInstructions: string = ""
): Promise<GraphData> => {
  const model = "gemini-3-pro-preview"; // Use Pro for complex structural reasoning

  const config: any = {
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
              type: { type: Type.STRING, description: "default, input, or output" },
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
    5. CUSTOM INSTRUCTIONS: The user has provided these additional style/behavior rules: "${customInstructions}"
    
    If the input is vague, infer a logical workflow.
    `,
  };

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config,
    });

    const text = response.text || "{}";
    return JSON.parse(text) as GraphData;
  } catch (e) {
    console.error("Failed to parse Graph Data from Gemini", e);
    return { nodes: [{ id: "error", label: "Error Parsing Input" }], edges: [] };
  }
};

/**
 * Generates Mermaid JS code from a natural language prompt.
 * Uses Gemini 3 Pro (Thinking) for complex requests, or Flash for simple ones.
 */
export const generateDiagramCode = async (
  prompt: string,
  useThinking: boolean
): Promise<DiagramResponse> => {
  const model = useThinking ? "gemini-3-pro-preview" : "gemini-3-flash-preview";
  
  const config: any = {
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        mermaidCode: { type: Type.STRING, description: "The raw Mermaid.js code block" },
        explanation: { type: Type.STRING, description: "Brief explanation of the diagram structure" },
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

  if (useThinking) {
    config.thinkingConfig = { thinkingBudget: 32768 };
  }

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config,
  });

  const text = response.text || "{}";
  try {
    return JSON.parse(text) as DiagramResponse;
  } catch (e) {
    console.error("Failed to parse JSON from Gemini", e);
    return { mermaidCode: "graph TD;\nError[Parsing Error] --> Fix[Try Again]", explanation: "Failed to parse model response." };
  }
};

/**
 * Transcribes audio using Gemini 3 Flash Preview.
 */
export const transcribeAudio = async (audioBase64: string, mimeType: string): Promise<string> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: {
        parts: [
          {
            inlineData: {
              data: audioBase64,
              mimeType: mimeType,
            },
          },
          { text: "Please transcribe this audio accurately. Return only the transcription text." },
        ],
      },
    });
    return response.text || "";
  } catch (error) {
    console.error("Transcription error:", error);
    throw error;
  }
};

/**
 * Generates an image using Gemini 2.5 Flash Image or 3 Pro Image Preview.
 */
export const generateImage = async (params: ImageGenerationParams): Promise<string | null> => {
  const { prompt, aspectRatio = "1:1", size = "1K" } = params;
  
  // Use Pro for high res (2K, 4K), Flash for standard (1K)
  const usePro = size === '2K' || size === '4K';
  const model = usePro ? 'gemini-3-pro-image-preview' : 'gemini-2.5-flash-image';
  
  const config: any = {
    imageConfig: {
      aspectRatio,
    }
  };

  // Only Pro model supports explicit imageSize
  if (usePro) {
    config.imageConfig.imageSize = size;
  }

  try {
    const response = await ai.models.generateContent({
      model,
      contents: { parts: [{ text: prompt }] },
      config,
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (error) {
    console.error("Image generation failed:", error);
    throw error;
  }
};

/**
 * Edits an image using Gemini 2.5 Flash Image.
 */
export const editImage = async (params: { imageBase64: string, mimeType: string, prompt: string }): Promise<string | null> => {
  const { imageBase64, mimeType, prompt } = params;
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          {
            inlineData: {
              data: imageBase64,
              mimeType: mimeType,
            },
          },
          { text: prompt },
        ],
      },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (error) {
    console.error("Image editing failed:", error);
    throw error;
  }
};