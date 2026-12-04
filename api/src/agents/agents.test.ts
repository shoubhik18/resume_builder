import { describe, it, expect } from "vitest";
import { runDeterministicGuardrail, runDocumentGuardrail } from "./guardrail-agent";
import { runAtsAgent } from "./ats-agent";
import { runParserAgent } from "./parser-agent";
import { runEditorAgent } from "./editor-agent";
import { CanonicalResume } from "@/services/resume/canonical-resume";

const SAMPLE_CANONICAL_RESUME: CanonicalResume = {
  parser_metadata: {
    parser: "grok",
    version: "1.0",
    extraction_status: "complete",
    source_text_length: 1200,
    page_count: 1,
    warnings: [],
  },
  candidate: {
    candidate_type: "experienced",
    candidate_type_evidence: "3 years professional experience as Software Engineer",
  },
  contact_information: {
    full_name: { value: "Alex Developer", evidence: "Alex Developer", source: "header" },
    email: { value: "alex.dev@example.com", evidence: "alex.dev@example.com", source: "header" },
    phone: { value: "+1 555-0199", evidence: "+1 555-0199", source: "header" },
    linkedin: { value: "https://linkedin.com/in/alexdev", evidence: "linkedin", source: "header" },
    github: { value: "https://github.com/alexdev", evidence: "github", source: "header" },
    location: { value: "San Francisco, CA", evidence: "San Francisco", source: "header" },
  },
  professional_summary: {
    raw_text:
      "Full Stack Software Engineer with 3+ years of experience designing scalable web services, microservices, and React frontends.",
    professional_identity: "Full Stack Software Engineer",
    technical_skills_mentioned: ["React", "Node.js", "TypeScript", "PostgreSQL"],
    career_direction: "Backend & Platform Engineering",
    target_role: "Software Engineer",
    specificity: "high",
    generic_statements: [],
  },
  skills: {
    normalized: ["React", "Node.js", "TypeScript", "PostgreSQL", "Docker", "AWS", "Git"],
    categorized: {
      Languages: ["TypeScript", "JavaScript", "Python"],
      Frameworks: ["React", "Express", "Next.js"],
      Databases: ["PostgreSQL", "Redis"],
      DevOps: ["Docker", "AWS", "Git"],
    },
    evidence: [],
  },
  education: [
    {
      degree: "Bachelor of Science in Computer Science",
      institution: "State University of California",
      field_of_study: "Computer Science",
      location: "California, USA",
      start_date: "2017",
      end_date: "2021",
      graduation_year: "2021",
      cgpa: "3.8/4.0",
      percentage: null,
      relevant_coursework: ["Data Structures", "Algorithms", "Operating Systems", "Databases"],
      honors: ["Dean's List"],
    },
  ],
  internship_experience: [],
  professional_experience: [
    {
      job_title: "Full Stack Engineer",
      company: "TechNova Inc.",
      dates: "2021 - Present",
      location: "San Francisco, CA",
      responsibilities: [
        "Architected REST APIs using Node.js and TypeScript serving 50,000 monthly active users.",
        "Optimized PostgreSQL queries, reducing median latency by 35%.",
        "Developed responsive frontend features with React and TailwindCSS.",
      ],
      technologies: ["Node.js", "TypeScript", "React", "PostgreSQL", "Docker"],
      current_status: true,
      projects: [],
      achievements: [],
      measurable_results: [],
      description: "Full stack web development across distributed payments microservices.",
    },
  ],
  projects: [
    {
      name: "Distributed Task Scheduler",
      technologies: ["TypeScript", "Node.js", "Redis", "Docker"],
      frameworks: ["Express"],
      tools: ["Docker", "Git"],
      complexity: "advanced",
      problem_solved: "Engineered a distributed priority job queue handling 10,000 tasks/second.",
      candidate_contribution: "Designed worker nodes, heartbeat detection, and Redis lock mechanism.",
      original_description: "Distributed task scheduling engine with retry backoff and monitoring dashboard.",
    },
  ],
  certifications: [
    {
      name: "AWS Certified Solutions Architect - Associate",
      issuer: "Amazon Web Services",
      credential_url: "https://aws.amazon.com/verify",
      related_skills: ["AWS", "Cloud Architecture"],
    },
  ],
  achievements: [],
  cross_section_evidence: [],
  missing_information: [],
};

describe("Multi-Agent Architecture Component Test Suite", () => {
  // ─── Component 2: Parser Agent ──────────────────────────────────────────────
  describe("Component 2: ParserAgent", () => {
    it("handles empty extractor text gracefully without crashing", async () => {
      const output = await runParserAgent({
        extractorOutput: {
          text: "",
          pageCount: 1,
          embeddedLinks: [],
          extractionStatus: "empty",
          warnings: ["File empty"],
          characterCount: 0,
          fileType: "pdf",
          likelyScanned: false,
        },
      });

      expect(output.valid).toBe(false);
      expect(output.parserUsed).toBe("rule_fallback");
      expect(output.validationErrors.length).toBeGreaterThan(0);
    });

    it("parses valid extracted text and produces CanonicalResume", async () => {
      const resumeText = `Alex Developer
Email: alex@example.com | Phone: 555-1234 | San Francisco, CA
LinkedIn: linkedin.com/in/alexdev

PROFESSIONAL SUMMARY
Experienced Full Stack Engineer with 3 years building web applications.

SKILLS
React, Node.js, TypeScript, PostgreSQL, Docker, AWS

EXPERIENCE
Software Engineer - TechNova Inc (2021 - Present)
- Built microservices and payment gateways.
- Scaled PostgreSQL database.

EDUCATION
BS in Computer Science - University of California (2017 - 2021)`;

      const output = await runParserAgent({
        extractorOutput: {
          text: resumeText,
          pageCount: 1,
          embeddedLinks: [],
          extractionStatus: "complete",
          warnings: [],
          characterCount: resumeText.length,
          fileType: "pdf",
          likelyScanned: false,
        },
      });

      expect(output.canonical).toBeDefined();
      expect(output.canonical.skills.normalized.length).toBeGreaterThan(0);
    });
  });

  // ─── Component 3: ATS Agent ─────────────────────────────────────────────────
  describe("Component 3: AtsAgent", () => {
    it("calculates deterministic 0-100 score and section breakdown", async () => {
      const result = await runAtsAgent({
        canonical: SAMPLE_CANONICAL_RESUME,
        includePerfectScore: false,
      });

      expect(result.overallScore).toBeNull();
      expect(result.scoreStatus).toBe("awaiting_confirmation");
      expect(["fresher", "entry", "experienced", "senior"]).toContain(result.recommendedExperienceLevel);
    });
  });

  // ─── Component 5: Editor Agent ──────────────────────────────────────────────
  describe("Component 5: EditorAgent", () => {
    it("provides structured rule-based suggestions when Grok is unconfigured", async () => {
      const result = await runEditorAgent({
        selectedText: "was responsible for managing the database and helped with api design",
        instruction: "improve_experience",
        sectionContext: "professional_experience[0]",
        canonical: SAMPLE_CANONICAL_RESUME,
      });

      expect(result.primary).toBeDefined();
      expect(result.primary.original).toContain("was responsible for");
      // Weak action verbs should be replaced
      expect(result.primary.suggested).not.toContain("was responsible for");
      expect(result.primary.rationale).toBeTruthy();
      expect(Array.isArray(result.primary.factualWarnings)).toBe(true);
    });
  });

  // ─── Component 6: Guardrail Agent ───────────────────────────────────────────
  describe("Component 6: GuardrailAgent", () => {
    it("rejects suggestions containing unresolved placeholder brackets", () => {
      const result = runDeterministicGuardrail({
        suggestedText: "Spearheaded high-impact initiatives at [Company Name] boosting revenue by [X%].",
        originalText: "Worked on projects at company.",
        canonical: SAMPLE_CANONICAL_RESUME,
      });

      expect(result.passed).toBe(false);
      expect(result.recommendation).toBe("revise_needed");
      expect(result.issues.some((i) => i.type === "placeholder")).toBe(true);
    });

    it("flags ungrounded/hallucinated metrics not present in resume", () => {
      const result = runDeterministicGuardrail({
        suggestedText: "Engineered payment infrastructure generating $14.5M ARR and scaling to 8,500,000 customers.",
        originalText: "Engineered payment APIs using Node.js.",
        canonical: SAMPLE_CANONICAL_RESUME,
      });

      // Does not throw hard error but generates warning for user verification
      expect(result.hallucinatedMetrics.length).toBeGreaterThan(0);
      expect(result.issues.some((i) => i.type === "hallucinated_metric")).toBe(true);
      expect(result.recommendation).toBe("warn_user");
    });

    it("passes factually grounded improvements without errors", () => {
      const result = runDeterministicGuardrail({
        suggestedText: "Optimized PostgreSQL database queries, reducing median latency by 35% across distributed services.",
        originalText: "Optimized PostgreSQL queries, reducing median latency by 35%.",
        canonical: SAMPLE_CANONICAL_RESUME,
      });

      expect(result.passed).toBe(true);
      expect(result.recommendation).toBe("approve");
    });

    it("warns about informal buzzwords like 'rockstar' or 'ninja'", () => {
      const result = runDeterministicGuardrail({
        suggestedText: "Rockstar developer delivering cutting-edge microservices.",
        originalText: "Software developer delivering microservices.",
        canonical: SAMPLE_CANONICAL_RESUME,
      });

      expect(result.issues.some((i) => i.type === "quality" && i.message.includes("rockstar"))).toBe(true);
    });

    it("accurately approves legitimate resume documents in upload guardrail", () => {
      const validResumeText = `
        Jane Developer
        jane@example.com | (555) 321-7654 | New York, NY
        EXPERIENCE
        Software Engineer | Acme Corp | 2022 - Present
        EDUCATION
        B.S. Computer Science | NYU | 2018 - 2022
        SKILLS
        Python, React, TypeScript, Docker
      `;
      const guardrail = runDocumentGuardrail(validResumeText, "jane_resume.pdf");
      expect(guardrail.passed).toBe(true);
      expect(guardrail.validation.isResume).toBe(true);
      expect(guardrail.errorMessage).toBeUndefined();
    });

    it("rejects non-resume documents (invoice, bill, bank statement) in upload guardrail", () => {
      const invoiceText = `
        TAX INVOICE
        Invoice Number: INV-98124
        Due Date: 15/11/2024
        Bill To: Tech Services LLC
        Total Due: $1,250.00
      `;
      const guardrail = runDocumentGuardrail(invoiceText, "invoice.pdf");
      expect(guardrail.passed).toBe(false);
      expect(guardrail.validation.isResume).toBe(false);
      expect(guardrail.errorMessage).toContain("Cannot analyze");
      expect(guardrail.errorMessage).toContain("invoice or bill");
    });
  });
});
