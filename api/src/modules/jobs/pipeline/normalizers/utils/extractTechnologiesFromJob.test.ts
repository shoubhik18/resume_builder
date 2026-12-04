import { describe, expect, it, vi } from "vitest";

import { loadRawJobFixture } from "../../__fixtures__/loadRawJobFixture.js";
import { validCanonicalJob } from "../../__fixtures__/validCanonicalJob.js";
import { googleCanonicalProvider } from "../../providers/google/googleCanonicalProvider.js";
import type { CanonicalJob } from "../../schemas/canonicalJob.schema.js";
import { normalizeJob } from "../normalizeJob.js";

import { extractTechnologiesFromJob } from "./extractTechnologiesFromJob.js";

/** A job whose only text is `text`, as one responsibility bullet. */
function jobWith(text: string, edit?: (job: CanonicalJob) => void): CanonicalJob {
  const job = validCanonicalJob();
  job.job.title = "Engineer";
  job.job.summary = "";
  job.requirements.requiredExperience = [];
  job.responsibilities.primary = [text];
  edit?.(job);
  return job;
}

const techIn = (text: string) => extractTechnologiesFromJob(jobWith(text));

describe("extractTechnologiesFromJob: ordinary English is not a technology", () => {
  it.each([
    ["go-to-market strategy", "Go"],
    ["Partner with the R&D team.", "R"],
    ["Forge alliances with C-level executives.", "C"],
    ["Develop the next-generation platform.", "Next.js"],
    ["Candidates who express interest early.", "Express.js"],
    ["Coordinate with the rest of the team.", "REST API"],
    ["Ready to spring into action.", "Spring Framework"],
    ["Build team unity across offices.", "Unity"],
    ["Make swift decisions under pressure.", "Swift"],
    ["React quickly to production incidents.", "React.js"],
    ["SMBs are the backbone of our communities.", "Backbone.js"],
    ["Schedule work within maintenance windows.", "Windows"],
    ["Wear a hardhat on the construction site.", "Hardhat"],
    ["Please send your CV to the recruiter.", "Computer Vision"],
    ["Propose next steps and roadblock solutions.", "Next.js"],
  ])("%j does not yield %s", (text, technology) => {
    expect(techIn(text)).not.toContain(technology);
  });
});

describe("extractTechnologiesFromJob: real technology mentions are found", () => {
  it.each([
    ["Experience with Go and Rust.", ["Go", "Rust"]],
    ["Proficient in R for statistics.", ["R"]],
    ["5 years of experience with C/C++.", ["C", "C++"]],
    ["Build services in Next.js.", ["Next.js"]],
    ["Design REST APIs for partners.", ["REST API"]],
    ["Backend in Spring Boot.", ["Spring Boot"]],
    ["Run services on Node.js.", ["Node.js"]],
    ["back-end (Java, Python, GO, or C++)", ["C++", "Go", "Java", "Python"]],
    ["Build UIs with React and TypeScript.", ["React.js", "TypeScript"]],
  ])("%j yields %j", (text, technologies) => {
    expect(techIn(text)).toEqual(expect.arrayContaining(technologies));
  });

  it("finds C++ alone without also reporting C", () => {
    expect(techIn("Expert in C++ and systems programming.")).toEqual(["C++"]);
  });

  it("finds C# alone without also reporting C", () => {
    expect(techIn("Write services in C#.")).toEqual(["C#"]);
  });

  it("prefers Spring Boot over plain Spring", () => {
    expect(techIn("Backend in Spring Boot.")).not.toContain("Spring Framework");
  });
});

describe("extractTechnologiesFromJob: every text field is scanned", () => {
  it("scans the job title", () => {
    const job = jobWith("Own the roadmap.", (j) => {
      j.job.title = "Senior Software Engineer, Android";
    });

    expect(extractTechnologiesFromJob(job)).toContain("Android");
  });

  it("scans the full description, not just the 500-char summary", () => {
    const job = jobWith("Own the roadmap.", (j) => {
      j.job.description = `${"Context about the team. ".repeat(40)}You will work with Kubernetes daily.`;
    });

    expect(extractTechnologiesFromJob(job)).toContain("Kubernetes");
  });

  it("scans certifications and domain knowledge", () => {
    const job = jobWith("Own the roadmap.", (j) => {
      j.requirements.certifications = ["Certified Kubernetes Administrator"];
      j.requirements.domainKnowledge = ["Terraform-based infrastructure"];
    });

    expect(extractTechnologiesFromJob(job)).toEqual(
      expect.arrayContaining(["Kubernetes", "Terraform"]),
    );
  });
});

describe("skills on a real Google posting", () => {
  it("finds the stated languages and none of the prose false positives", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));

    const canonical = await googleCanonicalProvider.map(
      loadRawJobFixture("google", "senior-swe-with-salary"),
    );
    const { skills } = normalizeJob(canonical);
    const all = Object.values(skills).flat();

    vi.useRealTimers();

    // "5 years of experience in object-oriented programming with Java, C++, or Python."
    expect(all).toEqual(expect.arrayContaining(["C++", "Java", "Python"]));
    // "develop the next-generation technologies"
    expect(all).not.toContain("Next.js");
  });
});
