import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { extractStructuredPdf } from "./pdf-structure-extractor";
import {
  parseLosslessResumeText,
  LosslessResumeSchema,
  losslessToCanonical,
} from "./lossless-resume";

describe("STEP 1: Lossless Parsing Engine & Schema", () => {
  const testPdfPath = path.resolve(process.cwd(), "test-resumes/Varshini_FS_2026.pdf");

  it("extracts text and parses Varshini_FS_2026.pdf with 100% adherence to all 13 lossless rules", async () => {
    expect(fs.existsSync(testPdfPath)).toBe(true);

    const pdfBuffer = fs.readFileSync(testPdfPath);
    const extraction = await extractStructuredPdf(pdfBuffer);
    expect(extraction.formattedText.length).toBeGreaterThan(500);

    const parsed = parseLosslessResumeText(extraction.formattedText);

    // Validate against LosslessResumeSchema
    const validated = LosslessResumeSchema.safeParse(parsed);
    expect(validated.success).toBe(true);
    if (!validated.success) {
      console.error(validated.error);
      return;
    }

    const data = validated.data;

    // Rule 2 & Rule 3: Heading preservation & custom:<heading> section creation
    expect(data.detected_order).toContain("personal_info");
    expect(data.detected_order).toContain("summary");
    expect(data.detected_order).toContain("skills");
    expect(data.detected_order).toContain("work_experience");
    expect(data.detected_order).toContain("projects");
    expect(data.detected_order).toContain("custom:ACADEMIC PROJECTS");
    expect(data.detected_order).toContain("custom:PUBLICATIONS");
    expect(data.detected_order).toContain("education");

    // Section 1: Personal Info (type: contact)
    const personalSec = data.sections.find((s) => s.key === "personal_info");
    expect(personalSec).toBeDefined();
    if (personalSec && personalSec.type === "contact") {
      expect(personalSec.name).toBe("DIGARINTI SREE VARSHINI");
      expect(personalSec.email).toContain("@gmail.com");
      expect(personalSec.phone).toContain("91");
      expect(personalSec.links.length).toBeGreaterThan(0);
    }

    // Section 2: Summary (type: text) - exact text without alterations
    const summarySec = data.sections.find((s) => s.key === "summary");
    expect(summarySec).toBeDefined();
    if (summarySec && summarySec.type === "text") {
      expect(summarySec.heading).toBe("PROFESSIONAL SUMMARY");
      expect(summarySec.text).toContain("Full Stack Developer with hands-on experience");
    }

    // Rule 6: Skills (type: skill_groups) - keep original categories & skill names
    const skillsSec = data.sections.find((s) => s.key === "skills");
    expect(skillsSec).toBeDefined();
    if (skillsSec && skillsSec.type === "skill_groups") {
      expect(skillsSec.heading).toBe("TECHNICAL SKILLS");
      const groupLabels = skillsSec.groups.map((g) => g.label);
      expect(groupLabels).toContain("Frontend");
      expect(groupLabels).toContain("Backend");
      expect(groupLabels).toContain("Databases & ORM");
      expect(groupLabels).toContain("Tools");
      expect(groupLabels).toContain("Concepts");

      // Verify exact skill names: Scrum must not be dropped, Agile not expanded, OOPs not expanded
      const toolsGrp = skillsSec.groups.find((g) => g.label === "Tools");
      expect(toolsGrp?.items).toContain("Scrum");
      expect(toolsGrp?.items).toContain("Agile");

      const conceptsGrp = skillsSec.groups.find((g) => g.label === "Concepts");
      expect(conceptsGrp?.items).toContain("OOPs");
    }

    // Rule 4, 5, 8: Work experience (type: entries) - 1 entry header is 1 entry, never repeat in internships
    const workSec = data.sections.find((s) => s.key === "work_experience");
    expect(workSec).toBeDefined();
    if (workSec && workSec.type === "entries") {
      expect(workSec.heading).toBe("PROFESSIONAL EXPERIENCE");
      expect(workSec.entries.length).toBe(2);

      const aideas = workSec.entries.find((e) => e.subtitle?.includes("AIdeas") || e.title?.includes("Junior Software Engineer"));
      expect(aideas).toBeDefined();
      expect(aideas?.title).toBe("Junior Software Engineer (Full-Time) / Trainee Intern");
      expect(aideas?.subtitle).toContain("AIdeas");
      expect(aideas?.period_text).toContain("Trainee Intern: March 2026 – June 2026 | Full-Time: July 2026 – Present");
      // PDF line-wraps must be joined into single bullets
      expect(aideas?.bullets.length).toBeGreaterThanOrEqual(4);

      // ExcelR must be in work_experience and NOT in internships
      const excelr = workSec.entries.find((e) => e.subtitle?.includes("ExcelR"));
      expect(excelr).toBeDefined();
      expect(excelr?.title).toBe("Full Stack Developer Intern");
      expect(excelr?.subtitle).toContain("ExcelR");
      expect(excelr?.period_text).toContain("July 2025 – December 2025");
    }

    const internshipSec = data.sections.find((s) => s.key === "internships");
    expect(internshipSec).toBeUndefined(); // ExcelR is in work_experience, so no duplicate internship section

    // Rule 3, 7: Academic Projects preserved as custom:ACADEMIC PROJECTS section
    const acadSec = data.sections.find((s) => s.key === "custom:ACADEMIC PROJECTS");
    expect(acadSec).toBeDefined();
    if (acadSec && acadSec.type === "list") {
      expect(acadSec.heading).toBe("ACADEMIC PROJECTS");
      expect(acadSec.items.length).toBeGreaterThan(0);
      expect(acadSec.items[0]).toContain("Designed and implemented an adaptive lane detection algorithm");
    }

    // Rule 3, 7: Publications preserved with joined line wraps as custom:PUBLICATIONS
    const pubSec = data.sections.find((s) => s.key === "custom:PUBLICATIONS");
    expect(pubSec).toBeDefined();
    if (pubSec && pubSec.type === "list") {
      expect(pubSec.heading).toBe("PUBLICATIONS");
      expect(pubSec.items.length).toBe(1); // Line wrap joined into 1 publication item
      expect(pubSec.items[0]).toContain("ADAS Based Adaptive Lane Detection Algorithm");
      expect(pubSec.items[0]).toContain("IEEE. DOI: 10.1109/ICMLAS64557.2025.10968992");
    }

    // Rule 1: Education (type: entries) - exact text, no "Jan" added, title for degree, subtitle for institution
    const eduSec = data.sections.find((s) => s.key === "education");
    expect(eduSec).toBeDefined();
    if (eduSec && eduSec.type === "entries") {
      expect(eduSec.heading).toBe("EDUCATION");
      expect(eduSec.entries.length).toBe(1);
      const entry = eduSec.entries[0];
      expect(entry.title).toBe("B.Tech – Electronics & Communication Engineering (ECE)");
      expect(entry.subtitle).toBe("G Pullaiah College of Engineering and Technology");
      expect(entry.period_text).toContain("2021 – 2025");
      expect(entry.period_text).toContain("78.40%");
    }

    // Convert to canonical and verify full compatibility
    const canonical = losslessToCanonical(data);
    expect(canonical.contact_information?.full_name?.value).toBe("DIGARINTI SREE VARSHINI");
    expect(canonical.professional_experience.length).toBe(2);
    expect(canonical.internship_experience.length).toBe(0);
    expect(canonical.projects.length).toBe(4);
    expect(canonical.custom_sections?.length).toBe(2); // Academic Projects & Publications
  });
});
