import { chatLinkedInJson, parseJsonFromLlmContent } from "../linkedin-llm-chat";

export interface GenerateAiOptions {
  systemInstruction?: string;
  temperature?: number;
  responseMimeType?: string;
}

export const callGeminiJson = async <T>(
  prompt: string,
  options: GenerateAiOptions = {}
): Promise<T | null> => {
  const raw = await chatLinkedInJson({
    system:
      options.systemInstruction ||
      "You respond with valid JSON only. No markdown fences.",
    user: prompt,
    temperature: options.temperature ?? 0.4,
  });

  if (!raw) {
    console.warn(
      "⚠️ [LinkedIn AI] No LLM provider succeeded (OpenRouter, Gemini, Groq). Using fallback."
    );
    return null;
  }

  const parsed = parseJsonFromLlmContent<T>(raw);
  if (parsed) return parsed;

  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};