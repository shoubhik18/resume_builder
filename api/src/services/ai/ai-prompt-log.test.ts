import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { logAiPromptExchange, logAiResponseExchange } from "./ai-prompt-log";

describe("AI PII Logging Guards", () => {
  const originalEnv = { ...process.env };
  let loggedMessages: string[] = [];
  let consoleSpy: any;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.RESUME_AI_LOG_FULL;
    delete process.env.RESUME_AI_LOG_FULL_ALLOW_PROD;
    delete process.env.NODE_ENV;
    loggedMessages = [];
    consoleSpy = vi.spyOn(console, "log").mockImplementation((...args) => {
      loggedMessages.push(args.join(" "));
    });
  });

  afterEach(() => {
    consoleSpy.mockRestore();
    process.env = originalEnv;
  });

  it("does not log prompt or response text by default (metadata only)", () => {
    const sensitiveResumeText = "John Doe - Highly confidential resume details - SSN 000-11-2222";
    const sensitiveAiReply = "Candidate has strong leadership in healthcare systems.";

    logAiPromptExchange({
      provider: "google",
      model: "gemini-2.5-pro",
      systemPrompt: "You are a resume parser.",
      userPrompt: sensitiveResumeText,
    });

    logAiResponseExchange({
      provider: "google",
      model: "gemini-2.5-pro",
      rawText: sensitiveAiReply,
    });

    const fullLogOutput = loggedMessages.join("\n");
    expect(fullLogOutput).not.toContain(sensitiveResumeText);
    expect(fullLogOutput).not.toContain(sensitiveAiReply);
    expect(fullLogOutput).toContain("[AI_PROMPT] provider=google model=gemini-2.5-pro");
    expect(fullLogOutput).toContain("[AI_RESPONSE] provider=google model=gemini-2.5-pro");
  });

  it("forces logging OFF in production even if RESUME_AI_LOG_FULL=true unless ALLOW_PROD is set", () => {
    process.env.NODE_ENV = "production";
    process.env.RESUME_AI_LOG_FULL = "true";

    const sensitivePrompt = "Confidential prompt in production";
    logAiPromptExchange({
      provider: "google",
      model: "gemini-2.5-pro",
      systemPrompt: "System",
      userPrompt: sensitivePrompt,
    });

    expect(loggedMessages.join("\n")).not.toContain(sensitivePrompt);

    // Now enable ALLOW_PROD
    process.env.RESUME_AI_LOG_FULL_ALLOW_PROD = "true";
    logAiPromptExchange({
      provider: "google",
      model: "gemini-2.5-pro",
      systemPrompt: "System",
      userPrompt: sensitivePrompt,
    });

    expect(loggedMessages.join("\n")).toContain(sensitivePrompt);
  });
});
