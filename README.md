# FlowSpeak

An AI workflow and architecture studio: describe a process by voice or text, get a
structured diagram, refine it on the canvas or in Mermaid, and export it.

FlowSpeak is a small React + Vite app with an Express proxy. It works with **any
OpenAI-compatible API** — OpenAI, OpenRouter, z.ai, vLLM, llama.cpp, Ollama, LM Studio,
or your own gateway — instead of a single vendor SDK.

## Run locally

**Prerequisites:** Node.js 20+ (or Bun).

```bash
npm install
npm run dev
```

Open http://localhost:3000. On first run FlowSpeak asks for your AI provider: base URL,
API key, and model names. You can change it later in **Settings → AI Provider**.

### Provider settings

| Field | What to enter |
|---|---|
| Base URL | Full API base path, e.g. `https://api.openai.com/v1`, `http://127.0.0.1:11434/v1` |
| API key | Sent as `Authorization: Bearer …`. Optional for local endpoints that need none |
| Chat model | Used for diagram generation, node expansion, and Mermaid output |
| Transcription model | Used by the voice recorder via `/audio/transcriptions` (e.g. `whisper-1`) |
| Image model | Optional; enables image generation/editing via `/images/generations` and `/images/edits` |

Settings are stored server-side in `.flowspeak/provider.json` (mode 600, git-ignored).
The browser never receives the key back.

### Environment variables

You can configure the provider without the setup screen. Settings saved in the app take
precedence over environment variables.

```bash
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_API_KEY=sk-...
OPENAI_CHAT_MODEL=gpt-4o-mini
OPENAI_TRANSCRIBE_MODEL=whisper-1
OPENAI_IMAGE_MODEL=          # optional
```

Put these in `.env.local` or the process environment. `.env.example` lists them.

## What the server calls

All AI traffic goes through the local Express server, which forwards it to the configured
provider:

| FlowSpeak route | Upstream call |
|---|---|
| `POST /api/ai/graph`, `/expand`, `/diagram-code` | `POST {baseUrl}/chat/completions` (JSON output) |
| `POST /api/ai/transcribe` | `POST {baseUrl}/audio/transcriptions` (multipart) |
| `POST /api/ai/generate-image` | `POST {baseUrl}/images/generations` |
| `POST /api/ai/edit-image` | `POST {baseUrl}/images/edits` (multipart) |
| `GET/POST /api/ai/config`, `POST /api/ai/config/test` | Local settings + `GET {baseUrl}/models` |

JSON-mode is requested first; if a provider rejects `response_format`, the server retries
without it and parses the JSON from the reply. Features your provider does not serve
(images, transcription) return a clear message instead of failing silently.

## Production

```bash
npm run build
NODE_ENV=production npm start
```

The server also accepts `PORT` and `HOST` (default `0.0.0.0`). It is intended to run on
your own machine or a trusted network.
