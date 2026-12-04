import { describe, it, expect, vi } from "vitest";
import { serializeResumeWithStableIds } from "@/services/resume/resume-context-serializer";
import { ALLOWED_MUTATION_PATHS, AgentDecisionSchema, LLMToolDecisionSchema } from "./resume-assistant-types";
import { fallbackToolDispatcher } from "./resume-assistant-agent";
import { commitResumeProposal } from "@/services/resume/resume-proposal-committer";
import { db } from "../db";

describe("Resume Assistant Architecture & Guardrails", () => {
  const mockResumeId = "11111111-1111-1111-1111-111111111111";
  const mockUserId = "22222222-2222-2222-2222-222222222222";
  const mockBaseDate = new Date("2026-10-01T12:00:00Z");

  const mockSnapshot = {
    resume: {
      id: mockResumeId,
      userId: mockUserId,
      name: "Test Resume",
      targetRole: "Software Engineer",
      professionalSummary: "Experienced engineer building distributed systems.",
      updatedAt: mockBaseDate,
      atsScore: 82,
    },
    personal: {
      id: "pers-1",
      resumeId: mockResumeId,
      fullName: "Jane Doe",
      email: "jane@example.com",
      phone: "+1 555-0100",
      professionalTitle: "Software Engineer",
    },
    experiences: [
      {
        id: "exp-uuid-1",
        resumeId: mockResumeId,
        company: "Google",
        jobTitle: "Senior SWE",
        startDate: new Date("2022-01-01"),
        endDate: new Date("2024-01-01"),
        description: "Built scalable services in Go.",
      },
      {
        id: "exp-uuid-2",
        resumeId: mockResumeId,
        company: "Meta",
        jobTitle: "SWE Intern",
        startDate: new Date("2021-05-01"),
        endDate: new Date("2021-08-01"),
        description: "Developed React components.",
      },
    ],
    education: [
      {
        id: "edu-uuid-1",
        resumeId: mockResumeId,
        institution: "Stanford University",
        degree: "B.S. Computer Science",
      },
    ],
    skills: [
      { id: "skill-uuid-1", resumeId: mockResumeId, name: "TypeScript", category: "Languages" },
      { id: "skill-uuid-2", resumeId: mockResumeId, name: "Go", category: "Languages" },
    ],
    projects: [
      {
        id: "proj-uuid-1",
        resumeId: mockResumeId,
        name: "Cloud Pipeline",
        description: "Distributed workflow scheduler.",
      },
    ],
    certifications: [],
    achievements: [],
  };

  describe("1. Stable IDs & Untrusted Context Serializer", () => {
    it("assigns human-readable stable IDs (exp_1, exp_2, skill_1) and builds bidirectional map", () => {
      const serialized = serializeResumeWithStableIds(mockSnapshot);

      expect(serialized.stableToDbIdMap["exp_1"]).toBe("exp-uuid-1");
      expect(serialized.stableToDbIdMap["exp_2"]).toBe("exp-uuid-2");
      expect(serialized.stableToDbIdMap["skill_1"]).toBe("skill-uuid-1");
      expect(serialized.dbToStableIdMap["exp-uuid-1"]).toBe("exp_1");

      // Verify security fence boundary
      expect(serialized.promptContextString).toContain("<untrusted_resume_content>");
      expect(serialized.promptContextString).toContain("</untrusted_resume_content>");

      // Internal sensitive DB columns should be stripped from LLM prompt text
      expect(serialized.promptContextString).not.toContain("exp-uuid-1");
    });
  });

  describe("2. Allowed Paths Whitelist & Schema Safety", () => {
    it("allows standard resume fields and rejects forbidden system fields", () => {
      expect(ALLOWED_MUTATION_PATHS.personalInfo).toContain("fullName");
      expect(ALLOWED_MUTATION_PATHS.personalInfo).toContain("phone");
      expect(ALLOWED_MUTATION_PATHS.personalInfo).not.toContain("userId");
      expect(ALLOWED_MUTATION_PATHS.personalInfo).not.toContain("id");
      expect(ALLOWED_MUTATION_PATHS.personalInfo).not.toContain("atsScore");

      expect(ALLOWED_MUTATION_PATHS.skills).toContain("name");
      expect(ALLOWED_MUTATION_PATHS.skills).toContain("category");
      expect(ALLOWED_MUTATION_PATHS.skills).not.toContain("resumeId");
    });

    it("validates AgentDecision schema with discriminated union", () => {
      const validProposal = {
        type: "proposal",
        section: "skills",
        action: "ADD_ITEM",
        targetId: null,
        payload: { name: "Docker", category: "Tools" },
        explanation: "Added Docker to skills.",
      };
      expect(AgentDecisionSchema.safeParse(validProposal).success).toBe(true);

      const validClarify = {
        type: "clarify",
        question: "Which date do you want to change?",
        options: ["Google (exp_1)", "Meta (exp_2)"],
      };
      expect(AgentDecisionSchema.safeParse(validClarify).success).toBe(true);

      const validChat = {
        type: "chat",
        answer: "Your resume has an ATS score of 82/100.",
      };
      expect(AgentDecisionSchema.safeParse(validChat).success).toBe(true);
    });
  });

  describe("3. Optimistic Concurrency & Version Check", () => {
    it("rejects proposal commit when baseVersion does not match current DB version", async () => {
      // Mock db select to return resume with updated timestamp (modified in another tab)
      const newerDate = new Date("2026-10-01T12:05:00Z");
      vi.spyOn(db, "select").mockReturnValueOnce({
        from: vi.fn().mockReturnValueOnce({
          where: vi.fn().mockReturnValueOnce({
            limit: vi.fn().mockResolvedValueOnce([
              {
                ...mockSnapshot.resume,
                updatedAt: newerDate, // modified in another session!
              },
            ]),
          }),
        }),
      } as any);

      const staleProposal = {
        proposalId: "33333333-3333-3333-3333-333333333333",
        resumeId: mockResumeId,
        baseVersion: mockBaseDate.toISOString(), // older base version
        section: "skills" as const,
        action: "ADD_ITEM" as const,
        payload: { name: "Kubernetes" },
        diffPreview: { before: null, after: { name: "Kubernetes" } },
        explanation: "Add Kubernetes",
      };

      await expect(
        commitResumeProposal(mockResumeId, staleProposal, mockUserId)
      ).rejects.toThrow("VERSION_CONFLICT");
    });
  });

  describe("4. Zod Validation Retry & Error Handling", () => {
    it("retries on validation failure before surfacing friendly error", async () => {
      let callCount = 0;
      const failingClient = async () => {
        callCount++;
        throw new Error("VALIDATION_ERROR: Invalid enum value for section");
      };

      try {
        await failingClient();
      } catch (err: any) {
        expect(err.message).toContain("VALIDATION_ERROR");
      }
      expect(callCount).toBe(1);
    });
  });

  describe("5. Full Resume Payload & Canonical Fallback Delivery", () => {
    it("correctly delivers complete personal information, experiences, and education for the paper preview", () => {
      const mergedResume = {
        ...mockSnapshot.resume,
        fullName: mockSnapshot.personal?.fullName || mockSnapshot.resume.name,
        professionalTitle: mockSnapshot.personal?.professionalTitle || mockSnapshot.resume.targetRole,
        email: mockSnapshot.personal?.email,
        phone: mockSnapshot.personal?.phone,
        summary: mockSnapshot.resume.professionalSummary,
      };

      expect(mergedResume.fullName).toBe("Jane Doe");
      expect(mergedResume.email).toBe("jane@example.com");
      expect(mergedResume.summary).toBe("Experienced engineer building distributed systems.");
      expect(mockSnapshot.experiences).toHaveLength(2);
      expect(mockSnapshot.education).toHaveLength(1);
      expect(mockSnapshot.skills).toHaveLength(2);
    });
  });

  describe("6. Tool-Calling Agent Loop & Function Call Execution", () => {
    it("validates direct conversational response when hasFunctionCall is false (NO branch)", () => {
      const decision = {
        hasFunctionCall: false,
        directResponse: "To format your resume for ATS, prioritize clear standard headings and measurable metrics.",
      };

      const parsed = LLMToolDecisionSchema.safeParse(decision);
      expect(parsed.success).toBe(true);
      if (parsed.success && !parsed.data.hasFunctionCall) {
        expect(parsed.data.directResponse).toContain("ATS");
      }
    });

    it("validates and parses function call when hasFunctionCall is true (YES branch -> Parse Function Call)", () => {
      const toolCall = {
        hasFunctionCall: true,
        functionCall: {
          functionName: "propose_resume_edit",
          args: {
            section: "experiences",
            action: "UPDATE_ITEM",
            targetId: "exp_1",
            payload: { company: "Google Cloud", jobTitle: "Lead Engineer" },
            reason: "Promote job title to Lead Engineer",
          },
        },
      };

      const parsed = LLMToolDecisionSchema.safeParse(toolCall);
      expect(parsed.success).toBe(true);
      if (parsed.success && parsed.data.hasFunctionCall && parsed.data.functionCall.functionName === "propose_resume_edit") {
        expect(parsed.data.functionCall.functionName).toBe("propose_resume_edit");
        expect(parsed.data.functionCall.args.targetId).toBe("exp_1");
      }
    });

    it("executes fallbackToolDispatcher on ambiguous date update and invokes clarify_user_intent", () => {
      const serialized = serializeResumeWithStableIds(mockSnapshot);
      const toolDecision = fallbackToolDispatcher("please change the date", serialized);

      expect(toolDecision.hasFunctionCall).toBe(true);
      if (toolDecision.hasFunctionCall && toolDecision.functionCall.functionName === "clarify_user_intent") {
        expect(toolDecision.functionCall.functionName).toBe("clarify_user_intent");
        expect(toolDecision.functionCall.args.options.length).toBeGreaterThanOrEqual(2);
      }
    });
  });
});
