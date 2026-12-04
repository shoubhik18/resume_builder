import { describe, expect, it } from "vitest";
import {
  categorizedFromSkillRows,
  normalizeCategorizedSkills,
  normalizeExtractionSkillCategory,
} from "./extraction-skill-categories";
import { parseResumeText } from "./resume-parser";
import { convertLegacyToCanonical, analyzeExtractionQuality } from "./grok-resume-parser";
import { mapCanonicalResumeToDatabaseRows } from "@/services/resume/resume-db-mapper";

const SKILLS_RESUME = `Casey Morgan
casey.morgan@example.com

Skills
Frontend: HTML, CSS, JavaScript, TypeScript, React, Next.js
Backend: Java, Spring Boot, Node.js, NestJS
Databases: PostgreSQL, MongoDB, MySQL
Other Tools: GitHub, Maven, Postman, Cursor AI
Soft Skills: Communication, Team Collaboration
`;

describe("extraction skill categories", () => {
  it("maps taxonomy labels and display labels to the 13 keys", () => {
    expect(normalizeExtractionSkillCategory("Frontend / Web Development")).toBe("frontend");
    expect(normalizeExtractionSkillCategory("Programming Languages")).toBe("languages");
    expect(normalizeExtractionSkillCategory("Backend Development")).toBe("backend");
    expect(normalizeExtractionSkillCategory("Developer Tools")).toBe("tools");
    expect(normalizeExtractionSkillCategory("Operating Systems")).toBe("operatingSystems");
    expect(normalizeExtractionSkillCategory("Other Technical Skills")).toBe("miscellaneous");
  });

  it("preserves headed skill groups through parse → canonical → db rows", () => {
    const parsed = parseResumeText(SKILLS_RESUME);
    expect(parsed.skills.filter((s) => s.category === "frontend").map((s) => s.name)).toEqual(
      expect.arrayContaining(["HTML", "CSS", "JavaScript", "TypeScript", "React", "Next.js"])
    );
    expect(parsed.skills.filter((s) => s.category === "backend").map((s) => s.name)).toEqual(
      expect.arrayContaining(["Java", "Spring Boot", "Node.js", "NestJS"])
    );
    expect(parsed.skills.filter((s) => s.category === "database").map((s) => s.name)).toEqual(
      expect.arrayContaining(["PostgreSQL", "MySQL", "MongoDB"])
    );
    expect(parsed.skills.filter((s) => s.category === "tools").map((s) => s.name)).toEqual(
      expect.arrayContaining(["GitHub", "Maven", "Postman"])
    );
    expect(parsed.skills.filter((s) => s.category === "softSkills").map((s) => s.name)).toEqual(
      expect.arrayContaining(["Communication", "Team Collaboration"])
    );
    expect(parsed.skills.every((s) => s.category !== "tools" || ["GitHub", "Maven", "Postman", "Cursor AI"].includes(s.name))).toBe(true);

    const canonical = convertLegacyToCanonical(SKILLS_RESUME, analyzeExtractionQuality(SKILLS_RESUME, 1));
    expect(canonical.skills.categorized.frontend).toEqual(expect.arrayContaining(["React", "HTML"]));
    expect(canonical.skills.categorized.backend).toEqual(expect.arrayContaining(["Java", "NestJS"]));
    expect(canonical.skills.categorized.tools).not.toEqual(expect.arrayContaining(["React", "Java", "PostgreSQL"]));

    const mapped = mapCanonicalResumeToDatabaseRows(canonical, "resume-test");
    const byCategory = categorizedFromSkillRows(mapped.skills);
    expect(byCategory.frontend).toEqual(expect.arrayContaining(["React", "Next.js"]));
    expect(byCategory.backend).toEqual(expect.arrayContaining(["Spring Boot"]));
    expect(byCategory.database).toEqual(expect.arrayContaining(["PostgreSQL"]));
    expect(byCategory.tools.length).toBeLessThan(mapped.skills.length);
  });

  it("does not drop skills when normalizing aliased categorized maps", () => {
    const normalized = normalizeCategorizedSkills({
      databases: ["MongoDB"],
      "Frontend Technologies": ["React"],
      programming: ["Go"],
      soft: ["Communication"],
    });
    expect(normalized.database).toContain("MongoDB");
    expect(normalized.frontend).toContain("React");
    expect(normalized.languages).toContain("Go");
    expect(normalized.softSkills).toContain("Communication");
  });
});
