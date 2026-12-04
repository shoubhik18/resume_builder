import { describe, expect, it } from "vitest";
import { normalizeEducation } from "@/services/parsing/education-normalizer";
import { calculateNormalizedWeights, RAW_ATS_WEIGHTS } from "@/services/ats/scoring-constants";
import { scoreCanonicalResume } from "@/services/ats/canonical-ats-scorer";
import { skillsMatch } from "@/services/parsing/keyword-extractor";
import { analyzeExtractionQuality, AtsExtractionSchema, convertExtractedToCanonical } from "@/services/parsing/grok-resume-parser";
import { CanonicalResume } from "./canonical-resume";
import { analyzeResumeForPerfectScore } from "@/services/ai/ai-perfect-score";

describe("Education Normalizer & 55/100 Regression", () => {
  it("normalizes 'B.Tech in Computer Science and Engineering' into separate degree and field", () => {
    const res = normalizeEducation({
      degree: "B.Tech in Computer Science and Engineering",
      institution: "National Institute of Technology",
      graduationYear: "2024",
      score: "8.8 CGPA",
    });

    expect(res.degree).toBe("B.Tech");
    expect(res.fieldOfStudy).toBe("Computer Science and Engineering");
    expect(res.institution).toBe("National Institute of Technology");
    expect(res.score).toBe("8.8 CGPA");
  });

  it("normalizes Bachelor of Science in Mathematics correctly", () => {
    const res = normalizeEducation({
      degree: "Bachelor of Science in Mathematics",
      institution: "Stanford University",
    });

    expect(res.degree).toBe("Bachelor of Science");
    expect(res.fieldOfStudy).toBe("Mathematics");
    expect(res.institution).toBe("Stanford University");
  });

  it("REGRESSION TEST: Complete education scores 95-100 and is NEVER capped at 55/100", () => {
    const resume = {
      classification: {
        level: "fresher",
        totalExperienceYears: 0,
        pageCount: 1,
        isFresher: true,
      },
      personal: {
        fullName: "Sanjana Sripathi",
        email: "sanjana@example.com",
        phone: "+91 9876543210",
        location: "Hyderabad, India",
        links: ["https://linkedin.com/in/sanjana", "https://github.com/sanjana"],
      },
      education: [
        {
          degree: "B.Tech",
          fieldOfStudy: "Computer Science and Engineering",
          institution: "VNR Vignana Jyothi Institute of Engineering and Technology",
          graduationYear: "2024",
          gradeOrGpa: "8.9 / 10 CGPA",
        },
      ],
      skills: {
        normalized: ["TypeScript", "React", "Node.js", "PostgreSQL", "Git", "Docker", "Java", "Python"],
        evidence: [
          { skill: "TypeScript", normalized_skill: "typescript", category: "Languages", evidence_level: "project_evidence", sources: [] },
          { skill: "React", normalized_skill: "react", category: "Frameworks", evidence_level: "project_evidence", sources: [] },
          { skill: "Node.js", normalized_skill: "node.js", category: "Backend", evidence_level: "project_evidence", sources: [] },
          { skill: "PostgreSQL", normalized_skill: "postgresql", category: "Databases", evidence_level: "project_evidence", sources: [] },
        ],
      },
      projects: [
        {
          name: "AI Resume Builder",
          description: "Full-stack resume analyzer with deterministic scoring engine.",
          technologies: ["React", "TypeScript", "Node.js", "PostgreSQL"],
          complexity: "advanced",
          measurable_impact: "Boosted scoring accuracy by 100%",
        },
        {
          name: "Job Aggregator",
          description: "Microservice scraping and indexing remote tech jobs.",
          technologies: ["Python", "FastAPI", "Docker"],
          complexity: "intermediate",
        },
      ],
      workExperience: [],
      internships: [],
      certifications: [],
      achievements: [],
    } as unknown as CanonicalResume;

    const scored = scoreCanonicalResume(resume);
    const eduScore = scored.sectionScores.education;

    // Must be present_strong and scored at least 95 (never 55!)
    expect(eduScore.state).toBe("present_strong");
    expect(eduScore.score).toBeGreaterThanOrEqual(95);
    expect(eduScore.evidence[0]).toContain("B.Tech in Computer Science and Engineering at VNR Vignana Jyothi Institute of Engineering and Technology");
  });
});

describe("Normalized Weights Calculation", () => {
  it("ensures normalized weights sum to exactly 100 for freshers", () => {
    const { normalized: weights } = calculateNormalizedWeights("fresher", ["certifications", "achievements"]);

    const sum = Object.values(weights).reduce((acc, w) => acc + w, 0);
    expect(Math.round(sum)).toBe(100);
    expect(weights.experience).toBe(0); // Fresher without full-time jobs has 0 work experience weight
    expect(weights.education).toBeGreaterThan(RAW_ATS_WEIGHTS.fresher.education); // Proportionally scaled up
  });

  it("ensures normalized weights sum to exactly 100 for experienced candidates", () => {
    const { normalized: weights } = calculateNormalizedWeights("experienced", []);

    const sum = Object.values(weights).reduce((acc, w) => acc + w, 0);
    expect(Math.round(sum)).toBe(100);
    expect(weights.experience).toBeGreaterThan(0);
  });
});

describe("Canonical ATS Scorer - Candidate Classification & Experience Separation", () => {
  it("treats internships separately and does not penalize freshers for missing full-time experience", () => {
    const resume = {
      classification: {
        level: "fresher",
        totalExperienceYears: 0,
        pageCount: 1,
        isFresher: true,
      },
      personal: {
        fullName: "Jane Student",
        email: "jane@university.edu",
        phone: "+1 234 567 8900",
        location: "San Jose, CA",
        linkedin: "https://linkedin.com/in/janestudent",
      },
      education: [
        {
          degree: "B.S.",
          fieldOfStudy: "Computer Science",
          institution: "San Jose State University",
          graduationYear: "2025",
        },
      ],
      skills: {
        normalized: ["Python", "Java", "SQL", "React", "Node.js", "Docker", "Git", "TypeScript"],
        evidence: [
          { skill: "Python", normalized_skill: "python", category: "Languages", evidence_level: "internship_evidence", sources: [] },
          { skill: "React", normalized_skill: "react", category: "Frontend", evidence_level: "project_evidence", sources: [] },
          { skill: "Docker", normalized_skill: "docker", category: "DevOps", evidence_level: "internship_evidence", sources: [] },
          { skill: "SQL", normalized_skill: "sql", category: "Databases", evidence_level: "internship_evidence", sources: [] },
        ],
      },
      projects: [
        {
          name: "Campus Event App",
          description: "Built mobile app for 5,000 university students.",
          technologies: ["React", "Firebase", "TypeScript"],
          complexity: "intermediate",
        },
        {
          name: "Data Pipeline",
          description: "Processed streaming metrics.",
          technologies: ["Python", "Docker", "SQL"],
          complexity: "intermediate",
        },
      ],
      workExperience: [],
      internships: [
        {
          role: "Software Engineering Intern",
          company: "Tech Corp",
          duration: "May 2024 - Aug 2024",
          highlights: ["Implemented REST APIs with Python", "Automated deployment with Docker"],
        },
      ],
      certifications: [],
      achievements: [],
    } as unknown as CanonicalResume;

    const scored = scoreCanonicalResume(resume);

    // Work experience must be not_applicable for fresher without full-time jobs
    expect(scored.sectionScores.workExperience.state).toBe("not_applicable");
    expect(scored.sectionScores.internships.state).toBe("present_strong");
    expect(scored.sectionScores.internships.score).toBeGreaterThanOrEqual(80);
    expect(scored.overallScore).toBeGreaterThanOrEqual(75);
  });

  it("penalizes multi-page freshers (> 1 page)", () => {
    const resume = {
      classification: {
        level: "fresher",
        totalExperienceYears: 0,
        pageCount: 2, // 2 pages for a fresher!
        isFresher: true,
      },
      personal: {
        fullName: "Jane Student",
        email: "jane@university.edu",
      },
      education: [{ degree: "B.S. in CS", institution: "SJSU" }],
      skills: { normalized: ["Python"], evidence: [] },
      projects: [{ name: "App", description: "Built an app", technologies: ["Python"], complexity: "simple" }],
      workExperience: [],
      internships: [],
      certifications: [],
      achievements: [],
    } as unknown as CanonicalResume;

    const scored = scoreCanonicalResume(resume);
    const lengthIssue = scored.issues.find((i) => i.code === "fresher_multipage");
    expect(lengthIssue).toBeDefined();
    expect(lengthIssue?.severity).toBe("important");
  });

  it("flags missing critical contact details (email/phone)", () => {
    const resume = {
      classification: {
        level: "experienced",
        totalExperienceYears: 5,
        pageCount: 1,
        isFresher: false,
      },
      personal: {
        fullName: "Senior Dev",
        // missing email and phone!
      },
      education: [],
      skills: { normalized: ["Go", "Kubernetes"], evidence: [] },
      projects: [],
      workExperience: [
        {
          role: "Senior Engineer",
          company: "Cloud Systems Inc",
          measurable_results: ["Led team of 6 engineers", "Scaled backend throughput by 200%"],
        },
      ],
      internships: [],
      certifications: [],
      achievements: [],
    } as unknown as CanonicalResume;

    const scored = scoreCanonicalResume(resume);
    expect(scored.sectionScores.personal.state).toBe("present_weak");
    expect(scored.issues.map((i) => i.code)).toContain("missing_email");
    expect(scored.issues.map((i) => i.code)).toContain("missing_phone");
  });

  it("treats candidate with professional experience as experienced even if fresher is mentioned in summary/classification", () => {
    const resume = {
      classification: {
        level: "fresher",
        totalExperienceYears: 0,
        pageCount: 1,
        isFresher: true,
      },
      personal: {
        fullName: "Sanjana Sripathi",
        email: "sanjana@example.com",
        phone: "+91 9876543210",
        location: "Hyderabad, India",
      },
      summary: "Motivated fresher and junior software engineer looking for full-stack opportunities.",
      education: [
        {
          degree: "B.Tech",
          fieldOfStudy: "Computer Science",
          institution: "Engineering College",
          graduationYear: "2024",
        },
      ],
      skills: { normalized: ["React", "TypeScript", "Node.js", "PostgreSQL"], evidence: [] },
      projects: [{ name: "Project", description: "Built system", technologies: ["React"], complexity: "intermediate" }],
      workExperience: [
        {
          job_title: "Junior Software Engineer (Full-Time)",
          company: "Aldeas Tech Solutions",
          dates: "March 2026 - Present",
          measurable_results: ["Engineered ATS scoring system", "Owned CRM platform migration"],
        },
      ],
      internships: [
        {
          role: "Full Stack Developer Intern",
          company: "ExcelR",
          dates: "July 2025 - December 2025",
        },
      ],
      certifications: [],
      achievements: [],
    } as unknown as CanonicalResume;

    const scored = scoreCanonicalResume(resume);

    // Must be classified as experienced!
    expect(scored.candidateClassification.type).toBe("experienced");
    expect(scored.candidateClassification.label).toBe("Experienced Professional");
    // Professional experience must be present_strong and scored at least 85 (never not_applicable or 0!)
    expect(scored.sectionScores.experience.state).toBe("present_strong");
    expect(scored.sectionScores.experience.score).toBeGreaterThanOrEqual(85);
    expect(scored.sectionScores.experience.weight).toBeGreaterThanOrEqual(30);
    expect(scored.sectionScores.experience.explanation).toContain("1 professional employment record");
  });
});

describe("Extraction Quality Analyzer", () => {
  it("flags empty text as scanned / unreadable image", () => {
    const quality = analyzeExtractionQuality("");
    expect(quality.extraction_status).toBe("empty");
    expect(quality.source_text_length).toBe(0);
    expect(quality.warnings.length).toBeGreaterThan(0);
    expect(quality.warnings[0]).toContain("No extractable text was found");
  });

  it("flags text under 100 characters as suspiciously short", () => {
    const shortText = "Jane Doe Software Engineer email: jane@doe.com";
    const quality = analyzeExtractionQuality(shortText);
    expect(quality.extraction_status).toBe("suspiciously_short");
    expect(quality.warnings.some((w) => w.includes("unusually short"))).toBe(true);
  });

  it("passes high quality resume text without warnings", () => {
    const fullText = `
      John Doe
      Senior Software Engineer
      john.doe@example.com | +1 (555) 019-2834 | San Francisco, CA | linkedin.com/in/johndoe
      
      PROFESSIONAL SUMMARY
      Results-driven software engineer with 6+ years of experience designing, scaling, and maintaining distributed microservices.
      
      EXPERIENCE
      Senior Software Engineer | Acme Corporation | 2021 - Present
      - Designed and deployed high-throughput event processing pipeline handling 100k events/sec.
      - Reduced AWS infrastructure costs by 28% through autoscaling and spot instance orchestration.
      - Mentored 4 junior engineers on distributed systems and clean code best practices.
      
      Software Engineer | BetaTech Labs | 2018 - 2021
      - Developed responsive web applications using React, TypeScript, and GraphQL.
      - Implemented automated CI/CD pipelines decreasing build failure rates by 45%.
      
      EDUCATION
      B.S. in Computer Science | University of California, Berkeley | Graduated 2018
      
      SKILLS
      Languages: TypeScript, Go, Python, SQL
      Technologies: Docker, Kubernetes, AWS, PostgreSQL, Redis, Kafka
      Tools: Git, GitHub Actions, Terraform
    `;

    const quality = analyzeExtractionQuality(fullText);
    expect(quality.extraction_status).toBe("complete");
    expect(quality.source_text_length).toBeGreaterThan(200);
    expect(quality.warnings.length).toBe(0);
  });
});

describe("Skills Matching & Subsumption", () => {
  it("recognizes dialect subsumption between SQL and MySQL/Postgres", () => {
    expect(skillsMatch("MySQL", "SQL")).toBe(true);
    expect(skillsMatch("SQL", "MySQL")).toBe(true);
    expect(skillsMatch("PostgreSQL", "SQL")).toBe(true);
    expect(skillsMatch("SQLite", "SQL")).toBe(true);
    expect(skillsMatch("MySQL", "NoSQL")).toBe(false);
    expect(skillsMatch("MongoDB", "NoSQL")).toBe(true);
  });
});

describe("AI Perfect Score Evaluation Engine", () => {
  it("evaluates a canonical resume across all 6 pillars and generates actionable path to 100", async () => {
    const resume = {
      professional_experience: [
        {
          job_title: "Fullstack Engineer",
          company: "Tech Corp",
          responsibilities: ["Spearheaded development of scalable React web applications"],
          achievements: ["Accelerated API response time by 45% using Redis caching"],
          measurable_results: ["Increased monthly active users by 35,000 within 6 months"],
        },
      ],
      projects: [
        {
          name: "Cloud Pipeline Automation",
          original_description: "Engineered automated CI/CD pipeline reducing build times by 50%",
        },
      ],
      skills: {
        normalized: ["TypeScript", "Node.js", "React", "PostgreSQL", "Docker", "AWS", "Redis"],
        evidence: [],
      },
      education: [
        {
          degree: "B.Tech",
          field_of_study: "Computer Science",
          institution: "Tech University",
          graduation_year: "2023",
        },
      ],
      certifications: [{ name: "AWS Solutions Architect" }],
      professional_summary: {
        raw_text: "Experienced Fullstack Engineer specializing in high-performance cloud applications and distributed systems.",
      },
      contact_information: {
        email: { value: "alex@example.com" },
        phone: { value: "+1 555-0199" },
        linkedin: { value: "https://linkedin.com/in/alex" },
      },
    } as unknown as CanonicalResume;

    const result = await analyzeResumeForPerfectScore(resume);

    expect(result).toBeDefined();
    expect(typeof result.overallScore).toBe("number");
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(100);
    expect(["A+", "A", "B+", "B", "C", "D"]).toContain(result.letterGrade);
    expect(result.pillars).toHaveLength(6);
    expect(result.pathToOneHundred.length).toBeGreaterThan(0);
    expect(result.aiInsights.length).toBeGreaterThan(0);
    expect(result.summaryFeedback.length).toBeGreaterThan(10);
  });

  it("successfully parses and converts AtsExtractionSchema JSON into CanonicalResume", () => {
    const rawAtsJson = {
      personal: {
        fullName: "Jane Doe",
        firstName: "Jane",
        lastName: "Doe",
        jobTitle: "Software Engineer",
        email: "jane.doe@example.com",
        phone: "+1 555-0100",
        location: { city: "San Francisco", state: "CA", country: "USA" },
        linkedIn: "https://linkedin.com/in/janedoe",
        github: "https://github.com/janedoe",
        portfolio: "https://janedoe.dev",
        website: "https://janedoe.com",
        leetcode: "https://leetcode.com/janedoe",
        hackerrank: "https://hackerrank.com/janedoe",
        codeforces: "",
        codechef: "",
        stackoverflow: "",
      },
      summary: "High-impact Software Engineer with 4 years building distributed systems and cloud platforms.",
      skills: {
        languages: ["TypeScript", "Python", "Go"],
        frontend: ["React", "Next.js", "Tailwind CSS"],
        backend: ["Node.js", "Express.js"],
        database: ["PostgreSQL", "MongoDB"],
        cloud: ["AWS"],
        devops: ["Docker", "Kubernetes"],
        testing: ["Jest", "Vitest"],
        ai: ["PyTorch"],
        operatingSystems: ["Linux"],
        mobile: [],
        tools: ["Git", "GitHub"],
        softSkills: ["Team Leadership", "Cross-Functional Collaboration"],
        miscellaneous: [],
      },
      experience: [
        {
          company: "Acme Corp",
          jobTitle: "Senior Software Engineer",
          employmentType: "Full-time",
          location: { city: "San Francisco", state: "CA", country: "USA" },
          startDate: "2022-01",
          endDate: "2024-03",
          isCurrent: false,
          description: "Engineered scalable cloud backend microservices.",
          responsibilities: ["Architected high throughput APIs", "Mentored junior engineers"],
          achievements: ["Reduced database latency by 35%"],
          technologies: ["Node.js", "PostgreSQL", "AWS"],
          domain: ["Cloud"],
        },
        {
          company: "Startup Lab",
          jobTitle: "Software Intern",
          employmentType: "Internship",
          location: { city: "San Jose", state: "CA", country: "USA" },
          startDate: "2021-06",
          endDate: "2021-08",
          isCurrent: false,
          description: "Built analytics dashboards.",
          responsibilities: ["Developed React components"],
          achievements: ["Delivered feature ahead of schedule"],
          technologies: ["React", "TypeScript"],
          domain: ["Frontend"],
        },
      ],
      education: [
        {
          institution: "University of California, Berkeley",
          degree: "Bachelor of Science",
          fieldOfStudy: "Computer Science",
          educationLevel: "Bachelor",
          startDate: "2017",
          endDate: "2021",
          isCurrentlyStudying: false,
          grade: { value: "3.85", type: "GPA", maxValue: 4 },
          location: { city: "Berkeley", state: "CA", country: "USA" },
          achievements: ["Dean's Honor List"],
          coursework: ["Data Structures", "Algorithms", "Operating Systems"],
        },
      ],
      projects: [
        {
          title: "AI Resume Builder",
          description: "Full stack web application for ATS optimization",
          role: "Lead Developer",
          organization: "Personal",
          startDate: "2023-01",
          endDate: "2023-06",
          isOngoing: false,
          technologies: ["React", "TypeScript", "Node.js"],
          domain: ["Web"],
          responsibilities: ["Designed architecture", "Implemented ATS scoring"],
          achievements: ["Helped 500+ candidates land interviews"],
          githubUrl: "https://github.com/janedoe/resume-builder",
          liveUrl: "https://janedoe.dev/resume",
          demoUrl: "",
        },
      ],
      certifications: [
        {
          name: "AWS Certified Solutions Architect",
          issuingOrganization: "Amazon Web Services",
          issueDate: "2023-05",
          expiryDate: "2026-05",
          credentialId: "AWS-123456",
          credentialUrl: "https://aws.amazon.com/verify/123456",
          skills: ["AWS", "Cloud Architecture"],
        },
      ],
      achievements: [
        {
          title: "First Place - Hackathon 2023",
          description: "Won 1st prize out of 120 teams for building AI automation tool",
          date: "2023-10",
          organization: "TechCon",
        },
      ],
      languages: [
        { language: "English", proficiency: "Native" },
        { language: "Spanish", proficiency: "Intermediate" },
      ],
    };

    const parsed = AtsExtractionSchema.parse(rawAtsJson);
    expect(parsed.personal.fullName).toBe("Jane Doe");

    const meta = analyzeExtractionQuality("dummy text", 1);
    const canonical = convertExtractedToCanonical(parsed, meta);

    expect(canonical.contact_information?.full_name?.value).toBe("Jane Doe");
    expect(canonical.contact_information?.email?.value).toBe("jane.doe@example.com");
    expect(canonical.contact_information?.leetcode?.value).toBe("https://leetcode.com/janedoe");
    expect(canonical.professional_experience).toHaveLength(1);
    expect(canonical.internship_experience).toHaveLength(1);
    expect(canonical.projects).toHaveLength(1);
    expect(canonical.projects[0].name).toBe("AI Resume Builder");
    expect(canonical.education).toHaveLength(1);
    expect(canonical.education[0].cgpa).toBe("3.85");
    expect(canonical.certifications).toHaveLength(1);
    expect(canonical.achievements).toHaveLength(1);
    expect(canonical.skills.normalized).toContain("TypeScript");
    expect(canonical.skills.normalized).toContain("React");
    expect(canonical.candidate.candidate_type).toBe("experienced");

    // Must score smoothly without errors
    const score = scoreCanonicalResume(canonical);
    expect(score.overallScore).toBeGreaterThan(60);
  });
});
