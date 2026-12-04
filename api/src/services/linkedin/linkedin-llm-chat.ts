import OpenAI from "openai";

import { env } from "@/config/env";
import { getGeminiPrimaryModel } from "@/services/ai/gemini-client";

export interface ChatLinkedInJsonOptions {
  system: string;
  user: string;
  temperature?: number;
}

function isPlaceholderKey(key: string): boolean {
  const k = key.toLowerCase();
  return !k || k.startsWith("your_") || k.includes("your_openrouter");
}

function isRateLimitError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  if (status === 429) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /429|rate.?limit|tpm_rate_limit/i.test(msg);
}

async function tryOpenRouter(opts: ChatLinkedInJsonOptions): Promise<string | null> {
  const rawKey = process.env.OPENROUTER_API_KEY || env.openrouterApiKey || "";
  const apiKey = rawKey.replace(/["']/g, "").trim();
  if (isPlaceholderKey(apiKey)) return null;

  const model = process.env.OPENROUTER_MODEL || env.openrouterModel || "google/gemini-2.0-flash-001";
  const client = new OpenAI({
    baseURL: "https://openrouter.ai/api/v1",
    apiKey,
    defaultHeaders: {
      "HTTP-Referer": env.frontendUrl,
      "X-Title": "GetHired LinkedIn",
    },
  });

  try {
    const response = await client.chat.completions.create({
      model,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.user },
      ],
      temperature: opts.temperature ?? 0.2,
      response_format: { type: "json_object" },
    });
    return response.choices[0]?.message?.content?.trim() || null;
  } catch (err) {
    if (isRateLimitError(err)) {
      console.warn("[LinkedIn LLM] OpenRouter rate-limited → trying Gemini");
    } else {
      console.warn("[LinkedIn LLM] OpenRouter failed:", err instanceof Error ? err.message : err);
    }
    return null;
  }
}

async function tryGeminiOpenAICompat(opts: ChatLinkedInJsonOptions): Promise<string | null> {
  const rawKey = env.geminiApiKey || process.env.GEMINI_API_KEY || process.env.AI_PROVIDER_API_KEY || "";
  const apiKey = rawKey.replace(/["']/g, "").trim();
  if (!apiKey) return null;

  const model = getGeminiPrimaryModel();
  const client = new OpenAI({
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    apiKey,
  });

  try {
    const response = await client.chat.completions.create({
      model,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.user },
      ],
      temperature: opts.temperature ?? 0.2,
      response_format: { type: "json_object" },
    });
    return response.choices[0]?.message?.content?.trim() || null;
  } catch (err) {
    console.warn("[LinkedIn LLM] Gemini failed → trying Groq:", err instanceof Error ? err.message : err);
    return null;
  }
}

async function tryGroq(opts: ChatLinkedInJsonOptions): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim() || env.groqApiKey?.trim();
  if (!apiKey) return null;

  const model = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: opts.temperature ?? 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
      }),
    });

    if (!response.ok) {
      console.warn(`[LinkedIn LLM] Groq HTTP ${response.status}`);
      return null;
    }

    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return data?.choices?.[0]?.message?.content?.trim() || null;
  } catch (err) {
    console.warn("[LinkedIn LLM] Groq failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** OpenRouter → Gemini → Groq; returns raw JSON string or null. */
export async function chatLinkedInJson(opts: ChatLinkedInJsonOptions): Promise<string | null> {
  const openrouter = await tryOpenRouter(opts);
  if (openrouter) return openrouter;

  const gemini = await tryGeminiOpenAICompat(opts);
  if (gemini) return gemini;

  return tryGroq(opts);
}

export function parseJsonFromLlmContent<T>(content: string): T | null {
  try {
    const cleaned = content.replace(/^```json/i, "").replace(/```$/g, "").trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    const jsonText = match ? match[0] : cleaned;
    return JSON.parse(jsonText) as T;
  } catch {
    return null;
  }
}