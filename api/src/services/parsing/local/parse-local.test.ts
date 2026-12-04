import { describe, expect, it } from "vitest";
import { assemble } from "../v2/assemble";
import { v2ToCanonical } from "../v2/adapter";
import { checkAssignments } from "../v2/validate";
import type { ExtractedDocument, ExtractedLine } from "../v2/types";
import { detectHeadings } from "./headings";
import { readContact } from "./contact";
import { buildExperience } from "./entries";
import { experienceFields, projectFields } from "./fields";
import { parseLocal } from "./parse-local";
import { scoreConfidence } from "./confidence";
import { calculateProfessionalYears } from "@/services/ats/experience-years";
import { readEducationIdentity } from "../v2/education-fields";
import { normalizeLines } from "../v2/normalize-lines";
import { findDateRange, formatDateRange } from "../v2/text-utils";
import { matchSectionKeyword } from "./keywords";

type Spec = string | (Partial<ExtractedLine> & { text: string });

function makeDoc(specs: Spec[]): ExtractedDocument {
  const lines = specs.map((spec, id) => {
    const s = typeof spec === "string" ? { text: spec } : spec;
    const letters = s.text.replace(/[^A-Za-z]/g, "");
    return {
      id,
      bullet: false,
      bold: false,
      caps: letters.length >= 3 && letters === letters.toUpperCase(),
      sizeRel: 0 as const,
      indentLevel: 0,
      x: 40,
      textX: 40,
      size: 10,
      page: 1,
      y: 100 + id * 14,
      lineHeight: 12,
      ...s,
      text: s.text,
    };
  });
  return { lines, links: [], pageCount: 1, source: "pdf" };
}

const H = (text: string): Spec => ({ text, bold: true });
const B = (text: string): Spec => ({ text, bullet: true });

const INDIAN_RESUME: Spec[] = [
  { text: "SANJANA SRIPATI", bold: true, sizeRel: 1 },
  "Hyderabad, India | sanjana@example.com | +91 98765 43210",
  "linkedin.com/in/sanjana",
  H("PROFESSIONAL SUMMARY"),
  "Software engineer with three years of experience building web applications in React and Node.",
  H("WORK EXPERIENCE"),
  { text: "Senior Software Engineer\tJan 2023 – Present", bold: true },
  "Acme Technologies Pvt Ltd, Hyderabad",
  B("Built a billing service that processes ten thousand invoices a day"),
  B("Reduced API latency by 30% with query caching"),
  { text: "Software Engineer\tJun 2021 – Dec 2022", bold: true },
  "Acme Technologies Pvt Ltd, Hyderabad",
  B("Migrated the reporting module to PostgreSQL"),
  H("INTERNSHIPS"),
  { text: "Web Development Intern | Nova Labs\tMay 2020 – Jul 2020", bold: true },
  B("Built landing pages with React"),
  H("KEY PROJECTS"),
  { text: "Customer Relationship Management (CRM) System", bold: true },
  "Tech Stack: Next.js, Node.js, PostgreSQL",
  "Client: Nagarjuna Steels",
  B("Developed the user module and the order APIs"),
  H("ACADEMIC DETAILS"),
  "GITAM University, B.tech in Computer Science\tAugust 2022 – April 2026",
  "CGPA: 8.6",
  "Narayana College, Intermediate (MPC)\tJul 2020 – May 2022",
  "Narayana Group of Schools\tApr 2019 – Jun 2020",
  H("TECHNICAL SKILLS"),
  "Languages: Python, Java, TypeScript",
  "Frameworks: React, Node.js",
  H("CERTIFICATIONS"),
  B("AWS Certified Cloud Practitioner"),
  H("EXTRA-CURRICULAR ACTIVITIES"),
  B("Led the college coding club"),
  H("DECLARATION"),
  "I hereby declare that the above information is true to the best of my knowledge and belief.",
];

describe("local resume parser: headings", () => {
  it("finds bold caps headings, colon headings, keyword-only headings, and Indian section names", () => {
    const doc = makeDoc([
      { text: "Ravi Kumar", sizeRel: 1 },
      H("ACADEMIC DETAILS"),
      "B.Tech, JNTU Hyderabad 2016 - 2020",
      "Technical Skills:",
      "Python, SQL",
      "Experience",
      "Analyst at Infosys 2020 - 2022",
      H("POSITIONS OF RESPONSIBILITY"),
      B("Class representative"),
    ]);
    const kinds = detectHeadings(doc.lines).map((h) => [h.lineId, h.kind]);
    expect(kinds).toEqual([[1, "education"], [3, "skills"], [5, "experience"], [7, "custom"]]);
  });

  it("treats a line in the same style as known headings as a custom heading", () => {
    const doc = makeDoc([
      { text: "Ravi Kumar", sizeRel: 1 },
      H("EDUCATION"),
      "B.Tech, JNTU Hyderabad 2016 - 2020",
      H("HACKATHONS"),
      B("Won Smart India Hackathon 2019"),
    ]);
    expect(detectHeadings(doc.lines).map((h) => [h.title, h.kind, h.keyword])).toEqual([
      ["EDUCATION", "education", true],
      ["HACKATHONS", "custom", false],
    ]);
  });

  it("does not turn the name line into a heading", () => {
    const doc = makeDoc([{ text: "RAVI KUMAR", bold: true, sizeRel: 1 }, "ravi@example.com", H("SKILLS"), "Python"]);
    expect(detectHeadings(doc.lines).map((h) => h.lineId)).toEqual([2]);
  });
});

describe("local resume parser: fields and entries", () => {
  it("reads the name from the top and skips contact lines", () => {
    const doc = makeDoc([{ text: "SANJANA SRIPATI", bold: true, sizeRel: 1 }, "Hyderabad, India | sanjana@example.com", "Full Stack Developer"]);
    const contact = readContact(doc.lines);
    expect(contact.fullName).toBe("SANJANA SRIPATI");
    expect(contact.location).toBe("Hyderabad, India");
    expect(contact.contactLineIds).toEqual([0, 1, 2]);
  });

  it("does not read a year range as a phone number", () => {
    const doc = makeDoc(["Ada Example", "Engineer at Northwind 2018 - 2022"]);
    expect(readContact(doc.lines).contactLineIds).toEqual([0]);
  });

  it("splits two roles at the same company into two jobs", () => {
    const doc = makeDoc([
      { text: "Senior Engineer\tJan 2023 – Present", bold: true },
      "Acme Technologies, Pune",
      B("Owned the payments service"),
      { text: "Engineer\tJun 2021 – Dec 2022", bold: true },
      "Acme Technologies, Pune",
      B("Built the admin portal"),
    ]);
    const jobs = buildExperience(doc.lines);
    expect(jobs.map((j) => [j.header.map((l) => l.id), j.bullets.map((l) => l.id)])).toEqual([
      [[0, 1], [2]],
      [[3, 4], [5]],
    ]);
    expect(experienceFields(jobs[0].header.map((l) => l.text), false)).toEqual({
      title: "Senior Engineer",
      company: "Acme Technologies",
      location: "Pune",
      type: "full_time",
    });
  });

  it("keeps unmarked wrapped bullets with their job", () => {
    const doc = makeDoc([
      "Developer at Zeta 2019 - 2021",
      "Built the onboarding flow for new merchants",
      "Improved test coverage to 85 percent",
    ]);
    const jobs = buildExperience(doc.lines);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].bullets.map((l) => l.id)).toEqual([1, 2]);
  });

  it("separates a project tech line from the client name", () => {
    expect(projectFields(["Customer Relationship Management (CRM) System", "Client: Nagarjuna Steels"])).toEqual({
      name: "Customer Relationship Management (CRM) System",
      organization: "Nagarjuna Steels",
    });
  });
});

describe("local resume parser: full resume", () => {
  const doc = makeDoc(INDIAN_RESUME);
  const { parse, confidence } = parseLocal(doc);

  it("assigns every line exactly once", () => {
    const check = checkAssignments(parse, doc.lines.length);
    expect(check.missing).toEqual([]);
    expect(check.duplicates).toEqual([]);
  });

  it("reads jobs, internships, projects, education, skills, and custom sections", () => {
    expect(parse.contact.fullName).toBe("SANJANA SRIPATI");
    expect(parse.summaryLineIds).toEqual([4]);
    expect(parse.experience.map((e) => [e.title, e.company, e.type])).toEqual([
      ["Senior Software Engineer", "Acme Technologies Pvt Ltd", "full_time"],
      ["Software Engineer", "Acme Technologies Pvt Ltd", "full_time"],
      ["Web Development Intern", "Nova Labs", "internship"],
    ]);
    expect(parse.projects).toHaveLength(1);
    expect(parse.projects[0]).toMatchObject({ name: "Customer Relationship Management (CRM) System", organization: "Nagarjuna Steels", techLineIds: [18], bulletLineIds: [20] });
    expect(parse.education.map((e) => e.headerLineIds)).toEqual([[22], [24], [25]]);
    expect(parse.skills).toHaveLength(2);
    expect(parse.certifications).toHaveLength(1);
    expect(parse.customSections.map((c) => [c.title, c.style])).toEqual([
      ["EXTRA-CURRICULAR ACTIVITIES", "bullets"],
      ["DECLARATION", "text"],
    ]);
    expect(confidence.overall).toBeGreaterThanOrEqual(0.8);
  });

  it("keeps every bullet and the Sanjana education lines in the final output", () => {
    const assembled = assemble(parse, doc, { parser: "v2-local", attempts: 0, parserVersion: "test" });
    const sourceBullets = doc.lines.filter((l) => l.bullet).map((l) => l.text);
    const outputText = JSON.stringify(assembled);
    for (const bullet of sourceBullets) expect(outputText).toContain(bullet);
    expect(assembled.education.map((e) => [e.institution, e.degree, e.fieldOfStudy])).toEqual([
      ["GITAM University", "B.tech", "Computer Science"],
      ["Narayana College", "Intermediate", "MPC"],
      ["Narayana Group of Schools", null, null],
    ]);
    expect(assembled.education[0].gpa).toBe("8.6");
    expect(assembled.unmatchedText).toEqual([]);

    const canonical = v2ToCanonical(assembled);
    expect(canonical.professional_experience.flatMap((j) => j.responsibilities)).toHaveLength(3);
    expect(canonical.internship_experience[0]?.responsibilities).toEqual(["Built landing pages with React"]);
    expect(canonical.projects[0]?.technologies).toEqual(["Next.js", "Node.js", "PostgreSQL"]);
  });

  it("reads a sidebar resume emitted column by column", () => {
    const sidebar = makeDoc([
      { text: "Priya Nair", sizeRel: 1, bold: true },
      "priya@example.com",
      H("SKILLS"),
      "React, Node.js",
      "SQL",
      H("EXPERIENCE"),
      { text: "Frontend Developer\tMar 2021 – Present", bold: true },
      "Zeta Technologies, Bengaluru",
      B("Built the merchant dashboard"),
      B("Cut bundle size by 40%"),
    ]);
    const result = parseLocal(sidebar).parse;
    expect(result.skills.flatMap((s) => s.lineIds)).toEqual([3, 4]);
    expect(result.experience[0].bulletLineIds).toEqual([8, 9]);
  });

  it("puts a line it cannot place into an Other section instead of dropping it", () => {
    const odd = makeDoc([
      { text: "Priya Nair", sizeRel: 1, bold: true },
      "priya@example.com",
      H("SKILLS"),
      "React",
    ]);
    const { parse: p } = parseLocal(odd);
    expect(checkAssignments(p, odd.lines.length).missing).toEqual([]);
  });
});

describe("local resume parser: experienced resume with pipe-separated headers", () => {
  const EXPERIENCED = makeDoc([
    { text: "Shoubhik Pan", bold: true, sizeRel: 1 },
    "Full Stack Developer | shoubhik@example.com | +91 9100000000",
    { text: "Experience", bold: true, sizeRel: 1 },
    "Software Developer & Team Lead | AIdeas Tech Solutions Pvt Ltd | Jan 2026 | Present",
    B("Leading the development team as Team Lead."),
    "Product Developer | KDigital Technologies Pvt Ltd | Jan 2025 | Jan 2026",
    B("Developed and delivered Loam and Root, a full-featured E-commerce web application."),
    "Full Stack Developer | Digital Edify Technologies Pvt Ltd | Oct 2023 | Jan 2025",
    B("Developed responsive UI components using React, Next.js, and TailwindCSS."),
    "Web / IT Intern | BASKETHUNT Pvt Ltd | Aug 2023 | Oct 2023",
    B("Integrated RocketChat for internal communication."),
    { text: "Education", bold: true, sizeRel: 1 },
    "Bachelor of Technology | Computer Science Engineering | Malla Reddy College of Engineering and Technology, Hyderabad | 2022",
  ]);

  it("starts a new job on every dated header, however long the line is", () => {
    const { parse: p, confidence } = parseLocal(EXPERIENCED);
    expect(p.experience.map((e) => [e.title, e.company, e.headerLineIds])).toEqual([
      ["Software Developer & Team Lead", "AIdeas Tech Solutions Pvt Ltd", [3]],
      ["Product Developer", "KDigital Technologies Pvt Ltd", [5]],
      ["Full Stack Developer", "Digital Edify Technologies Pvt Ltd", [7]],
      ["Web / IT Intern", "BASKETHUNT Pvt Ltd", [9]],
    ]);
    expect(confidence.overall).toBeGreaterThanOrEqual(0.8);
  });

  it("reads 'Jan 2025 | Jan 2026' as a full date range and counts the years", () => {
    const { parse } = parseLocal(EXPERIENCED);
    const canonical = v2ToCanonical(assemble(parse, EXPERIENCED, { parser: "v2-local", attempts: 0, parserVersion: "test" }));
    expect(canonical.professional_experience.map((j) => [j.dates, j.current_status])).toEqual([
      ["Jan 2026 - Present", true],
      ["Jan 2025 - Jan 2026", false],
      ["Oct 2023 - Jan 2025", false],
    ]);
    expect(canonical.internship_experience[0].dates).toBe("Aug 2023 - Oct 2023");
    const years = calculateProfessionalYears(canonical, new Date(2026, 11, 2));
    expect(years.level).toBe("experienced");
    expect(years.uniqueMonths).toBe(39);
  });

  it("reads the field of study between the degree and the college", () => {
    const { parse } = parseLocal(EXPERIENCED);
    const canonical = v2ToCanonical(assemble(parse, EXPERIENCED, { parser: "v2-local", attempts: 0, parserVersion: "test" }));
    expect(canonical.education[0]).toMatchObject({
      degree: "Bachelor of Technology",
      field_of_study: "Computer Science Engineering",
      institution: "Malla Reddy College of Engineering and Technology",
      graduation_year: "2022",
    });
  });

  it("reads bulleted project titles from the outline, with clients and plus-separated tech", () => {
    const P = (text: string): Spec => ({ text, bullet: true, indentLevel: 1 });
    const D = (text: string): Spec => ({ text, bullet: true, indentLevel: 4 });
    const doc = makeDoc([
      { text: "Shoubhik Pan", bold: true, sizeRel: 1 },
      "shoubhik@example.com",
      { text: "Projects", sizeRel: 1 },
      P("Customer Relationship Management (CRM) System | Nagarjuna Steels"),
      D("Developed the User Module and Contact Module with complete CRUD operations."),
      D("Tech Stack: Next.js + NodeJs + AG Grid + PostgreSQL"),
      P("E-commerce Platform | Loam and Root"),
      D("Designed and developed a full Ecommerce web application."),
      D("Tech Stack: Next.js + Supabase"),
      P("Multi-Level Marketing (MLM) Platform | AIdeas Tech Solutions"),
      D("Built a referral-based MLM system with multi-tier commission tracking."),
      D("Tech Stack: Next.js + Node.js + PostgreSQL + Redis + BullMQ"),
      { text: "Education", sizeRel: 1 },
      "Bachelor of Technology in Computer Science Engineering | Malla Reddy College of Engineering and Technology,",
      "Hyderabad | 2018 - 2022",
    ]);
    const { parse, confidence } = parseLocal(doc);
    expect(parse.projects.map((p) => [p.name, p.organization, p.headerLineIds, p.bulletLineIds, p.techLineIds])).toEqual([
      ["Customer Relationship Management (CRM) System", "Nagarjuna Steels", [3], [4], [5]],
      ["E-commerce Platform", "Loam and Root", [6], [7], [8]],
      ["Multi-Level Marketing (MLM) Platform", "AIdeas Tech Solutions", [9], [10], [11]],
    ]);
    expect(confidence.overall).toBeGreaterThanOrEqual(0.8);
    const canonical = v2ToCanonical(assemble(parse, doc, { parser: "v2-local", attempts: 0, parserVersion: "test" }));
    expect(canonical.projects[0].technologies).toEqual(["Next.js", "NodeJs", "AG Grid", "PostgreSQL"]);
    expect(canonical.education[0]).toMatchObject({ field_of_study: "Computer Science Engineering", graduation_year: "2022" });
  });

  it("lowers confidence when a project has bullets after its tech line", () => {
    const doc = makeDoc([
      { text: "Asha Rao", bold: true, sizeRel: 1 },
      "asha@example.com",
      { text: "Projects", sizeRel: 1 },
      "CRM System",
      B("Built the contact module."),
      "Tech Stack: Next.js + PostgreSQL",
      B("Designed a storefront."),
    ]);
    const { parse: p } = parseLocal(doc);
    p.projects = [{ name: "CRM System", organization: null, headerLineIds: [3], techLineIds: [5], bulletLineIds: [4, 6] }];
    const score = scoreConfidence(p, doc.lines, { headingCount: 1, unknownHeadings: 0, otherLines: 0 });
    expect(score.overall).toBeLessThan(0.8);
  });

  it("lowers confidence when a job bullet looks like a missed job header", () => {
    const { parse: p } = parseLocal(EXPERIENCED);
    p.experience[1].bulletLineIds.push(...p.experience[2].headerLineIds, ...p.experience[2].bulletLineIds);
    p.experience.splice(2, 1);
    const score = scoreConfidence(p, EXPERIENCED.lines, { headingCount: 2, unknownHeadings: 0, otherLines: 0 });
    expect(score.overall).toBeLessThan(0.8);
    expect(score.reasons.join(" ")).toMatch(/look like job headers/);
  });
});

describe("local resume parser: layouts from the sample resume folder", () => {
  const meta = { parser: "v2-local" as const, attempts: 0, parserVersion: "test" };
  const toCanonical = (doc: ExtractedDocument) => v2ToCanonical(assemble(parseLocal(doc).parse, doc, meta));

  it("keeps a full-time role that started as a trainee as one full-time job", () => {
    const doc = makeDoc([
      { text: "Meera Iyer", bold: true, sizeRel: 1 },
      "meera@example.com | +91 9000000001",
      { text: "EXPERIENCE", bold: true },
      { text: "Junior Software Engineer (Full-Time) / Trainee Intern\tMarch 2026 – Present", bold: true },
      "AIdeas Tech Solutions",
      "Trainee Intern: March 2026 – June 2026 | Full-Time: July 2026 – Present • Hyderabad, India",
      B("Engineered a resume evaluation system with Node.js and PostgreSQL."),
      B("Owned the React frontend of a CRM platform."),
      { text: "Full Stack Developer Intern\tJuly 2025 – December 2025", bold: true },
      "ExcelR, Hyderabad",
      B("Built a team project with React and Spring Boot."),
    ]);
    const { parse, confidence } = parseLocal(doc);
    expect(parse.experience.map((e) => e.headerLineIds[0])).toEqual([3, 8]);
    expect(confidence.overall).toBeGreaterThanOrEqual(0.8);
    const canonical = toCanonical(doc);
    expect(canonical.professional_experience).toHaveLength(1);
    expect(canonical.professional_experience[0].employment_type).toBe("full_time");
    expect(calculateProfessionalYears(canonical, new Date(2026, 11, 2)).level).toBe("entry");
  });

  it("moves projects listed inside a job into Projects, with the job's company", () => {
    const doc = makeDoc([
      { text: "Ravi Teja", bold: true, sizeRel: 1 },
      "ravi@example.com",
      { text: "EXPERIENCE", bold: true },
      { text: "AI/ML Full Stack Engineer | Tri Tech\tAugust 2025 – Present", bold: true },
      B("Built AI features across five products."),
      "Key Projects Delivered at Tri Tech:",
      { text: "ReferMeBuddy — Job Referral Platform", bold: true },
      "React.js, FastAPI, Python, PostgreSQL, Flutter / Android Web Wrapper",
      B("Built the referral matching service."),
      { text: "TriGlobal RCM — Healthcare Revenue Cycle Management", bold: true },
      "React.js, Modern CSS3",
      B("Built the claims dashboard."),
    ]);
    const { parse } = parseLocal(doc);
    expect(parse.experience).toHaveLength(1);
    expect(parse.projects.map((p) => [p.name, p.organization, p.techLineIds])).toEqual([
      ["ReferMeBuddy — Job Referral Platform", "Tri Tech", [7]],
      ["TriGlobal RCM — Healthcare Revenue Cycle Management", "Tri Tech", [10]],
    ]);
  });

  it("does not open a new job on a sub-heading inside a dated job", () => {
    const doc = makeDoc([
      { text: "Priya Nair", bold: true, sizeRel: 1 },
      "priya@example.com",
      { text: "PROFESSIONAL EXPERIENCE", bold: true },
      { text: "Programmer Analyst · Cognizant (Hyderabad, India)\tJan 2025 – Present", bold: true },
      "Backend & API Development",
      B("Developed Flask REST APIs for content management."),
      "Security & Code Quality",
      B("Implemented RBAC with privilege-escalation prevention."),
    ]);
    const { parse } = parseLocal(doc);
    expect(parse.experience).toHaveLength(1);
    expect(parse.experience[0]).toMatchObject({ title: "Programmer Analyst", company: "Cognizant", location: "Hyderabad, India" });
  });

  it("reads day-month-year dates written in brackets", () => {
    const range = findDateRange("Programmer Analyst [22-01-2025] – [04-07-2026]");
    expect(formatDateRange(range)).toBe("Jan 2025 - Jul 2026");
  });

  it("recognises letter-spaced headings", () => {
    expect(matchSectionKeyword("P RO F E S S I O N A L E X P E R I E N C E")).toBe("experience");
    expect(matchSectionKeyword("E D U C AT I O N")).toBe("education");
  });

  it("joins ❖ bullets and lines that wrap under the bullet mark", () => {
    const raw = (text: string, x: number, textX: number, y: number) => ({ text, bullet: null, x, textX, colX: 40, size: 10, bold: false, page: 1, y, lineHeight: 12 });
    const lines = normalizeLines([
      raw("❖ Developed backend logic for a time-tracking", 40, 52, 100),
      raw("system using Python", 40, 40, 112),
      raw("❖ Designed and integrated MySQL database.", 40, 52, 124),
    ], "pdf");
    expect(lines.map((l) => [l.text, l.bullet])).toEqual([
      ["Developed backend logic for a time-tracking system using Python", true],
      ["Designed and integrated MySQL database.", true],
    ]);
  });

  it("splits school-level and two-part degrees from the institution", () => {
    expect(readEducationIdentity("SSC · Sri Chaitanya High School")).toMatchObject({ degree: "SSC", institution: "Sri Chaitanya High School" });
    expect(readEducationIdentity("MCA - Master of Computer Applications | Data Science | Avanthi Degree & PG College")).toMatchObject({
      degree: "MCA - Master of Computer Applications",
      fieldOfStudy: "Data Science",
      institution: "Avanthi Degree & PG College",
    });
  });

  it("reads the name and location when they share lines with the headline and contacts", () => {
    const doc = makeDoc([
      { text: "Kiran Kumar Software Engineer | Backend Developer", bold: true, sizeRel: 1 },
      "kiran@example.com | 8100000000 | Hyderabad, India | https://linkedin.com/in/kiran",
      { text: "EXPERIENCE", bold: true },
    ]);
    const contact = readContact(doc.lines.slice(0, 2));
    expect(contact.fullName).toBe("Kiran Kumar");
    expect(contact.location).toBe("Hyderabad, India");
  });

  it("flags a PDF whose text layer overlaps so it gets reviewed", () => {
    const doc = makeDoc([
      { text: "Asha Rao", bold: true, sizeRel: 1 },
      "asha@example.com",
      { text: "EXPERIENCE", bold: true },
      { text: "Programmer Analyst | Cognizant\tJan 2025 – Present", bold: true },
      "Implemented layered security with trusted-domain• Enterprise AI Chatbot",
      "Raised the CAST code-health score [from X• Developed Flask REST APIs",
      "Production Support and Collaboration• hallucinations reduced",
    ]);
    const { confidence } = parseLocal(doc);
    expect(confidence.overall).toBeLessThan(0.8);
    expect(confidence.reasons.join(" ")).toMatch(/text layer overlaps/);
  });
});
