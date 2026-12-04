import { z } from "zod";
import { callGeminiJSON, isGeminiConfigured } from "./gemini-client";
import { callGrokJSON, isGrokConfigured } from "./grok-client";

export type SupportedProvider = "gemini" | "grok" | "auto";

export function getActiveAIProvider(): "gemini" | "grok" | "none" {
  const envProvider = (process.env.AI_PROVIDER || "auto").toLowerCase() as SupportedProvider;

  if (envProvider === "gemini") {
    return isGeminiConfigured() ? "gemini" : "none";
  }
  if (envProvider === "grok") {
    return isGrokConfigured() ? "grok" : "none";
  }

  // "auto": prefer Gemini if configured, otherwise Grok, otherwise none
  if (isGeminiConfigured()) return "gemini";
  if (isGrokConfigured()) return "grok";
  return "none";
}

/**
 * Unified multi-model caller with automatic single-retry on Zod validation failure.
 */
export async function callUnifiedLLMJSON<T>(
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>,
  options?: {
    forceProvider?: "gemini" | "grok";
    enableRetry?: boolean;
  }
): Promise<T> {
  const provider = options?.forceProvider || getActiveAIProvider();
  const enableRetry = options?.enableRetry !== false;

  if (provider === "none") {
    throw new Error("NO_AI_PROVIDER_CONFIGURED");
  }

  const callModel = async (sys: string, user: string): Promise<T> => {
    if (provider === "gemini") {
      return await callGeminiJSON(sys, user, schema);
    } else {
      return await callGrokJSON(sys, user, schema);
    }
  };

  try {
    return await callModel(systemPrompt, userPrompt);
  } catch (error: any) {
    // If it's a Zod/validation error and retry is enabled, retry once with the error included
    const isValidationError =
      error instanceof z.ZodError ||
      (typeof error?.message === "string" &&
        (error.message.includes("VALIDATION_ERROR") || error.message.includes("ZodError")));

    if (enableRetry && isValidationError) {
      console.warn(`[UnifiedLLM] Validation failed on first attempt. Retrying with feedback. Error: ${error.message}`);
      const retryUserPrompt = `${userPrompt}\n\n[SYSTEM RECOVERY NOTE]: Your previous output failed schema validation with: ${error.message}. Please correct the JSON structure and return valid JSON matching the exact required schema.`;
      
      // Attempt 2 (no further retry)
      return await callModel(systemPrompt, retryUserPrompt);
    }

    throw error;
  }
}

