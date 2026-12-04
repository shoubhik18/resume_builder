import { describe, it, expect } from "vitest";
import {
  cleanCandidateName,
  cleanInstitution,
  parseDateRange,
  parseSingleDate,
  mapCanonicalResumeToDatabaseRows,
  selectResumeTargetRole,
} from "./resume-db-mapper";
import { CanonicalResume } from "./canonical-resume";

describe("resume-db-mapper", () => {
  describe("cleanCandidateName", () => {
    it("strips trailing titles like 'AI/ML Engineer' or 'Software Engineer'", () => {
      expect(cleanCandidateName("Rajkumar Malyala AI/ML Engineer — Generative AI")).toBe("Rajkumar Malyala");
      expect(cleanCandidateName("Jane Doe Software Engineer")).toBe("Jane Doe");
      expect(cleanCandidateName("John Smith Full Stack Developer")).toBe("John Smith");
      expect(cleanCandidateName("Alex Mercer DevOps Engineer")).toBe("Alex Mercer");
    });

    it("strips concatenated phone numbers from name", () => {
      expect(cleanCandidateName("Aman Saxena8840154168")).toBe("Aman Saxena");
    });

    it("strips trailing pipes and contact delimiters", () => {
      expect(cleanCandidateName("Sanjana Sripathi | Full Stack")).toBe("Sanjana Sripathi");
      expect(cleanCandidateName("Dev Candidate / Analyst")).toBe("Dev Candidate");
    });

    it("rejects generic section headers and placeholder names", () => {
      expect(cleanCandidateName("PROFILE SUMMARY")).toBeNull();
      expect(cleanCandidateName("RESUME")).toBeNull();
      expect(cleanCandidateName("CURRICULUM VITAE")).toBeNull();
      expect(cleanCandidateName("EXPERIENCE")).toBeNull();
      expect(cleanCandidateName("EDUCATION")).toBeNull();
    });

    it("returns null for empty or invalid input", () => {
      expect(cleanCandidateName("")).toBeNull();
      expect(cleanCandidateName(null)).toBeNull();
      expect(cleanCandidateName("   ")).toBeNull();
      expect(cleanCandidateName("12345")).toBeNull();
    });
  });

  describe("parseSingleDate and parseDateRange", () => {
    it("parses single 4-digit year", () => {
      const d = parseSingleDate("2024");
      expect(d).not.toBeNull();
      expect(d?.getUTCFullYear()).toBe(2024);
      expect(d?.getUTCMonth()).toBe(0);
    });

    it("parses 'Month YYYY' format", () => {
      const d = parseSingleDate("Aug 2023");
      expect(d).not.toBeNull();
      expect(d?.getUTCFullYear()).toBe(2023);
      expect(d?.getUTCMonth()).toBe(7); // August is month index 7
    });

    it("parses date ranges like '2022 - 2026'", () => {
      const result = parseDateRange("2022 - 2026");
      expect(result.startDate).not.toBeNull();
      expect(result.startDate?.getUTCFullYear()).toBe(2022);
      expect(result.endDate).not.toBeNull();
      expect(result.endDate?.getUTCFullYear()).toBe(2026);
      expect(result.currentlyWorking).toBe(false);
    });

    it("parses ongoing date ranges like 'Aug 2023 - Present'", () => {
      const result = parseDateRange("Aug 2023 - Present");
      expect(result.startDate).not.toBeNull();
      expect(result.startDate?.getUTCFullYear()).toBe(2023);
      expect(result.startDate?.getUTCMonth()).toBe(7);
      expect(result.endDate).toBeNull();
      expect(result.currentlyWorking).toBe(true);
    });

    it("keeps month precision in ISO-like ranges", () => {
      const result = parseDateRange("2020-01 - 2022-06");
      expect(result.startDate?.toISOString().slice(0, 7)).toBe("2020-01");
      expect(result.endDate?.toISOString().slice(0, 7)).toBe("2022-06");
      expect(result.currentlyWorking).toBe(false);
    });

    it("parses MM/YYYY ranges and Present", () => {
      const ranged = parseDateRange("01/2020 - 06/2022");
      expect(ranged.startDate?.toISOString().slice(0, 7)).toBe("2020-01");
      expect(ranged.endDate?.toISOString().slice(0, 7)).toBe("2022-06");
      const current = parseDateRange("Feb 2025 - Present");
      expect(current.startDate?.getUTCMonth()).toBe(1);
      expect(current.endDate).toBeNull();
      expect(current.currentlyWorking).toBe(true);
    });

    it("handles null or empty date gracefully", () => {
      expect(parseDateRange(null)).toEqual({ startDate: null, endDate: null, currentlyWorking: false });
      expect(parseDateRange("")).toEqual({ startDate: null, endDate: null, currentlyWorking: false });
    });
  });

  describe("cleanInstitution", () => {
    it("removes [Links: ...] pollution from institution strings", () => {
      const dirty = "University of Pune [Links: mailto:test@gmail.com https://linkedin.com/in/test]";
      expect(cleanInstitution(dirty)).toBe("University of Pune");
    });

    it("returns an empty string when the institution is missing", () => {
      expect(cleanInstitution(null)).toBe("");
      expect(cleanInstitution("")).toBe("");
      expect(cleanInstitution("Institution")).toBe("");
    });
  });

  describe("mapCanonicalResumeToDatabaseRows", () => {
    const dummyCanonical: CanonicalResume = {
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
        candidate_type_evidence: "Has experience",
      },
      contact_information: {
        full_name: { value: "Rajkumar Malyala AI/ML Engineer", evidence: "Rajkumar Malyala", source: "header" },
        email: { value: "raj@example.com", evidence: "raj@example.com", source: "header" },
        phone: { value: "+1 555-0199", evidence: "+1 555-0199", source: "header" },
        location: { value: "San Francisco, CA", evidence: "San Francisco, CA", source: "header" },
        linkedin: { value: "https://linkedin.com/in/raj", evidence: "https://linkedin.com/in/raj", source: "header" },
        github: { value: "https://github.com/raj", evidence: "https://github.com/raj", source: "header" },
        portfolio: { value: "https://raj.dev", evidence: "https://raj.dev", source: "header" },
      },
      professional_summary: {
        raw_text: "Experienced engineer building distributed systems and machine learning platforms.",
        professional_identity: "AI/ML Engineer",
        technical_skills_mentioned: ["Python", "PyTorch"],
        career_direction: null,
        target_role: "Senior AI Engineer",
        specificity: "high",
        generic_statements: [],
      },
      skills: {
        categorized: { Backend: ["Node.js", "Python"] },
        normalized: ["Python", "PyTorch", "Docker"],
        evidence: [],
      },
      education: [
        {
          degree: "Bachelor of Technology",
          field_of_study: "Computer Science and Engineering",
          institution: "University of California [Links: https://uc.edu]",
          start_date: "2018",
          end_date: "2022",
          cgpa: "3.9/4.0",
          relevant_coursework: ["Operating Systems", "Algorithms"],
          honors: ["Dean's List"],
        },
        {
          degree: null,
          field_of_study: "Bachelor of Engineering in DevOps",
          institution: "University of Mumbai",
          start_date: null,
          end_date: "2024",
          cgpa: "8.5 CGPA",
          relevant_coursework: null,
          honors: null,
        },
      ],
      internship_experience: [
        {
          company: "Startup Co",
          role: "ML Intern",
          dates: "Jun 2021 - Aug 2021",
          duration: "3 months",
          technologies: ["Python"],
          skills: [],
          responsibilities: ["Trained model."],
          contribution: null,
          projects: [],
          achievements: [],
          measurable_results: [],
          description: "Trained model with 95% accuracy.",
        },
      ],
      professional_experience: [
        {
          company: "Tech Corp",
          job_title: "Senior Software Engineer",
          employment_type: "full-time",
          location: "San Jose, CA",
          dates: "Aug 2022 - Present",
          duration: null,
          current_status: true,
          responsibilities: ["Built core APIs.", "Optimized DB queries."],
          technologies: ["TypeScript", "PostgreSQL"],
          projects: [],
          achievements: [],
          measurable_results: [],
          description: null,
        },
      ],
      projects: [
        {
          name: "Resume AI Parser",
          type: "Full Stack",
          objective: null,
          problem_solved: null,
          candidate_contribution: null,
          technologies: ["React", "Express", "PostgreSQL"],
          frameworks: [],
          tools: [],
          implementation_details: null,
          architecture: null,
          technical_depth: null,
          results: null,
          measurable_impact: null,
          duration: null,
          url: "https://raj.dev/resume",
          github_url: "https://github.com/raj/resume-ai",
          original_description: "Real-time resume parser using Grok LLM.",
          complexity: "advanced",
        },
      ],
      certifications: [
        {
          name: "AWS Certified Solutions Architect",
          issuer: "Amazon Web Services",
          date: "2023",
          year: "2023",
          credential_id: null,
          credential_url: "https://aws.amazon.com/verify",
          description: null,
          related_skills: [],
        },
      ],
      achievements: [
        {
          title: "1st Place Hackathon",
          type: "award",
          organization: "TechFest",
          date: "2022",
          description: "Won grand prize out of 500 participants.",
          measurable_result: "1st place",
          candidate_contribution: null,
        },
      ],
      cross_section_evidence: [],
      missing_information: [],
    };

    it("correctly maps every section and column for the database", () => {
      const resumeId = "test-resume-123";
      const mapped = mapCanonicalResumeToDatabaseRows(dummyCanonical, resumeId);

      // 1. Personal
      expect(mapped.personal.resumeId).toBe(resumeId);
      expect(mapped.personal.fullName).toBe("Rajkumar Malyala"); // Cleaned of 'AI/ML Engineer'
      expect(mapped.personal.professionalTitle).toBe("Senior AI Engineer");
      expect(mapped.personal.email).toBe("raj@example.com");
      expect(mapped.personal.phone).toBe("+1 555-0199");
      expect(mapped.personal.location).toBe("San Francisco, CA");
      expect(mapped.personal.linkedin).toBe("https://linkedin.com/in/raj");
      expect(mapped.personal.github).toBe("https://github.com/raj");
      expect(mapped.personal.portfolio).toBe("https://raj.dev");

      // 2. Summary & Role
      expect(mapped.resumeUpdate.professionalSummary).toBe(
        "Experienced engineer building distributed systems and machine learning platforms."
      );
      expect(mapped.resumeUpdate.targetRole).toBe("Senior AI Engineer");

      // 3. Education
      expect(mapped.education).toHaveLength(2);
      // Entry 1
      expect(mapped.education[0].degree).toBe("Bachelor of Technology");
      expect(mapped.education[0].fieldOfStudy).toBe("Computer Science and Engineering");
      expect(mapped.education[0].institution).toBe("University of California"); // Link stripped
      expect(mapped.education[0].startDate?.getUTCFullYear()).toBe(2018);
      expect(mapped.education[0].endDate?.getUTCFullYear()).toBe(2022);
      expect(mapped.education[0].gpa).toBe("3.9/4.0");
      expect(mapped.education[0].relevantCoursework).toBe("Operating Systems, Algorithms");
      expect(mapped.education[0].honors).toBe("Dean's List");

      // Entry 2 (degree was null, but fieldOfStudy had 'Bachelor of Engineering...')
      expect(mapped.education[1].degree).toBe("Bachelor of Engineering in DevOps");
      expect(mapped.education[1].institution).toBe("University of Mumbai");
      expect(mapped.education[1].endDate?.getUTCFullYear()).toBe(2024);

      // 4. Experiences (Professional + Internships combined)
      expect(mapped.experiences).toHaveLength(2);
      // Entry 1: Professional
      expect(mapped.experiences[0].jobTitle).toBe("Senior Software Engineer");
      expect(mapped.experiences[0].company).toBe("Tech Corp");
      expect(mapped.experiences[0].location).toBe("San Jose, CA");
      expect(mapped.experiences[0].startDate?.getUTCFullYear()).toBe(2022);
      expect(mapped.experiences[0].endDate).toBeNull();
      expect(mapped.experiences[0].currentlyWorking).toBe(true);
      expect(mapped.experiences[0].description).toBeNull();
      expect(mapped.experiences[0].bulletPoints).toEqual(["Built core APIs.", "Optimized DB queries."]);

      // Entry 2: Internship promoted/included
      expect(mapped.experiences[1].jobTitle).toBe("ML Intern");
      expect(mapped.experiences[1].company).toBe("Startup Co");
      expect(mapped.experiences[1].currentlyWorking).toBe(false);

      // 5. Skills
      expect(mapped.skills).toHaveLength(3);
      expect(mapped.skills.map((s) => s.name)).toEqual(["Python", "PyTorch", "Docker"]);
      expect(mapped.skills[0].category).toBe("backend");
      expect(mapped.skills[1].category).toBe("miscellaneous");

      // 6. Projects
      expect(mapped.projects).toHaveLength(1);
      expect(mapped.projects[0].name).toBe("Resume AI Parser");
      expect(mapped.projects[0].technologies).toBe("React, Express, PostgreSQL");
      expect(mapped.projects[0].description).toBe("Real-time resume parser using Grok LLM.");
      expect(mapped.projects[0].projectUrl).toBe("https://raj.dev/resume");
      expect(mapped.projects[0].githubUrl).toBe("https://github.com/raj/resume-ai");

      // 7. Certifications
      expect(mapped.certifications).toHaveLength(1);
      expect(mapped.certifications[0].name).toBe("AWS Certified Solutions Architect");
      expect(mapped.certifications[0].issuer).toBe("Amazon Web Services");
      expect(mapped.certifications[0].credentialUrl).toBe("https://aws.amazon.com/verify");
      expect(mapped.certifications[0].issueDate?.getUTCFullYear()).toBe(2023);

      // 8. Achievements
      expect(mapped.achievements).toHaveLength(1);
      expect(mapped.achievements[0].title).toBe("1st Place Hackathon");
      expect(mapped.achievements[0].organization).toBe("TechFest");
      expect(mapped.achievements[0].description).toBe("Won grand prize out of 500 participants.");
    });

    it("persists project narrative from implementation_details when original_description is empty", () => {
      const mapped = mapCanonicalResumeToDatabaseRows(
        {
          ...dummyCanonical,
          projects: [
            {
              ...dummyCanonical.projects[0],
              original_description: null,
              implementation_details: "Built auth service\n• Shipped CI pipeline\nScaled Postgres",
              candidate_contribution: null,
              results: null,
            },
          ],
        },
        "resume-proj-impl"
      );
      expect(mapped.projects[0].bulletPoints).toEqual([
        "Built auth service",
        "Shipped CI pipeline",
        "Scaled Postgres",
      ]);
      expect(mapped.projects[0].description).toBe(
        "Built auth service\nShipped CI pipeline\nScaled Postgres"
      );
    });

    it("keeps original_description as project description when present", () => {
      const mapped = mapCanonicalResumeToDatabaseRows(
        {
          ...dummyCanonical,
          projects: [
            {
              ...dummyCanonical.projects[0],
              original_description: "Prose summary of the project.",
              implementation_details: "Bullet A\nBullet B",
            },
          ],
        },
        "resume-proj-orig"
      );
      expect(mapped.projects[0].description).toBe("Prose summary of the project.");
      expect(mapped.projects[0].bulletPoints).toEqual(["Bullet A", "Bullet B"]);
    });

    it("falls back to candidate_contribution when implementation_details is empty", () => {
      const mapped = mapCanonicalResumeToDatabaseRows(
        {
          ...dummyCanonical,
          projects: [
            {
              ...dummyCanonical.projects[0],
              original_description: null,
              implementation_details: null,
              candidate_contribution: "Owned API layer; Tuned queries",
            },
          ],
        },
        "resume-proj-contrib"
      );
      expect(mapped.projects[0].bulletPoints).toEqual(["Owned API layer", "Tuned queries"]);
      expect(mapped.projects[0].description).toBe("Owned API layer\nTuned queries");
    });

    it("does not invent company, title, project, or school names", () => {
      const mapped = mapCanonicalResumeToDatabaseRows(
        {
          ...dummyCanonical,
          professional_summary: { ...dummyCanonical.professional_summary, target_role: null, professional_identity: null },
          professional_experience: [{ ...dummyCanonical.professional_experience[0], company: "", job_title: "" }],
          internship_experience: [],
          education: [{ ...dummyCanonical.education[0], degree: null, institution: "", field_of_study: null }],
          projects: [{ ...dummyCanonical.projects[0], name: "" }],
        },
        "resume-blank"
      );
      expect(mapped.experiences[0].company).toBe("");
      expect(mapped.experiences[0].jobTitle).toBe("");
      expect(mapped.education[0].institution).toBe("");
      expect(mapped.education[0].degree).toBe("");
      expect(mapped.projects[0].name).toBe("");
    });

    it("does not use candidate_type or a default job title", () => {
      const untitled = {
        ...dummyCanonical,
        candidate: { candidate_type: "experienced" as const, candidate_type_evidence: "Has experience" },
        professional_summary: {
          ...dummyCanonical.professional_summary,
          target_role: null,
          professional_identity: "   ",
        },
        professional_experience: [{ ...dummyCanonical.professional_experience[0], job_title: "" }],
        internship_experience: [{ ...dummyCanonical.internship_experience[0], role: "" }],
      };
      expect(selectResumeTargetRole(untitled)).toBeNull();
      expect(mapCanonicalResumeToDatabaseRows(untitled, "resume-role").resumeUpdate.targetRole).toBeNull();
      expect(selectResumeTargetRole(untitled)).not.toBe("experienced");
      expect(selectResumeTargetRole(untitled)).not.toBe("Software Engineer");
    });
  });
});
