import { z } from "zod";
import { logAiPromptExchange, logAiResponseExchange } from "./ai-prompt-log";

/** Code-owned Gemini cascade — do not read AI_PROVIDER_MODEL. */
export const GEMINI_MODEL_CASCADE = [
  "gemini-3.6-flash",
  "gemini-3.8-flash",
  "gemini-3-flash-preview",
] as const;

export type GeminiModelId = (typeof GEMINI_MODEL_CASCADE)[number];

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY || process.env.AI_PROVIDER_API_KEY);
}

export function getGeminiApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || process.env.AI_PROVIDER_API_KEY || undefined;
}

/** Primary model for non-JSON chat/rewrite helpers that call Gemini once. */
export function getGeminiPrimaryModel(): GeminiModelId {
  return GEMINI_MODEL_CASCADE[0];
}

function isRetryableGeminiFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return (
    /GEMINI_API_ERROR_(404|429|500|502|503|504)/.test(msg) ||
    /GEMINI_NO_CANDIDATE_OUTPUT/.test(msg) ||
    /fetch failed|ECONNRESET|ETIMEDOUT|AbortError/i.test(msg)
  );
}

const GEMINI_REQUEST_TIMEOUT_MS = 28_000;

function isCapacityGeminiFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return /GEMINI_API_ERROR_(429|503)/.test(msg);
}

async function callGeminiJSONWithModel<T>(
  model: string,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>,
  phase?: string
): Promise<T> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const prompt = `${systemPrompt}\n\nUser Request:\n${userPrompt}`;

  logAiPromptExchange({
    provider: "gemini",
    model,
    phase,
    systemPrompt,
    userPrompt,
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      }),
    });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error(`GEMINI_API_ERROR_504: model=${model} timed out after ${GEMINI_REQUEST_TIMEOUT_MS}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`GEMINI_API_ERROR_${response.status}: ${errorText.slice(0, 300)}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("GEMINI_NO_CANDIDATE_OUTPUT");
  }

  logAiResponseExchange({ provider: "gemini", model, phase, rawText });

  let cleaned = rawText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }

  const parsed = JSON.parse(cleaned);
  const validated = schema.safeParse(parsed);
  if (!validated.success) {
    throw new Error(`GEMINI_VALIDATION_ERROR: ${JSON.stringify(validated.error.issues.slice(0, 5))}`);
  }

  return validated.data;
}

/**
 * Tries gemini-3.6-flash → gemini-3.8-flash → gemini-3-flash-preview on retryable failures.
 * Validation errors are not retried (bad shape, not capacity).
 */
export async function callGeminiJSON<T>(
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>,
  options?: { phase?: string }
): Promise<T> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY_NOT_CONFIGURED");
  }

  let lastError: unknown;
  let capacityFailures = 0;
  for (const model of GEMINI_MODEL_CASCADE) {
    try {
      return await callGeminiJSONWithModel(
        model,
        apiKey,
        systemPrompt,
        userPrompt,
        schema,
        options?.phase
      );
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!isRetryableGeminiFailure(err)) {
        throw err;
      }
      // Capacity spikes (429/503): try one alternate model, then bail to Groq/fallback faster
      if (isCapacityGeminiFailure(err)) {
        capacityFailures += 1;
        console.warn(
          `[GeminiClient] model=${model} capacity error (${msg.slice(0, 160)}); ` +
            (capacityFailures >= 2 ? "stopping Gemini cascade early." : "trying one more…")
        );
        if (capacityFailures >= 2) break;
        continue;
      }
      console.warn(`[GeminiClient] model=${model} failed (${msg.slice(0, 160)}); trying next…`);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`GEMINI_ALL_MODELS_FAILED: ${String(lastError)}`);
}
