import { describe, expect, it } from "vitest";

import {
  calibrateSimilarity,
  hybridScore,
  matchReasons,
  semanticFit,
  skillKey,
  skillOverlap,
  technicalSkills,
  type ResumeChunkType,
} from "./scoring.js";

const sections = (...types: ResumeChunkType[]) => new Set<ResumeChunkType>(types);

describe("skill matching", () => {
  it("uses the technology alias table", () => {
    expect(skillKey("node js")).toBe(skillKey("Node.js"));
    expect(skillKey("ReactJS")).toBe(skillKey("React.js"));
    expect(skillKey("Postgres")).toBe(skillKey("PostgreSQL"));
    expect(skillKey("LLM")).toBe(skillKey("Large Language Model"));
    expect(skillKey("GCP")).toBe(skillKey("Google Cloud Platform"));
    expect(skillKey("Golang")).toBe(skillKey("Go"));
  });

  it("folds plurals the table does not list, but not real names ending in s", () => {
    expect(skillKey("Large Language Models")).toBe(skillKey("Large Language Model"));
    expect(skillKey("Kubernetes")).toBe(skillKey("k8s"));
    expect(skillKey("Salesforce")).toBe("salesforce");
  });

  it("collects technical skills without soft skills or duplicates", () => {
    expect(
      technicalSkills(
        { languages: ["TypeScript", "ts"], backend: ["Node.js"], softSkills: ["Communication"] },
        ["node js", "Docker"],
      ),
    ).toEqual(["TypeScript", "Node.js", "Docker"]);
  });

  it("measures coverage of the job's skills, capped at 8 listed skills", () => {
    const small = skillOverlap(["Python", "SQL"], ["Python", "SQL", "Java", "C++"]);
    expect(small).toMatchObject({ matched: ["Python", "SQL"], missing: ["Java", "C++"], required: 4, coverage: 0.5 });

    const long = skillOverlap(["Python", "SQL", "Go", "Java"], Array.from({ length: 12 }, (_, i) => ["Python", "SQL", "Go", "Java"][i] ?? `Skill ${i}`));
    expect(long.required).toBe(12);
    expect(long.coverage).toBe(0.5); // 4 of min(12, 8)

    expect(skillOverlap(["Python"], [])).toMatchObject({ required: 0, coverage: 0 });
  });
});

describe("semantic fit", () => {
  it("stretches the raw cosine window 0.55-0.80 to 0-1", () => {
    expect(calibrateSimilarity(0.5)).toBe(0);
    expect(calibrateSimilarity(0.55)).toBe(0);
    expect(calibrateSimilarity(0.675)).toBeCloseTo(0.5);
    expect(calibrateSimilarity(0.8)).toBe(1);
    expect(calibrateSimilarity(0.9)).toBe(1);
  });

  it("weights summary and experience over education, over the sections the resume has", () => {
    // summary 35 * 1 + experience 35 * 0.5 + education 5 * 0  over 75
    const fit = semanticFit({ SUMMARY: 0.8, EXPERIENCE: 0.675, EDUCATION: 0.55 }, sections("SUMMARY", "EXPERIENCE", "EDUCATION"));
    expect(fit).toBeCloseTo(52.5 / 75);
  });

  it("ignores the skills embedding unless the resume has nothing else", () => {
    expect(semanticFit({ SUMMARY: 0.6, SKILLS: 0.8 }, sections("SUMMARY", "SKILLS"))).toBeCloseTo(0.2);
    expect(semanticFit({ SKILLS: 0.8 }, sections("SKILLS"))).toBe(1);
  });
});

describe("hybrid score", () => {
  const overlap = (resume: string[], job: string[]) => skillOverlap(resume, job);

  it("puts any job with a matched skill in the 40-100 band", () => {
    expect(hybridScore({ overlap: overlap(["Python"], ["Python"]), semanticFit: 1, resumeSkillCount: 1 }).score).toBe(100);
    expect(hybridScore({ overlap: overlap(["Python"], Array.from({ length: 10 }, (_, i) => (i === 0 ? "Python" : `S${i}`))), semanticFit: 0, resumeSkillCount: 1 })).toMatchObject({
      band: "skills_matched",
      score: 45, // 40 + 60 * 0.7 * (1 / 8)
    });
  });

  it("caps jobs that share none of the resume's skills at 30", () => {
    const scored = hybridScore({ overlap: overlap(["Python"], ["Java", "Go"]), semanticFit: 1, resumeSkillCount: 1 });
    expect(scored).toMatchObject({ band: "no_skill_match", score: 30 });
  });

  it("scores on fit alone (max 60) when skills can't be compared", () => {
    expect(hybridScore({ overlap: overlap(["Python"], []), semanticFit: 0.9, resumeSkillCount: 1 })).toMatchObject({ band: "skills_unknown", score: 54 });
    expect(hybridScore({ overlap: overlap([], ["Java"]), semanticFit: 0.5, resumeSkillCount: 0 })).toMatchObject({ band: "skills_unknown", score: 30 });
  });

  it("orders fixed examples by skill evidence first and spreads the scores", () => {
    const resume = ["TypeScript", "Node.js", "PostgreSQL", "Docker", "AWS"];
    const jobs = {
      strongMatch: hybridScore({ overlap: overlap(resume, ["TypeScript", "Node.js", "PostgreSQL", "Kubernetes"]), semanticFit: 0.7, resumeSkillCount: 5 }),
      someSkills: hybridScore({ overlap: overlap(resume, ["Node.js", "Python", "Java", "Go", "C++"]), semanticFit: 0.4, resumeSkillCount: 5 }),
      oneSkillWeakFit: hybridScore({ overlap: overlap(resume, ["AWS", "Python", "Java", "C++", "Go", "Rust", "Scala", "R"]), semanticFit: 0.1, resumeSkillCount: 5 }),
      noSkillsListed: hybridScore({ overlap: overlap(resume, []), semanticFit: 0.5, resumeSkillCount: 5 }),
      zeroMatchGreatFit: hybridScore({ overlap: overlap(resume, ["Python", "PyTorch", "TensorFlow"]), semanticFit: 0.95, resumeSkillCount: 5 }),
    };

    const ranked = Object.entries(jobs).sort(([, a], [, b]) => b.score - a.score).map(([name]) => name);
    expect(ranked).toEqual(["strongMatch", "someSkills", "oneSkillWeakFit", "noSkillsListed", "zeroMatchGreatFit"]);
    expect(Object.values(jobs).map((j) => j.score)).toEqual([84, 56, 47, 30, 29]);

    const scores = Object.values(jobs).map((j) => j.score);
    expect(Math.max(...scores) - Math.min(...scores)).toBeGreaterThanOrEqual(50);
    // Whatever its fit, a zero-match job stays below every job with a matched skill.
    expect(jobs.zeroMatchGreatFit.score).toBeLessThan(Math.min(jobs.strongMatch.score, jobs.someSkills.score, jobs.oneSkillWeakFit.score));
  });

  it("explains the score", () => {
    const o = overlap(["Python", "SQL"], ["Python", "SQL", "Java"]);
    expect(matchReasons(o, hybridScore({ overlap: o, semanticFit: 0.7, resumeSkillCount: 2 }))).toEqual([
      "Matches 2 of 3 listed skills",
      "Your summary and experience closely fit the role",
    ]);
    const none = overlap(["Python"], ["Java"]);
    expect(matchReasons(none, hybridScore({ overlap: none, semanticFit: 0.1, resumeSkillCount: 1 }))[0]).toBe(
      "None of the job's 1 listed skills are on your resume",
    );
  });
});
