import { describe, expect, it } from "vitest";
import {
  extractRawSkillItems,
  deduplicateSkills,
  normalizeSkillName,
  classifySkill,
  analyzeResumeSkills,
  checkIsUnorganizedSingleList,
} from "./index";
import { scoreResume } from "@/services/ats/ats-scorer";

describe("Skill Intelligence Pipeline", () => {
  it("extracts and normalizes jumbled skills into appropriate categories without empty categories", () => {
    const rawSkills = `Python, Java, HTML, CSS, JavaScript, React, MySQL, DBMS, Computer Networks, GCP, Git, GitHub, Linux, VS Code, IntelliJ, Data Structures and Algorithms, Object-Oriented Programming`;

    const profile = analyzeResumeSkills(rawSkills);

    // Verify categories are present and not empty
    expect(profile.categories.length).toBeGreaterThan(0);
    for (const cat of profile.categories) {
      expect(cat.skills.length).toBeGreaterThan(0);
    }

    // Verify specific categorization matches example in prompt
    const categoryNames = profile.categories.map((c) => c.category);
    expect(categoryNames).toContain("Programming Languages");
    expect(categoryNames).toContain("Frontend / Web Development");
    expect(categoryNames).toContain("Databases");
    expect(categoryNames).toContain("Computer Science Fundamentals");
    expect(categoryNames).toContain("Cloud & Cloud Platforms");
    expect(categoryNames).toContain("Operating Systems");
    expect(categoryNames).toContain("Version Control");
    expect(categoryNames).toContain("Development Tools / IDEs");

    // Check skills under Programming Languages
    const progLanguages = profile.categories
      .find((c) => c.category === "Programming Languages")
      ?.skills.map((s) => s.name);
    expect(progLanguages).toContain("Python");
    expect(progLanguages).toContain("Java");
    expect(progLanguages).toContain("JavaScript");

    // Check skills under Frontend & Web
    const frontendSkills = profile.categories
      .find((c) => c.category === "Frontend / Web Development")
      ?.skills.map((s) => s.name);
    expect(frontendSkills).toContain("HTML");
    expect(frontendSkills).toContain("CSS");
    expect(frontendSkills).toContain("React");

    // Check Computer Science Fundamentals
    const csSkills = profile.categories
      .find((c) => c.category === "Computer Science Fundamentals")
      ?.skills.map((s) => s.name);
    expect(csSkills).toContain("Database Management Systems");
    expect(csSkills).toContain("Computer Networks");
    expect(csSkills).toContain("Data Structures and Algorithms");
    expect(csSkills).toContain("Object-Oriented Programming");

    // Check Cloud
    const cloudSkills = profile.categories
      .find((c) => c.category === "Cloud & Cloud Platforms")
      ?.skills.map((s) => s.name);
    expect(cloudSkills).toContain("Google Cloud Platform");

    // Check Operating Systems
    const osSkills = profile.categories
      .find((c) => c.category === "Operating Systems")
      ?.skills.map((s) => s.name);
    expect(osSkills).toContain("Linux");

    // Check Version Control
    const vcSkills = profile.categories
      .find((c) => c.category === "Version Control")
      ?.skills.map((s) => s.name);
    expect(vcSkills).toContain("Git");
    expect(vcSkills).toContain("GitHub");

    // Check Development Tools / IDEs
    const devTools = profile.categories
      .find((c) => c.category === "Development Tools / IDEs")
      ?.skills.map((s) => s.name);
    expect(devTools).toContain("Visual Studio Code");
    expect(devTools).toContain("IntelliJ IDEA");
  });

  it("normalizes equivalent skill names correctly", () => {
    expect(normalizeSkillName("JS").normalizedName).toBe("JavaScript");
    expect(normalizeSkillName("TS").normalizedName).toBe("TypeScript");
    expect(normalizeSkillName("React.js").normalizedName).toBe("React");
    expect(normalizeSkillName("ReactJS").normalizedName).toBe("React");
    expect(normalizeSkillName("Node.js").normalizedName).toBe("Node.js");
    expect(normalizeSkillName("Node").normalizedName).toBe("Node.js");
    expect(normalizeSkillName("Postgres").normalizedName).toBe("PostgreSQL");
    expect(normalizeSkillName("My SQL").normalizedName).toBe("MySQL");
    expect(normalizeSkillName("GIT").normalizedName).toBe("Git");
    expect(normalizeSkillName("GitHub").normalizedName).toBe("GitHub");
    expect(normalizeSkillName("OOP").normalizedName).toBe("Object-Oriented Programming");
    expect(normalizeSkillName("DSA").normalizedName).toBe("Data Structures and Algorithms");
    expect(normalizeSkillName("DBMS").normalizedName).toBe("Database Management Systems");
    expect(normalizeSkillName("GCP").normalizedName).toBe("Google Cloud Platform");
    expect(normalizeSkillName("AWS").normalizedName).toBe("Amazon Web Services");
    expect(normalizeSkillName("VS Code").normalizedName).toBe("Visual Studio Code");
  });

  it("does NOT incorrectly merge distinct technologies", () => {
    expect(normalizeSkillName("Java").normalizedName).toBe("Java");
    expect(normalizeSkillName("JavaScript").normalizedName).toBe("JavaScript");
    expect(normalizeSkillName("Java").normalizedName).not.toBe(
      normalizeSkillName("JavaScript").normalizedName
    );

    expect(normalizeSkillName("React").normalizedName).toBe("React");
    expect(normalizeSkillName("React Native").normalizedName).toBe("React Native");
    expect(normalizeSkillName("React").normalizedName).not.toBe(
      normalizeSkillName("React Native").normalizedName
    );

    expect(normalizeSkillName("AWS").normalizedName).toBe("Amazon Web Services");
    expect(normalizeSkillName("Azure").normalizedName).toBe("Microsoft Azure");
    expect(normalizeSkillName("GCP").normalizedName).toBe("Google Cloud Platform");

    expect(normalizeSkillName("MySQL").normalizedName).toBe("MySQL");
    expect(normalizeSkillName("MongoDB").normalizedName).toBe("MongoDB");
  });

  it("removes duplicate skills in different casings and aliases", () => {
    const rawList = ["Python", "PYTHON", "python", "React", "React.js", "ReactJS"];
    const deduplicated = deduplicateSkills(rawList);
    expect(deduplicated.length).toBe(2);
    expect(deduplicated.map((d) => d.normalizedName)).toEqual(["Python", "React"]);
  });

  it("handles unknown skills safely without hallucinating categories", () => {
    const unknown = classifySkill(normalizeSkillName("XYZ Framework"));
    expect(unknown.primaryCategory).toBe("Other Technical Skills");
    expect(unknown.confidence).toBeLessThan(0.6);
    expect(unknown.requiresReview).toBe(true);
  });

  it("supports multiple categories with clear primary and secondary assignments", () => {
    const dockerSkill = classifySkill(normalizeSkillName("Docker"));
    expect(dockerSkill.primaryCategory).toBe("Containers & Orchestration");
    expect(dockerSkill.secondaryCategories).toContain("DevOps & CI/CD");

    const reactSkill = classifySkill(normalizeSkillName("React"));
    expect(reactSkill.primaryCategory).toBe("Frontend / Web Development");
    expect(reactSkill.secondaryCategories).toContain("Frameworks & Libraries");
  });

  it("differentiates strong, medium, and weak evidence across sections", () => {
    const rawSkills = ["Python", "React", "Docker", "AWS"];
    const context = {
      experiences: [
        {
          jobTitle: "Software Engineer",
          company: "Tech Corp",
          description:
            "Architected and deployed Python services and optimized PostgreSQL query response times by 35%.",
        },
      ],
      projects: [
        {
          name: "Portfolio Website",
          technologies: "React, Tailwind",
          description: "Built responsive frontend UI with React components.",
        },
      ],
      education: [
        {
          degree: "B.S. in Computer Science",
          relevantCoursework: "Cloud computing fundamentals and virtualization.",
        },
      ],
      certifications: [],
    };

    const profile = analyzeResumeSkills(rawSkills, context);
    const pythonItem = profile.allSkills.find((s) => s.normalizedName === "Python");
    const reactItem = profile.allSkills.find((s) => s.normalizedName === "React");
    const awsItem = profile.allSkills.find((s) => s.normalizedName === "Amazon Web Services");
    const dockerItem = profile.allSkills.find((s) => s.normalizedName === "Docker");

    expect(pythonItem?.evidenceStrength).toBe("strong");
    expect(reactItem?.evidenceStrength).toBe("strong");
    expect(awsItem?.evidenceStrength).toBe("weak"); // Not demonstrated in experience or projects
    expect(dockerItem?.evidenceStrength).toBe("weak"); // Listed only
  });

  it("penalizes keyword stuffing and generates unorganized list recommendation in ATS scorer", () => {
    // Resume with 6 skills listed, but NONE demonstrated in experience description
    const scoreResult = scoreResume({
      personal: {
        fullName: "Test Candidate",
        email: "test@example.com",
        phone: "+1 234 567 8900",
        linkedin: "https://linkedin.com/in/test",
      },
      summary: "Experienced software professional.",
      experiences: [
        {
          description:
            "General management and coordination of team tasks across multiple enterprise client departments.",
        },
      ],
      education: [{}],
      skills: [
        { name: "Python" },
        { name: "Java" },
        { name: "React" },
        { name: "Docker" },
        { name: "Kubernetes" },
        { name: "AWS" },
      ],
      projects: [],
      certifications: [],
      achievements: [],
    });

    const issueCodes = scoreResult.issues.map((i) => i.code);

    // Should flag unverified skills / keyword stuffing
    expect(issueCodes).toContain("skills_keyword_stuffing");

    // Should flag unorganized single list
    expect(issueCodes).toContain("skills_unorganized_list");

    const unorganizedIssue = scoreResult.issues.find((i) => i.code === "skills_unorganized_list");
    expect(unorganizedIssue?.recommendation).toContain("Consider grouping");
  });
});
