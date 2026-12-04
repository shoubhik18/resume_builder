import { describe, expect, it } from "vitest";
import { CanonicalResume, CanonicalResumeSchema } from "@/services/resume/canonical-resume";
import { calculateProfessionalYears, scoringExperience } from "./experience-years";
import {
  BASE_WEIGHTS,
  CERTIFICATE_POINTS,
  CONTACT_POINTS,
  CUSTOM_BONUS,
  CUSTOM_POINTS,
  EDUCATION_POINTS,
  INTERNSHIP_POINTS,
  PROJECT_POINTS,
  SKILL_POINTS,
  SUMMARY_POINTS,
  WORK_POINTS,
} from "./four-level-spec";
import {
  awaitingConfirmation,
  judgmentsFor,
  scoreConfirmedResume,
  scoreIfConfirmed,
  UNAVAILABLE_QUALITATIVE,
} from "./four-level-scorer";
import { mapExtractedSkills } from "./skill-category-map";
import { canonicalForScoring } from "./scoring-view";

function resume(partial: Record<string, unknown> = {}): CanonicalResume {
  return CanonicalResumeSchema.parse(partial);
}

function earned(result: ReturnType<typeof scoreConfirmedResume>, id: string): number {
  return result.checks.find((check) => check.id === id)?.earned ?? -1;
}

function applicable(result: ReturnType<typeof scoreConfirmedResume>, id: string): boolean {
  return result.checks.find((check) => check.id === id)?.applicable ?? false;
}

describe("four-level specification constants", () => {
  it("keeps the approved section weights and custom bonuses", () => {
    expect(BASE_WEIGHTS).toEqual({
      fresher: { contact: 6, summary: 8, education: 18, skills: 22, projects: 24, internship: 14, work: 0, certificates: 8 },
      entry: { contact: 5, summary: 7, education: 16, skills: 20, projects: 17, internship: 14, work: 14, certificates: 7 },
      experienced: { contact: 4, summary: 10, education: 10, skills: 20, projects: 8, internship: 0, work: 42, certificates: 6 },
      senior: { contact: 3, summary: 12, education: 8, skills: 17, projects: 5, internship: 0, work: 50, certificates: 5 },
    });
    expect(CUSTOM_BONUS).toEqual({ fresher: 3, entry: 2, experienced: 3, senior: 5 });
    for (const level of ["fresher", "entry", "experienced", "senior"] as const) {
      const sum = Object.values(BASE_WEIGHTS[level]).reduce((total, value) => total + value, 0);
      expect(sum).toBe(100);
    }
  });

  it("keeps every approved subsection point", () => {
    expect(CONTACT_POINTS.name).toEqual({ fresher: 15, entry: 15, experienced: 15, senior: 15 });
    expect(CONTACT_POINTS.email).toEqual({ fresher: 20, entry: 20, experienced: 20, senior: 20 });
    expect(CONTACT_POINTS.phone).toEqual({ fresher: 20, entry: 20, experienced: 20, senior: 20 });
    expect(CONTACT_POINTS.linkedin).toEqual({ fresher: 15, entry: 20, experienced: 25, senior: 30 });
    expect(CONTACT_POINTS.github).toEqual({ fresher: 15, entry: 10, experienced: 5, senior: 5 });
    expect(CONTACT_POINTS.location).toEqual({ fresher: 10, entry: 10, experienced: 10, senior: 5 });
    expect(CONTACT_POINTS.portfolio).toEqual({ fresher: 5, entry: 5, experienced: 5, senior: 5 });
    expect(SUMMARY_POINTS.present).toEqual({ fresher: 20, entry: 15, experienced: 10, senior: 10 });
    expect(SUMMARY_POINTS.word_count).toEqual({ fresher: 15, entry: 15, experienced: 10, senior: 10 });
    expect(SUMMARY_POINTS.target_role).toEqual({ fresher: 20, entry: 20, experienced: 15, senior: 10 });
    expect(SUMMARY_POINTS.key_skills).toEqual({ fresher: 25, entry: 20, experienced: 15, senior: 10 });
    expect(SUMMARY_POINTS.background).toEqual({ fresher: 10, entry: 10, experienced: 20, senior: 25 });
    expect(SUMMARY_POINTS.achievement).toEqual({ fresher: 0, entry: 10, experienced: 20, senior: 25 });
    expect(SUMMARY_POINTS.no_filler).toEqual({ fresher: 10, entry: 10, experienced: 10, senior: 10 });
    expect(EDUCATION_POINTS.recent_degree).toEqual({ fresher: 14, entry: 20, experienced: 30, senior: 40 });
    expect(EDUCATION_POINTS.recent_college).toEqual({ fresher: 14, entry: 18, experienced: 25, senior: 35 });
    expect(EDUCATION_POINTS.recent_years).toEqual({ fresher: 12, entry: 14, experienced: 20, senior: 25 });
    expect(EDUCATION_POINTS.recent_cgpa).toEqual({ fresher: 10, entry: 8, experienced: 10, senior: 0 });
    expect(EDUCATION_POINTS.twelfth_institution).toEqual({ fresher: 14, entry: 12, experienced: 5, senior: 0 });
    expect(EDUCATION_POINTS.twelfth_years).toEqual({ fresher: 10, entry: 8, experienced: 3, senior: 0 });
    expect(EDUCATION_POINTS.twelfth_cgpa).toEqual({ fresher: 6, entry: 5, experienced: 2, senior: 0 });
    expect(EDUCATION_POINTS.tenth_school).toEqual({ fresher: 10, entry: 8, experienced: 3, senior: 0 });
    expect(EDUCATION_POINTS.tenth_years).toEqual({ fresher: 6, entry: 5, experienced: 2, senior: 0 });
    expect(EDUCATION_POINTS.tenth_cgpa).toEqual({ fresher: 4, entry: 2, experienced: 0, senior: 0 });
    expect(SKILL_POINTS.programming_languages).toEqual({ fresher: 30, entry: 25, experienced: 20, senior: 15 });
    expect(SKILL_POINTS.web).toEqual({ fresher: 20, entry: 20, experienced: 15, senior: 10 });
    expect(SKILL_POINTS.backend).toEqual({ fresher: 15, entry: 18, experienced: 20, senior: 20 });
    expect(SKILL_POINTS.frameworks).toEqual({ fresher: 15, entry: 15, experienced: 15, senior: 15 });
    expect(SKILL_POINTS.cloud).toEqual({ fresher: 5, entry: 7, experienced: 15, senior: 20 });
    expect(SKILL_POINTS.other).toEqual({ fresher: 15, entry: 15, experienced: 15, senior: 20 });
    expect(PROJECT_POINTS.count).toEqual({ fresher: 20, entry: 15, experienced: 10, senior: 10 });
    expect(PROJECT_POINTS.tech_stack).toEqual({ fresher: 20, entry: 20, experienced: 20, senior: 20 });
    expect(PROJECT_POINTS.name_bullets).toEqual({ fresher: 20, entry: 20, experienced: 20, senior: 15 });
    expect(PROJECT_POINTS.action_verbs).toEqual({ fresher: 10, entry: 10, experienced: 10, senior: 10 });
    expect(PROJECT_POINTS.result).toEqual({ fresher: 15, entry: 20, experienced: 25, senior: 30 });
    expect(PROJECT_POINTS.link).toEqual({ fresher: 15, entry: 15, experienced: 15, senior: 15 });
    expect(INTERNSHIP_POINTS).toEqual({ name: 25, duration: 15, dates: 20, action_verbs: 25, results: 15 });
    expect(WORK_POINTS.title).toEqual({ entry: 10, experienced: 8, senior: 5 });
    expect(WORK_POINTS.company).toEqual({ entry: 10, experienced: 7, senior: 5 });
    expect(WORK_POINTS.dates).toEqual({ entry: 10, experienced: 10, senior: 5 });
    expect(WORK_POINTS.bullets).toEqual({ entry: 15, experienced: 10, senior: 10 });
    expect(WORK_POINTS.action_verbs).toEqual({ entry: 20, experienced: 15, senior: 10 });
    expect(WORK_POINTS.results).toEqual({ entry: 20, experienced: 25, senior: 25 });
    expect(WORK_POINTS.technologies).toEqual({ entry: 15, experienced: 15, senior: 10 });
    expect(WORK_POINTS.leadership).toEqual({ entry: 0, experienced: 10, senior: 30 });
    expect(CERTIFICATE_POINTS.count).toEqual({ fresher: 40, entry: 35, experienced: 30, senior: 25 });
    expect(CERTIFICATE_POINTS.name).toEqual({ fresher: 20, entry: 20, experienced: 25, senior: 25 });
    expect(CERTIFICATE_POINTS.issuer).toEqual({ fresher: 20, entry: 25, experienced: 25, senior: 30 });
    expect(CERTIFICATE_POINTS.date).toEqual({ fresher: 20, entry: 20, experienced: 20, senior: 20 });
    expect(CUSTOM_POINTS).toEqual({ heading: 20, item_text: 40, item_detail: 30, dates: 10 });
  });
});

describe("professional year boundaries and date rules", () => {
  const now = new Date(2026, 10, 17);

  it("classifies exactly 0, 2, and 5 years on the approved boundaries", () => {
    expect(calculateProfessionalYears(resume(), now).level).toBe("fresher");
    const entry = calculateProfessionalYears(resume({
      professional_experience: [{ job_title: "Analyst", company: "Ada Labs", dates: "Jan 2024 - Nov 2025", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] }],
    }), now);
    expect(entry.uniqueMonths).toBe(23);
    expect(entry.level).toBe("entry");
    const experienced = calculateProfessionalYears(resume({
      professional_experience: [{ job_title: "Analyst", company: "Ada Labs", dates: "Jan 2024 - Dec 2025", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] }],
    }), now);
    expect(experienced.uniqueMonths).toBe(24);
    expect(experienced.years).toBe(2);
    expect(experienced.level).toBe("experienced");
    const stillExperienced = calculateProfessionalYears(resume({
      professional_experience: [{ job_title: "Analyst", company: "Ada Labs", dates: "Jan 2020 - Nov 2024", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] }],
    }), now);
    expect(stillExperienced.uniqueMonths).toBe(59);
    expect(stillExperienced.level).toBe("experienced");
    const senior = calculateProfessionalYears(resume({
      professional_experience: [{ job_title: "Analyst", company: "Ada Labs", dates: "Jan 2020 - Dec 2024", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] }],
    }), now);
    expect(senior.uniqueMonths).toBe(60);
    expect(senior.years).toBe(5);
    expect(senior.level).toBe("senior");
  });

  it("counts inclusive months once, extends present through the current month, and invents nothing", () => {
    const counted = calculateProfessionalYears(resume({
      professional_experience: [
        { job_title: "Engineer", company: "Ada Labs", dates: "Jan 2020 - Jun 2021", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
        { job_title: "Engineer", company: "Babbage", dates: "Mar 2021 - Dec 2022", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
        { job_title: "Intern", company: "Campus", dates: "Jan 2019 - Dec 2019", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
        { job_title: "", company: "", dates: "", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
      ],
      internship_experience: [{ company: "Campus", role: "Intern", dates: "Jan 2019 - Dec 2019", technologies: [], skills: [], responsibilities: [], projects: [], achievements: [], measurable_results: [] }],
    }), now);
    expect(counted.uniqueMonths).toBe(36);
    expect(counted.meaningfulCount).toBe(2);
    expect(counted.missingDates).toBe(false);

    const touching = calculateProfessionalYears(resume({
      professional_experience: [
        { job_title: "Engineer", company: "Ada Labs", dates: "Jan 2020 - Mar 2020", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
        { job_title: "Engineer", company: "Babbage", dates: "Apr 2020 - Jun 2020", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
      ],
    }), now);
    expect(touching.uniqueMonths).toBe(6);

    const present = calculateProfessionalYears(resume({
      professional_experience: [{ job_title: "Engineer", company: "Ada Labs", dates: "Feb 2025 - Present", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] }],
    }), now);
    expect(present.uniqueMonths).toBe(22);

    const missing = calculateProfessionalYears(resume({
      professional_experience: [
        { job_title: "Engineer", company: "Ada Labs", dates: "2020 - 2022", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
        { job_title: "Mathematician", company: "", dates: "", responsibilities: ["Proved a published result"], technologies: [], projects: [], achievements: [], measurable_results: [] },
      ],
    }), now);
    expect(missing.uniqueMonths).toBe(0);
    expect(missing.years).toBe(0);
    expect(missing.level).toBe("fresher");
    expect(missing.missingDates).toBe(true);
    expect(missing.meaningfulCount).toBe(2);
  });

  it("parses day-precision dates, compact ranges, and mixed valid and invalid ranges", () => {
    const iso = calculateProfessionalYears(resume({
      professional_experience: [{ job_title: "Engineer", company: "Ada Labs", dates: "2020-01-15 - 2020-03-01", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] }],
    }), now);
    expect(iso.uniqueMonths).toBe(3);
    expect(iso.missingDates).toBe(false);

    const compact = calculateProfessionalYears(resume({
      professional_experience: [{ job_title: "Engineer", company: "Ada Labs", dates: "Jan 2020-Present", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] }],
    }), now);
    expect(compact.uniqueMonths).toBe(83);
    expect(compact.missingDates).toBe(false);

    const overlap = calculateProfessionalYears(resume({
      professional_experience: [
        { job_title: "Engineer", company: "Ada Labs", dates: "2020-01-15 - 2020-06-01", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
        { job_title: "Engineer", company: "Babbage", dates: "2020-03-01 - 2020-08-15", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
      ],
    }), now);
    expect(overlap.uniqueMonths).toBe(8);

    const mixed = calculateProfessionalYears(resume({
      professional_experience: [
        { job_title: "Engineer", company: "Ada Labs", dates: "2020-01-15 - 2020-03-15", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
        { job_title: "Engineer", company: "Babbage", dates: "2020 - 2022", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
        { job_title: "Engineer", company: "Charles", dates: "2020-02-31 - 2020-04-01", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
      ],
    }), now);
    expect(mixed.uniqueMonths).toBe(3);
    expect(mixed.missingDates).toBe(true);
    expect(mixed.years).toBe(0.25);
  });
});

describe("section scoring", () => {
  it("drops an empty portfolio and CGPA and rescales the remaining points", () => {
    const canonical = resume({
      contact_information: {
        full_name: { value: "Ada Lovelace" },
        email: { value: "ada@analytical.example" },
        phone: { value: "+1 555 0100" },
        linkedin: { value: "https://linkedin.com/in/ada" },
        github: { value: "https://github.com/ada" },
        location: { value: "London" },
      },
      education: [{ degree: "BSc Mathematics", institution: "University of London", graduation_year: "1840" }],
    });
    const result = scoreConfirmedResume(canonical, "fresher", judgmentsFor(canonical, "fresher", true));
    expect(applicable(result, "contact.portfolio")).toBe(false);
    expect(result.sectionScores.contact.score).toBe(100);
    expect(applicable(result, "education.recent_cgpa")).toBe(false);
    expect(applicable(result, "education.twelfth_institution")).toBe(false);
    expect(applicable(result, "education.tenth_school")).toBe(false);
    expect(earned(result, "education.recent_degree")).toBe(14);
    expect(result.sectionScores.education.score).toBe(70);
    expect(result.sectionScores.education.applicable).toBe(40);
  });

  it("scores a missing required section as zero and ignores placeholder text", () => {
    const canonical = resume({
      contact_information: { full_name: { value: "Company" }, email: { value: "n/a" } },
    });
    const result = scoreConfirmedResume(canonical, "senior", UNAVAILABLE_QUALITATIVE);
    expect(earned(result, "contact.name")).toBe(0);
    expect(result.sectionScores.projects.score).toBe(0);
    expect(result.sectionScores.internship.weight).toBe(0);
  });

  it("removes unavailable AI checks from the denominator and caps the custom bonus", () => {
    const canonical = resume({
      professional_summary: {
        raw_text: "Analytical engine designer with ten years of published notes on computation and applied mathematics for scientific laboratories, universities, and public research offices across Europe today and beyond with careful proofs included.",
        target_role: "Mathematician",
        technical_skills_mentioned: ["Algebra", "Mechanics"],
        generic_statements: [],
      },
      custom_sections: [{ title: "Papers", section_type: "key_value", items: ["Note: Bernoulli numbers | 2024"], content: "https://example.com/notes" }],
    });
    const unavailable = scoreConfirmedResume(canonical, "fresher", UNAVAILABLE_QUALITATIVE);
    expect(unavailable.aiEvaluation).toBe("unavailable");
    expect(applicable(unavailable, "summary.background")).toBe(false);
    expect(applicable(unavailable, "summary.no_filler")).toBe(false);
    expect(unavailable.sectionScores.summary.score).toBe(100);
    expect(unavailable.customBonus).toBe(3);
    expect(unavailable.overallScore).toBeLessThanOrEqual(100);

    const passing = scoreConfirmedResume(canonical, "fresher", judgmentsFor(canonical, "fresher", true));
    expect(passing.customBonus).toBe(3);
    expect(passing.overallScore).toBeLessThanOrEqual(100);
  });

  it("redistributes Entry weights only when meaningful work is absent", () => {
    const empty = scoreConfirmedResume(resume(), "entry", UNAVAILABLE_QUALITATIVE);
    expect(empty.redistributed).toBe(true);
    expect(empty.weights.work).toBeUndefined();
    expect(empty.weights.contact).toBeCloseTo(5 * (100 / 86));
    expect(Object.values(empty.weights).reduce((sum, value) => sum + value, 0)).toBeCloseTo(100);

    const fresher = scoreConfirmedResume(resume(), "fresher", UNAVAILABLE_QUALITATIVE);
    expect(fresher.redistributed).toBe(false);
    expect(fresher.weights.contact).toBe(6);

    const withBlankCompany = resume({
      professional_experience: [{
        job_title: "Mathematician",
        company: "",
        dates: "Jan 2024 - Jun 2024",
        responsibilities: ["Proved one result", "Published the note", "Reviewed the proof"],
        technologies: ["Algebra"],
        projects: [],
        achievements: [],
        measurable_results: [],
      }],
    });
    const entry = scoreConfirmedResume(withBlankCompany, "entry", judgmentsFor(withBlankCompany, "entry", true));
    expect(entry.redistributed).toBe(false);
    expect(entry.weights.work).toBe(14);
    expect(earned(entry, "work.company")).toBe(0);
    expect(earned(entry, "work.title")).toBe(10);
  });

  it("averages projects, work, internships, and certificates, and applies count targets once", () => {
    const canonical = resume({
      projects: [
        { name: "Engine", technologies: ["Algebra"], original_description: "Built the mill\nPrinted the tables", url: "https://example.com/engine" },
        { name: "Notes", technologies: ["Mechanics"], original_description: "Collected observations\nShared the method", url: "" },
      ],
      professional_experience: [
        { job_title: "Analyst", company: "Ada Labs", dates: "Jan 2023 - Jun 2023", responsibilities: ["One", "Two", "Three"], technologies: ["Algebra"], projects: [], achievements: [], measurable_results: [] },
        { job_title: "", company: "Babbage", dates: "Jul 2023 - Dec 2023", responsibilities: ["One", "Two", "Three"], technologies: ["Mechanics"], projects: [], achievements: [], measurable_results: [] },
        { job_title: "", company: "", dates: "", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] },
      ],
      internship_experience: [
        { company: "Campus", role: "Intern", dates: "Jan 2022 - Jun 2022", duration: "6 months", technologies: [], skills: [], responsibilities: [], projects: [], achievements: [], measurable_results: [] },
        { company: "", role: "", dates: "", technologies: [], skills: [], responsibilities: [], projects: [], achievements: [], measurable_results: [] },
      ],
      certifications: [
        { name: "Analysis", issuer: "Royal Society", date: "Jun 2024", related_skills: [] },
        { name: "Mechanics", issuer: "", year: "2023", related_skills: [] },
      ],
    });
    const result = scoreConfirmedResume(canonical, "entry", judgmentsFor(canonical, "entry", true));
    expect(earned(result, "projects.count")).toBe(15);
    expect(earned(result, "projects.link")).toBe(7.5);
    expect(earned(result, "work.title")).toBe(5);
    expect(earned(result, "internship.name")).toBe(25);
    expect(earned(result, "certificates.count")).toBe(35);
    expect(earned(result, "certificates.issuer")).toBe(12.5);
    expect(result.checks.filter((check) => check.id === "certificates.count")).toHaveLength(1);
    expect(result.checks.filter((check) => check.id === "projects.count")).toHaveLength(1);
  });

  it("preserves every skill and scores the 0, 1, 2, and 3 thresholds", () => {
    const canonical = resume({
      skills: {
        categorized: {
          languages: ["Python"],
          frontend: ["React"],
          backend: ["Node"],
          Frameworks: ["Express"],
          cloud: ["AWS", "GCP"],
          database: ["PostgreSQL", "Redis", "SQLite"],
        },
        normalized: ["Python", "Obscure Tool"],
        evidence: [],
      },
    });
    const mapped = mapExtractedSkills(canonical);
    expect(mapped.categories.programming_languages).toEqual(["Python"]);
    expect(mapped.categories.web).toEqual(["React"]);
    expect(mapped.categories.backend).toEqual(["Node", "Express"]);
    expect(mapped.categories.frameworks).toEqual(["React", "Express"]);
    expect(mapped.categories.cloud).toEqual(["AWS", "GCP"]);
    expect(mapped.categories.other).toEqual(expect.arrayContaining(["PostgreSQL", "Redis", "SQLite", "Obscure Tool"]));
    expect(mapped.preservedCount).toBe(12);

    const result = scoreConfirmedResume(canonical, "fresher", UNAVAILABLE_QUALITATIVE);
    if (result.scoringVersion >= 2) {
      expect(earned(result, "skills.programming_languages")).toBeCloseTo(12, 1);
      expect(earned(result, "skills.web")).toBeCloseTo(8, 1);
      expect(earned(result, "skills.backend")).toBeCloseTo(10.5, 1);
      expect(earned(result, "skills.frameworks")).toBeCloseTo(10.5, 1);
      expect(earned(result, "skills.cloud")).toBeCloseTo(3.5, 1);
      expect(earned(result, "skills.other")).toBe(15);
    } else {
      expect(earned(result, "skills.programming_languages")).toBe(30);
      expect(earned(result, "skills.web")).toBe(20);
      expect(earned(result, "skills.backend")).toBe(15);
      expect(earned(result, "skills.frameworks")).toBe(15);
      expect(earned(result, "skills.cloud")).toBe(5);
      expect(earned(result, "skills.other")).toBe(15);
    }
  });

  it("caps a perfect fresher score at 100 after the custom bonus", () => {
    const canonical = resume({
      contact_information: {
        full_name: { value: "Ada Lovelace" },
        email: { value: "ada@analytical.example" },
        phone: { value: "+1 555 0100" },
        linkedin: { value: "https://linkedin.com/in/ada" },
        github: { value: "https://github.com/ada" },
        location: { value: "London" },
        portfolio: { value: "https://ada.example" },
      },
      professional_summary: {
        raw_text: Array.from({ length: 40 }, (_, index) => (index === 0 ? "Mathematician" : "analysis")).join(" "),
        target_role: "Mathematician",
        technical_skills_mentioned: ["Algebra", "Mechanics"],
        generic_statements: [],
      },
      education: [
        { degree: "BSc Mathematics", institution: "University of London", graduation_year: "2020", cgpa: "8.5" },
        { degree: "12th", institution: "City School", graduation_year: "2016", cgpa: "91" },
        { degree: "10th", institution: "Town School", graduation_year: "2014", cgpa: "95" },
      ],
      skills: {
        categorized: {
          languages: ["Python", "Go", "Java"],
          frontend: ["React", "HTML", "CSS"],
          backend: ["Node", "Express", "Postgres"],
          frameworks: ["Next", "Nest", "Django"],
          cloud: ["AWS", "GCP", "Azure"],
          tools: ["Git", "Docker", "Linux"],
        },
        normalized: [],
        evidence: [],
      },
      projects: [1, 2, 3].map((index) => ({
        name: `Engine ${index}`,
        technologies: ["TypeScript"],
        original_description: "Designed the service\nShipped the release\nMeasured the result",
        url: `https://example.com/engine-${index}`,
      })),
      internship_experience: [{
        company: "Campus",
        role: "Engineer",
        dates: "Jan 2024 - Jun 2024",
        duration: "6 months",
        technologies: [],
        skills: [],
        responsibilities: [],
        projects: [],
        achievements: [],
        measurable_results: [],
      }],
      certifications: [1, 2, 3].map((index) => ({
        name: `Certificate ${index}`,
        issuer: "Royal Society",
        date: "Jun 2024",
        related_skills: [],
      })),
      custom_sections: [{ title: "Papers", section_type: "key_value", items: ["Note: Bernoulli | 2024"], content: "https://example.com/notes" }],
    });
    const result = scoreConfirmedResume(canonical, "fresher", judgmentsFor(canonical, "fresher", true));
    expect(result.customBonus).toBe(3);
    expect(result.overallScore).toBe(100);
  });

  it("treats blank certificates and awards as optional for an experienced resume", () => {
    const canonical = resume({
      contact_information: {
        full_name: { value: "Shoubhik Pan" },
        email: { value: "shoubhik@example.com" },
        phone: { value: "+91 98765 43210" },
        linkedin: { value: "https://linkedin.com/in/shoubhik" },
        github: { value: "https://github.com/shoubhik" },
        location: { value: "Hyderabad, India" },
      },
      professional_summary: {
        raw_text: "Full stack developer with four years of experience building web applications in React, Node.js, and PostgreSQL for product teams.",
        target_role: "Full Stack Developer",
        technical_skills_mentioned: ["React", "Node.js"],
        generic_statements: [],
      },
      education: [{ degree: "Bachelor of Technology in Computer Science Engineering", institution: "Malla Reddy College of Engineering and Technology", graduation_year: "2022" }],
      skills: {
        categorized: {
          languages: ["JavaScript", "TypeScript"],
          frontend: ["React"],
          backend: ["Node.js"],
          frameworks: ["Express"],
          cloud: ["AWS"],
          tools: ["Git", "PostgreSQL"],
        },
        normalized: [],
        evidence: [],
      },
      projects: [{
        name: "E commerce Platform",
        technologies: ["React", "Node.js"],
        original_description: "Designed the storefront and checkout\nBuilt the admin panel for orders\nShipped the payment flow",
      }],
      professional_experience: [{
        job_title: "Full Stack Developer",
        company: "Hawkessense",
        dates: "Jan 2022 - Present",
        responsibilities: ["Built the recruitment product", "Shipped CRUD modules for openings", "Worked with the team on releases"],
        technologies: [],
        projects: [],
        achievements: [],
        measurable_results: [],
      }],
    });
    const result = scoreConfirmedResume(canonical, "experienced", UNAVAILABLE_QUALITATIVE);
    expect(result.weights.certificates).toBeUndefined();
    expect(result.sectionScores.certificates.optional).toBe(true);
    expect(applicable(result, "certificates.count")).toBe(false);
    expect(result.issues.some((issue) => issue.section === "certificates")).toBe(false);
    expect(result.achievementsBonus).toBe(0);
    expect(applicable(result, "education.twelfth_institution")).toBe(false);
    expect(applicable(result, "projects.link")).toBe(false);
    expect(result.overallScore).toBeGreaterThanOrEqual(75);
    expect(result.overallScore).toBeLessThanOrEqual(100);

    const measured = resume({
      ...canonical,
      professional_experience: [{
        ...canonical.professional_experience[0],
        responsibilities: ["Built the recruitment product", "Cut screening time by 30%", "Shipped CRUD modules for 12 hiring teams"],
        measurable_results: ["30%"],
      }],
    });
    const withMetrics = scoreConfirmedResume(measured, "experienced", UNAVAILABLE_QUALITATIVE);
    expect(withMetrics.overallScore).toBeGreaterThanOrEqual(80);
    expect(withMetrics.overallScore).toBeGreaterThanOrEqual(result.overallScore);

    const listed = resume({
      ...canonical,
      certifications: [{ name: "AWS Cloud Practitioner", issuer: "Amazon Web Services", date: "Jun 2024", related_skills: [] }],
    });
    const withCertificate = scoreConfirmedResume(listed, "experienced", UNAVAILABLE_QUALITATIVE);
    expect(withCertificate.weights.certificates).toBe(6);
    expect(withCertificate.sectionScores.certificates.optional).toBe(false);
  });

  it("does not score internship content for Experienced or Senior", () => {
    const canonical = resume({
      internship_experience: [{ company: "Campus", role: "Intern", dates: "Jan 2024 - Jun 2024", duration: "6 months", technologies: [], skills: [], responsibilities: ["Built a tool"], projects: [], achievements: [], measurable_results: [] }],
    });
    const experienced = scoreConfirmedResume(canonical, "experienced", judgmentsFor(canonical, "experienced", true));
    expect(experienced.checks.some((check) => check.id.startsWith("internship."))).toBe(false);
    expect(experienced.sectionScores.internship.weight).toBe(0);
  });
});

describe("visible skills are not reported as missing", () => {
  it("scores an early resume in the 70s without asking for skills that are already listed", () => {
    const canonical = resume({
      contact_information: {
        full_name: { value: "Sanjana Sripati" },
        email: { value: "sanjana@example.com" },
        phone: { value: "+91 98765 43210" },
        linkedin: { value: "https://linkedin.com/in/sanjana" },
        github: { value: "https://github.com/sanjana" },
        location: { value: "Pune, India" },
      },
      professional_summary: {
        raw_text: "Python intern who builds web applications with Java, TypeScript, and React. Comfortable with MySQL, HTML, CSS, and JavaScript, and with shipping small features from a campus project into a production internship.",
        target_role: "Python Intern",
        technical_skills_mentioned: ["Python", "React"],
        generic_statements: [],
      },
      education: [
        { degree: "B.Tech Computer Science", institution: "Savitribai Phule Pune University", graduation_year: "2026", cgpa: "8.4" },
      ],
      skills: {
        categorized: {
          "Programming Languages": ["Python", "Java", "Typescript", "Java"],
          "Frontend Technologies": ["HTML", "CSS", "JavaScript", "React"],
          "Databases & Storage": ["MySQL"],
          "Cloud Platforms": ["GCP"],
        },
        normalized: [],
        evidence: [],
      },
      projects: [
        {
          name: "Student Data Analysis",
          technologies: ["Python", "Java"],
          original_description: "Implemented a frontend using HTML, CSS, JavaScript, and React\nDeveloped backend logic using Java\nImproved classification accuracy from 69% to 82%",
          url: "https://github.com/sanjana/student-data",
        },
        {
          name: "Dual-Teacher Model",
          technologies: ["Python"],
          original_description: "Built a closed-loop learning system\nVisualized academic trends with dynamic graphs\nRaised model accuracy by 13%",
          url: "https://github.com/sanjana/dual-teacher",
        },
      ],
      internship_experience: [{
        company: "Miracle Software Systems",
        role: "Python intern",
        dates: "Jan 2025 - Jun 2025",
        duration: "6 months",
        technologies: ["Python"],
        skills: [],
        responsibilities: ["Implemented internal tools for the data team", "Improved a reporting query by 12%"],
        projects: [],
        achievements: [],
        measurable_results: [],
      }],
    });

    const result = scoreConfirmedResume(canonical, "fresher", UNAVAILABLE_QUALITATIVE);
    const tips = result.issues.map((issue) => `${issue.title} ${issue.description} ${issue.recommendation}`).join("\n");
    expect(tips).not.toMatch(/\bmissing\b.*\b(python|typescript)\b/i);
    expect(result.issues.some((issue) => issue.code === "skills.programming_languages")).toBe(false);
    expect(result.issues.some((issue) => issue.code === "skills.web")).toBe(false);
    if (result.scoringVersion < 2) {
      expect(result.issues.some((issue) => issue.code === "skills.frameworks")).toBe(false);
      expect(result.issues.some((issue) => issue.code === "skills.cloud")).toBe(false);
    }
    expect(result.overallScore).toBeGreaterThanOrEqual(70);
    expect(result.overallScore).toBeLessThan(90);
  });
});

describe("confirmation gate", () => {
  it("leaves the score empty until a level is confirmed and does not replace an unconfirmed score", () => {
    const canonical = resume({
      professional_experience: [{ job_title: "Engineer", company: "Ada Labs", dates: "Jan 2024 - Dec 2025", responsibilities: [], technologies: [], projects: [], achievements: [], measurable_results: [] }],
    });
    const pending = awaitingConfirmation(canonical, new Date(2026, 10, 17));
    expect(pending.atsScore).toBeNull();
    expect(pending.scoreStatus).toBe("awaiting_confirmation");
    expect(pending.recommendedExperienceLevel).toBe("experienced");
    expect(scoreIfConfirmed(canonical, null, UNAVAILABLE_QUALITATIVE, 42)).toEqual({ updated: false, atsScore: 42, scored: null });
    const confirmed = scoreIfConfirmed(canonical, "senior", UNAVAILABLE_QUALITATIVE, 42);
    expect(confirmed.updated).toBe(true);
    expect(confirmed.atsScore).not.toBe(42);
  });
});

describe("scoring copy and internship classification", () => {
  const now = new Date(2026, 10, 17);

  it("keeps technologies when the scoring copy is built from relational rows", () => {
    const canonical = resume({
      professional_experience: [{
        job_title: "Engineer",
        company: "Ada Labs",
        dates: "Jan 2024 - Dec 2025",
        responsibilities: ["Shipped billing", "Led reviews", "Cut latency"],
        technologies: ["TypeScript", "PostgreSQL"],
        projects: [],
        achievements: [],
        measurable_results: [],
      }],
    });
    const before = scoreConfirmedResume(canonical, "experienced", UNAVAILABLE_QUALITATIVE);
    const copy = canonicalForScoring(canonical, {
      experiences: [{
        jobTitle: "Engineer",
        company: "Ada Labs",
        startDate: new Date("2024-01-01T00:00:00.000Z"),
        endDate: new Date("2025-12-01T00:00:00.000Z"),
        currentlyWorking: false,
        bulletPoints: ["Shipped billing", "Led reviews", "Cut latency"],
      }],
    });
    expect(copy.professional_experience[0].technologies).toEqual(["TypeScript", "PostgreSQL"]);
    const after = scoreConfirmedResume(copy, "experienced", UNAVAILABLE_QUALITATIVE);
    expect(earned(after, "work.technologies")).toBe(earned(before, "work.technologies"));
    expect(earned(after, "work.technologies")).toBeGreaterThan(0);
  });

  it("scores a clearly identified internship without treating it as employment", () => {
    const canonical = resume({
      professional_experience: [
        {
          job_title: "Software Engineering Intern",
          company: "Ada Labs",
          employment_type: "Internship",
          dates: "Jan 2024 - Jun 2024",
          responsibilities: ["Built the parser"],
          technologies: ["Python"],
          projects: [],
          achievements: [],
          measurable_results: [],
          description: "Shipped the parser",
        },
        {
          job_title: "Internal Tools Engineer",
          company: "Babbage",
          dates: "Jul 2024 - Dec 2024",
          responsibilities: ["Shipped billing"],
          technologies: ["Go"],
          projects: [],
          achievements: [],
          measurable_results: [],
        },
      ],
    });
    const years = calculateProfessionalYears(canonical, now);
    expect(years.uniqueMonths).toBe(6);
    expect(years.meaningfulCount).toBe(1);
    const separated = scoringExperience(canonical);
    expect(separated.professional).toHaveLength(1);
    expect(separated.professional[0].job_title).toBe("Internal Tools Engineer");
    expect(separated.internships).toHaveLength(1);
    expect(separated.internships[0].technologies).toEqual(["Python"]);
    expect(separated.internships[0].responsibilities).toEqual(["Built the parser"]);
    expect(canonical.professional_experience).toHaveLength(2);

    const scored = scoreConfirmedResume(canonical, "entry", UNAVAILABLE_QUALITATIVE);
    expect(earned(scored, "internship.name")).toBe(INTERNSHIP_POINTS.name);
    expect(earned(scored, "work.title")).toBe(WORK_POINTS.title.entry);
    expect(scored.checks.filter((check) => check.id === "work.title")).toHaveLength(1);
  });
});

describe("ATS scoring v2 fresher experience pool", () => {
  it("scores meaningful fresher jobs in the experience slot and marks work as not optional", () => {
    const canonical = resume({
      professional_experience: [{
        job_title: "Developer",
        company: "Acme",
        dates: "Jan 2023 - Dec 2023",
        responsibilities: ["Shipped billing"],
        technologies: [],
        projects: [],
        achievements: [],
        measurable_results: [],
      }],
    });
    const empty = scoreConfirmedResume(resume(), "fresher", UNAVAILABLE_QUALITATIVE);
    const withJob = scoreConfirmedResume(canonical, "fresher", UNAVAILABLE_QUALITATIVE);
    expect(withJob.scoringVersion).toBeGreaterThanOrEqual(2);
    expect(withJob.overallScore).toBeGreaterThan(empty.overallScore);
    expect(withJob.sectionScores.work.optional).toBe(false);
    expect(earned(withJob, "internship.name")).toBeGreaterThan(0);
  });
});
