import { describe, expect, it } from "vitest";
import { CanonicalResumeSchema } from "@/services/resume/canonical-resume";
import { evaluateQualitativeAts } from "./qualitative-ats";
import { scoreConfirmedResume } from "./four-level-scorer";

const canonical = CanonicalResumeSchema.parse({
  professional_summary: {
    raw_text: "Analytical engine designer with ten years of published notes on computation and applied mathematics for scientific laboratories, universities, and public research offices across Europe today and beyond with careful proofs included.",
    target_role: "Mathematician",
    technical_skills_mentioned: ["Algebra"],
    generic_statements: [],
  },
});

describe("qualitative ATS evaluation", () => {
  it("uses Gemini first and Groq only when Gemini fails", async () => {
    const calls: string[] = [];
    const result = await evaluateQualitativeAts(canonical, "fresher", {
      gemini: async () => {
        calls.push("gemini");
        throw new Error("gemini down");
      },
      groq: async () => {
        calls.push("groq");
        return { judgments: [{ id: "summary.background", pass: true, quote: "published notes" }] };
      },
    });
    expect(calls).toEqual(["gemini", "groq"]);
    expect(result.status).toBe("available");
    expect(result.judgments).toEqual([{ id: "summary.background", pass: true, quote: "published notes" }]);
  });

  it("drops both providers without changing the resume", async () => {
    const before = JSON.stringify(canonical);
    const result = await evaluateQualitativeAts(canonical, "fresher", {
      gemini: async () => {
        throw new Error("gemini down");
      },
      groq: async () => {
        throw new Error("groq down");
      },
    });
    expect(result).toEqual({ status: "unavailable", judgments: [] });
    expect(JSON.stringify(canonical)).toBe(before);
    const scored = scoreConfirmedResume(canonical, "fresher", result);
    expect(scored.aiEvaluation).toBe("unavailable");
    const retry = await evaluateQualitativeAts(canonical, "fresher", {
      gemini: async () => ({ judgments: [{ id: "summary.no_filler", pass: true, quote: "Analytical engine designer" }] }),
    });
    expect(retry.status).toBe("available");
    expect(JSON.stringify(canonical)).toBe(before);
  });
});
