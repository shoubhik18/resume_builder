import { describe, expect, it } from "vitest";

import { generateSuggestion } from "./ai";
import { answerResumeQuestion } from "@/services/chat";

describe("ai suggestion service", () => {
  it("enhances passive content into action-oriented statements", async () => {
    const result = await generateSuggestion({
      content: "I was responsible for building backend APIs and helped with database migrations.",
      instruction: "Improve summary",
    });

    expect(result.original).toBe("I was responsible for building backend APIs and helped with database migrations.");
    expect(result.suggested.toLowerCase()).toContain("spearheaded building backend apis");
    expect(result.rationale).toBeDefined();
    expect(result.factualWarnings.length).toBeGreaterThan(0);
  });
});

describe("chat assistant service", () => {
  it("provides helpful ATS guidance and context references", async () => {
    const context = JSON.stringify({
      targetRole: "Full Stack Engineer",
      atsScore: 65,
      completionPercentage: 80,
      skills: ["React", "Node.js", "TypeScript"],
      experiences: [{ title: "Developer", company: "Acme", description: "Built web features" }],
    });

    const result = await answerResumeQuestion("Why is my ATS score low and how do I improve it?", context);

    expect(result.answer).toContain("ATS");
    expect(result.referencedFacts).toContain("Target Role: Full Stack Engineer");
    expect(result.referencedFacts).toContain("ATS Score: 65/100");
  });
});
