import { z } from "zod";
import { logAiPromptExchange, logAiResponseExchange } from "./ai-prompt-log";

export function isGroqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

export async function callGroqJSON<T>(
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>,
  options?: { phase?: string }
): Promise<T> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new Error("GROQ_API_KEY_NOT_CONFIGURED");

  // llama-3.3-70b-versatile was shut down for free/developer tiers (2026-08-16).
  const model = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
  logAiPromptExchange({
    provider: "groq",
    model,
    phase: options?.phase,
    systemPrompt,
    userPrompt,
  });
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`GROQ_API_ERROR_${response.status}: ${errorText.slice(0, 300)}`);
  }

  const data = await response.json();
  const rawText = data?.choices?.[0]?.message?.content;
  if (!rawText || typeof rawText !== "string") throw new Error("GROQ_NO_OUTPUT");

  logAiResponseExchange({ provider: "groq", model, phase: options?.phase, rawText });

  let cleaned = rawText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }
  const parsed = JSON.parse(cleaned);
  const validated = schema.safeParse(parsed);
  if (!validated.success) {
    throw new Error(
      `GROQ_VALIDATION_ERROR: ${JSON.stringify(validated.error.issues.slice(0, 5))}`
    );
  }
  return validated.data;
}
