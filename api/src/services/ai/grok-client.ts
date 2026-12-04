import crypto from "crypto";
import { z } from "zod";

/**
 * In-memory response cache keyed by hash(systemPrompt + userPrompt)
 */
const responseCache = new Map<string, unknown>();
const MAX_CACHE_SIZE = 500;

function hashKey(systemPrompt: string, userPrompt: string): string {
  return crypto
    .createHash("sha256")
    .update(`${systemPrompt}:::${userPrompt}`)
    .digest("hex");
}

export function isGrokConfigured(): boolean {
  return Boolean(process.env.XAI_API_KEY && process.env.XAI_MODEL);
}

export function getGrokConfig(): { apiKey: string; model: string; baseURL: string } {
  const apiKey = process.env.XAI_API_KEY?.trim() || "";
  const model = process.env.XAI_MODEL?.trim() || "";
  const baseURL = (process.env.XAI_BASE_URL?.trim() || "https://api.x.ai/v1").replace(/\/+$/, "");

  if (!apiKey) {
    throw new Error("XAI_API_KEY_NOT_CONFIGURED");
  }
  if (!model) {
    throw new Error("XAI_MODEL_NOT_CONFIGURED");
  }

  return { apiKey, model, baseURL };
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
    type?: string;
    code?: string;
  };
}

/**
 * Attempts to repair slightly malformed JSON from LLM output
 */
function cleanJsonString(content: string): string {
  let cleaned = content.trim();
  // Strip markdown code block wrappers if present (e.g. ```json ... ```)
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "");
    cleaned = cleaned.replace(/\s*```$/, "");
    cleaned = cleaned.trim();
  }
  return cleaned;
}

/**
 * Calls xAI Grok with system and user prompt, expecting JSON matching zodSchema.
 * Features:
 * - temperature: 0
 * - 60-120s timeout (90s default)
 * - Exponential backoff retry on timeout, 429, 5xx (max 2 retries)
 * - 1 retry on invalid JSON
 * - In-memory cache keyed by SHA-256 hash
 * - Safe logging (never logs API key or full text)
 */
export async function callGrokJSON<T>(
  systemPrompt: string,
  userPrompt: string,
  zodSchema: z.ZodType<T>,
  options: { timeoutMs?: number; skipCache?: boolean } = {}
): Promise<T> {
  const { apiKey, model, baseURL } = getGrokConfig();
  const timeoutMs = options.timeoutMs ?? 90000;
  const cacheKey = hashKey(systemPrompt, userPrompt);

  if (!options.skipCache && responseCache.has(cacheKey)) {
    const cached = responseCache.get(cacheKey);
    const parsed = zodSchema.safeParse(cached);
    if (parsed.success) {
      console.log(`[GrokClient] Cache hit for hash=${cacheKey.slice(0, 12)}...`);
      return parsed.data;
    }
  }

  const endpoint = `${baseURL}/chat/completions`;

  async function executeRequest(jsonFixAttemptPrompt?: string): Promise<string> {
    const messages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];

    if (jsonFixAttemptPrompt) {
      messages.push({
        role: "assistant",
        content: "I produced an invalid JSON response.",
      });
      messages.push({
        role: "user",
        content: jsonFixAttemptPrompt,
      });
    }

    const payload = {
      model,
      messages,
      temperature: 0,
      response_format: { type: "json_object" },
    };

    let lastError: Error | null = null;
    const maxRetries = 2;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (response.ok) {
          const data = (await response.json()) as ChatCompletionResponse;
          const content = data.choices?.[0]?.message?.content;
          if (!content) {
            throw new Error("EMPTY_GROK_RESPONSE");
          }
          return content;
        }

        // Handle retryable status codes
        const status = response.status;
        const errorText = await response.text().catch(() => "");
        const isRetryable = status === 429 || (status >= 500 && status <= 599);

        if (isRetryable && attempt < maxRetries) {
          const delayMs = Math.pow(2, attempt) * 1500;
          console.warn(`[GrokClient] HTTP ${status}. Retrying in ${delayMs}ms (attempt ${attempt + 1}/${maxRetries})...`);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          continue;
        }

        throw new Error(`GROK_API_ERROR_HTTP_${status}: ${errorText.slice(0, 200)}`);
      } catch (err: any) {
        lastError = err;
        const isAbort = err?.name === "AbortError" || err?.message?.includes("aborted");
        if ((isAbort || err?.code === "ETIMEDOUT") && attempt < maxRetries) {
          const delayMs = Math.pow(2, attempt) * 2000;
          console.warn(`[GrokClient] Request timeout. Retrying in ${delayMs}ms (attempt ${attempt + 1}/${maxRetries})...`);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          continue;
        }

        if (attempt >= maxRetries) {
          break;
        }
      }
    }

    throw lastError || new Error("GROK_CALL_FAILED");
  }

  // First attempt
  let rawContent = await executeRequest();
  let cleaned = cleanJsonString(rawContent);

  try {
    const json = JSON.parse(cleaned);
    const parsed = zodSchema.safeParse(json);
    if (parsed.success) {
      if (responseCache.size >= MAX_CACHE_SIZE) {
        const firstKey = responseCache.keys().next().value;
        if (firstKey) responseCache.delete(firstKey);
      }
      responseCache.set(cacheKey, parsed.data);
      return parsed.data;
    }

    // Invalid JSON schema - try 1 fix retry
    console.warn("[GrokClient] Zod validation failed. Attempting 1 retry with schema correction prompt...");
    const schemaErrorSummary = parsed.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");

    rawContent = await executeRequest(
      `Your previous JSON response failed schema validation with these errors: [${schemaErrorSummary}]. Please output strictly valid JSON matching the exact schema without extra keys or missing required fields.`
    );
    cleaned = cleanJsonString(rawContent);
    const retryJson = JSON.parse(cleaned);
    const retryParsed = zodSchema.parse(retryJson);

    responseCache.set(cacheKey, retryParsed);
    return retryParsed;
  } catch (parseError: any) {
    // If initial JSON.parse failed, try 1 repair retry
    console.warn("[GrokClient] JSON parse failed. Retrying with syntax correction prompt...");
    try {
      rawContent = await executeRequest(
        "Your previous output was not valid JSON syntax. Please output ONLY valid, strictly well-formed JSON object without markdown or commentary."
      );
      cleaned = cleanJsonString(rawContent);
      const retryJson = JSON.parse(cleaned);
      const retryParsed = zodSchema.parse(retryJson);

      responseCache.set(cacheKey, retryParsed);
      return retryParsed;
    } catch (finalErr: any) {
      console.error("[GrokClient] Failed to obtain valid JSON from Grok after retry.");
      throw new Error(`GROK_INVALID_JSON: ${finalErr.message || "Could not parse JSON"}`);
    }
  }
}
