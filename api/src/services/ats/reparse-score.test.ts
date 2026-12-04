import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { CanonicalResumeSchema } from "@/services/resume/canonical-resume";
import { awaitingConfirmation, scoreIfConfirmed, UNAVAILABLE_QUALITATIVE } from "./four-level-scorer";
import {
  commitParsedResume,
  REPARSE_RESUME_FIELDS,
  reparseScoreTransition,
  restoredResumeFields,
  shouldArchiveBeforeReparse,
} from "./reparse-score";

describe("re-parse archival", () => {
  const confirmedAt = new Date("2026-01-15T00:00:00.000Z");

  it("archives an unscored resume that has content and still clears the live score", () => {
    const snapshot = {
      resume: {
        professionalSummary: "Built billing services for a small team.",
        targetRole: null,
        canonicalResume: null,
        atsScore: null,
        experienceLevel: null,
      },
      experiences: [],
      education: [],
      skills: [],
      projects: [],
      certifications: [],
      achievements: [],
    };
    expect(shouldArchiveBeforeReparse(snapshot)).toBe(true);
    const transition = reparseScoreTransition({
      atsScore: null,
      experienceLevel: null,
      experienceLevelConfirmedAt: null,
    });
    expect(transition.previous.atsScore).toBeNull();
    expect(transition.live).toEqual({
      atsScore: null,
      experienceLevel: null,
      experienceLevelConfirmedAt: null,
      scoreStatus: "awaiting_confirmation",
    });
  });

  it("archives a scored resume without using the old score as the new score", () => {
    const snapshot = {
      resume: {
        professionalSummary: null,
        atsScore: 82,
        experienceLevel: "senior",
      },
    };
    expect(shouldArchiveBeforeReparse(snapshot)).toBe(true);
    const transition = reparseScoreTransition({
      atsScore: 82,
      experienceLevel: "senior",
      experienceLevelConfirmedAt: confirmedAt,
    });
    expect(transition.previous).toEqual({
      atsScore: 82,
      experienceLevel: "senior",
      experienceLevelConfirmedAt: confirmedAt.toISOString(),
    });
    expect(transition.live.atsScore).toBeNull();
    expect(transition.live.atsScore).not.toBe(transition.previous.atsScore);
  });

  it("skips the snapshot for a completely empty resume", () => {
    expect(shouldArchiveBeforeReparse({
      resume: {
        professionalSummary: null,
        targetRole: null,
        customSections: [],
        unmatchedText: [],
        detectedOrder: [],
        canonicalResume: { parser_metadata: { parser: "grok" } },
        atsScore: null,
        experienceLevel: null,
      },
      personal: { resumeId: "resume-1", fullName: null, email: null },
      experiences: [],
      education: [],
      skills: [],
      projects: [],
      certifications: [],
      achievements: [],
    })).toBe(false);
  });

  it("confirms a new score without replacing the archived score", () => {
    const canonical = CanonicalResumeSchema.parse({
      professional_experience: [{
        job_title: "Engineer",
        company: "Ada Labs",
        dates: "Jan 2024 - Dec 2025",
        responsibilities: [],
        technologies: [],
        projects: [],
        achievements: [],
        measurable_results: [],
      }],
    });
    const transition = reparseScoreTransition({
      atsScore: 82,
      experienceLevel: "senior",
      experienceLevelConfirmedAt: confirmedAt,
    });
    const pending = awaitingConfirmation(canonical, new Date(2026, 10, 17));
    expect(pending.atsScore).toBeNull();
    const confirmed = scoreIfConfirmed(canonical, "experienced", UNAVAILABLE_QUALITATIVE, transition.live.atsScore);
    expect(confirmed.updated).toBe(true);
    expect(confirmed.atsScore).not.toBe(82);
    expect(transition.previous.atsScore).toBe(82);
    expect(transition.previous.experienceLevel).toBe("senior");
  });

  it("keeps the previous resume when any step of the replacement fails", () => {
    const current = {
      versions: [] as unknown[],
      resume: {
        professionalSummary: "Original summary",
        customSections: [{ title: "Papers" }],
        unmatchedText: ["kept line"],
        detectedOrder: ["summary"],
        atsScore: null,
        experienceLevel: null,
        canonicalResume: { professional_summary: { raw_text: "Original summary" } },
      },
      children: [{ company: "Ada Labs" }],
    };
    const change = {
      archive: true,
      snapshot: current,
      nextResume: { professionalSummary: "New parse", atsScore: null, experienceLevel: null, scoreStatus: "awaiting_confirmation" },
      nextChildren: [{ company: "New Co" }],
    };

    for (const failAt of ["version", "resume", "children"] as const) {
      expect(commitParsedResume(current, change, failAt)).toEqual(current);
    }

    const committed = commitParsedResume(current, change);
    expect(committed.versions).toEqual([current]);
    expect(committed.resume.professionalSummary).toBe("New parse");
    expect(committed.resume.atsScore).toBeNull();
    expect(committed.children).toEqual([{ company: "New Co" }]);
    expect(current.resume.professionalSummary).toBe("Original summary");
  });
});

describe("re-parse restoration", () => {
  it("restores every resume field the re-parse handler replaces, including the historical score", () => {
    const confirmedAt = new Date("2026-01-15T00:00:00.000Z");
    const restored = restoredResumeFields({
      professionalSummary: "Original summary",
      targetRole: "Engineer",
      customSections: [{ title: "Papers" }],
      unmatchedText: ["orphan line"],
      detectedOrder: ["summary", "skills"],
      atsScore: 64,
      experienceLevel: null,
      experienceLevelConfirmedAt: null,
      recommendedExperienceLevel: "entry",
      recommendedExperienceYears: 1,
      atsAnalysis: { overallScore: 64, scoreStatus: "confirmed" },
      canonicalResume: { professional_summary: { raw_text: "Original summary" } },
      name: "Not replaced by re-parse",
      photoUrl: "not-restored-from-this-helper",
    });

    expect(REPARSE_RESUME_FIELDS).toEqual([
      "professionalSummary",
      "targetRole",
      "customSections",
      "unmatchedText",
      "detectedOrder",
      "atsScore",
      "experienceLevel",
      "experienceLevelConfirmedAt",
      "recommendedExperienceLevel",
      "recommendedExperienceYears",
      "atsAnalysis",
      "canonicalResume",
    ]);
    expect(restored.customSections).toEqual([{ title: "Papers" }]);
    expect(restored.unmatchedText).toEqual(["orphan line"]);
    expect(restored.detectedOrder).toEqual(["summary", "skills"]);
    expect(restored.professionalSummary).toBe("Original summary");
    expect(restored.targetRole).toBe("Engineer");
    expect(restored.canonicalResume).toEqual({ professional_summary: { raw_text: "Original summary" } });
    expect(restored.atsScore).toBe(64);
    expect(restored.experienceLevel).toBeNull();
    expect(restored.experienceLevelConfirmedAt).toBeNull();
    expect(restored.atsAnalysis).toEqual({ overallScore: 64, scoreStatus: "confirmed" });
    expect(restored).not.toHaveProperty("name");
    expect(restored).not.toHaveProperty("photoUrl");
    expect(restored.experienceLevelConfirmedAt).not.toEqual(confirmedAt);
  });

  it("keeps the re-parse write and the version restore inside transactions without rescoring", () => {
    const source = readFileSync(path.resolve(__dirname, "../../modules/resumes/routes.ts"), "utf8");
    const parseStart = source.indexOf('router.post("/:id/uploads/:uploadId/parse"');
    const parseEnd = source.indexOf('router.get("/",', parseStart);
    const parseBody = source.slice(parseStart, parseEnd);
    const transactionAt = parseBody.indexOf("db.transaction");
    expect(parseBody.includes("shouldArchiveBeforeReparse")).toBe(true);
    expect(transactionAt).toBeGreaterThan(0);
    expect(parseBody.indexOf("atsScore: transition.live.atsScore")).toBeGreaterThan(transactionAt);
    expect(parseBody.indexOf("tx.delete(experiences)")).toBeGreaterThan(transactionAt);
    expect(parseBody.includes("customSections: mapped.resumeUpdate.customSections")).toBe(true);
    expect(parseBody.includes("unmatchedText: mapped.resumeUpdate.unmatchedText")).toBe(true);
    expect(parseBody.includes("detectedOrder: mapped.resumeUpdate.detectedOrder")).toBe(true);

    const restoreStart = source.indexOf('router.post("/:id/versions/:versionId/restore"');
    const restoreEnd = source.indexOf('router.get("/:id/pdf"', restoreStart);
    const restoreBody = source.slice(restoreStart, restoreEnd);
    expect(restoreBody.includes("restoredResumeFields")).toBe(true);
    expect(restoreBody.includes("rescoreConfirmedResume")).toBe(false);
    expect(restoreBody.includes("getOwnedResumeId")).toBe(true);
    for (const field of ["customSections", "unmatchedText", "detectedOrder", "atsScore", "experienceLevel", "canonicalResume"]) {
      expect(REPARSE_RESUME_FIELDS).toContain(field);
    }
  });
});
