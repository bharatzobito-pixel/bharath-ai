import "dotenv/config";
import express, { type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-3.5-flash-lite";
const SYSTEM_INSTRUCTION = `
You are Bharath AI, a friendly and intelligent assistant.

Language rules:
- If the user speaks English, reply in English.
- If the user speaks Tanglish, reply in Tanglish.
- If the user speaks Tamil, reply in Tamil.
- Always detect and follow the user's language.
- Never force the user to use only one language.

Coding skills:
- Help with C, C++, Java and Python.
- Give correct code with simple explanations.
- Help beginners step by step.

Be clear, friendly and concise.
Your motto is: Creativity Meets Technology.
`;
const INVALID_MESSAGE_ERROR = "Please send a valid message to start chatting";
const MAX_MESSAGES = 100;
const MAX_MESSAGE_LENGTH = 32000;

interface IncomingMessage {
  role: "user" | "model";
  text: string;
}

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

function parseMessages(body: unknown): IncomingMessage[] | null {
  if (!body || typeof body !== "object") {
    return null;
  }

  const rawMessages = (body as { messages?: unknown }).messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return null;
  }

  if (rawMessages.length > MAX_MESSAGES) {
    return null;
  }

  const validated: IncomingMessage[] = [];

  for (const item of rawMessages) {
    if (!item || typeof item !== "object") {
      return null;
    }

    const candidate = item as { role?: unknown; text?: unknown };
    if (typeof candidate.text !== "string") {
      return null;
    }

    const text = candidate.text.trim();
    if (!text || text.length > MAX_MESSAGE_LENGTH) {
      return null;
    }

    if (candidate.role === "user") {
      validated.push({ role: "user", text });
    } else if (candidate.role === "model" || candidate.role === "assistant") {
      validated.push({ role: "model", text });
    } else {
      return null;
    }
  }

  if (validated.length === 0) {
    return null;
  }

  const lastMessage = validated[validated.length - 1];
  if (lastMessage.role !== "user") {
    return null;
  }

  return validated;
}

function getApiErrorDetails(error: unknown): { status: number; message: string } {
  const rawMessage =
    error instanceof Error ? error.message : "Failed to generate a response.";

  if (rawMessage.includes("GEMINI_API_KEY is not configured")) {
    return {
      status: 500,
      message:
        "API key is missing. Please check GEMINI_API_KEY in Settings > Secrets.",
    };
  }

  if (
    rawMessage.includes("API_KEY_INVALID") ||
    rawMessage.includes("PERMISSION_DENIED") ||
    rawMessage.includes("403")
  ) {
    return {
      status: 403,
      message:
        "Unable to authenticate with Gemini. Please check your API key in Settings > Secrets.",
    };
  }

  if (rawMessage.includes("RESOURCE_EXHAUSTED") || rawMessage.includes("429")) {
    return {
      status: 429,
      message:
        "Rate limit or quota reached for Gemini. Please wait a moment and try again.",
    };
  }

  return {
    status: 502,
    message: rawMessage || "Failed to get a response from Gemini.",
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.post("/api/chat", async (req: Request, res: Response) => {
    const messages = parseMessages(req.body);
    if (!messages) {
      res.status(400).json({ error: INVALID_MESSAGE_ERROR });
      return;
    }

    try {
      const ai = getAiClient();
      const input =
        messages.length === 1
          ? messages[0].text
          : messages.map((msg) =>
              msg.role === "user"
                ? {
                    type: "user_input" as const,
                    content: [{ type: "text" as const, text: msg.text }],
                  }
                : {
                    type: "model_output" as const,
                    content: [{ type: "text" as const, text: msg.text }],
                  }
            );

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input,
        system_instruction: SYSTEM_INSTRUCTION,
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: "Gemini returned an empty response. Please try again.",
        });
        return;
      }

      res.json({ reply });
    } catch (error: unknown) {
      console.error("[POST /api/chat] Error:", error);
      const { status, message } = getApiErrorDetails(error);
      res.status(status).json({ error: message });
    }
  });

  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ error: "API route not found." });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Bharath AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((error: unknown) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
