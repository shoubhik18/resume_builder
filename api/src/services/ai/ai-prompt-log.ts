/**
 * Logs what we send to / get back from AI providers so parse failures are diagnosable.
 * Gate full prompt/response head/tail logging behind env RESUME_AI_LOG_FULL=true.
 * Default OFF in every environment, and force OFF in production even if set,
 * unless RESUME_AI_LOG_FULL_ALLOW_PROD=true is also set.
 * When off, logs strictly metadata (model, char counts, duration, request id), never resume text.
 */

function isFullLoggingEnabled(): boolean {
  const isProd = process.env.NODE_ENV === "production";
  const allowProd = process.env.RESUME_AI_LOG_FULL_ALLOW_PROD === "true" || process.env.RESUME_AI_LOG_FULL_ALLOW_PROD === "1";
  if (isProd && !allowProd) {
    return false;
  }
  return process.env.RESUME_AI_LOG_FULL === "true" || process.env.RESUME_AI_LOG_FULL === "1";
}

export function logAiPromptExchange(input: {
  provider: string;
  model: string;
  phase?: string;
  systemPrompt: string;
  userPrompt: string;
  requestId?: string;
  durationMs?: number;
}): void {
  const phase = input.phase ? ` phase=${input.phase}` : "";
  const reqId = input.requestId ? ` reqId=${input.requestId}` : "";
  const dur = typeof input.durationMs === "number" ? ` durationMs=${input.durationMs}` : "";
  const full = isFullLoggingEnabled();

  console.log(
    `[AI_PROMPT] provider=${input.provider} model=${input.model}${phase}${reqId}${dur} systemChars=${input.systemPrompt.length} userChars=${input.userPrompt.length}`
  );

  if (!full) {
    return;
  }

  console.log(`[AI_PROMPT_SYSTEM_BEGIN]\n${input.systemPrompt}\n[AI_PROMPT_SYSTEM_END]`);
  console.log(`[AI_PROMPT_USER_BEGIN]\n${input.userPrompt}\n[AI_PROMPT_USER_END]`);
}

export function logAiResponseExchange(input: {
  provider: string;
  model: string;
  phase?: string;
  rawText: string;
  requestId?: string;
  durationMs?: number;
}): void {
  const phase = input.phase ? ` phase=${input.phase}` : "";
  const reqId = input.requestId ? ` reqId=${input.requestId}` : "";
  const dur = typeof input.durationMs === "number" ? ` durationMs=${input.durationMs}` : "";
  const full = isFullLoggingEnabled();

  console.log(
    `[AI_RESPONSE] provider=${input.provider} model=${input.model}${phase}${reqId}${dur} chars=${input.rawText.length}`
  );

  if (!full) {
    return;
  }

  console.log(`[AI_RESPONSE_BODY_BEGIN]\n${input.rawText}\n[AI_RESPONSE_BODY_END]`);
}
