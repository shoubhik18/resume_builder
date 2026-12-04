import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import type { getResumeSnapshot } from "@/services/resume/resume-snapshot";
import { normalizeExperienceContent } from "@/services/resume/experience-content";

type ResumeSnapshot = Awaited<ReturnType<typeof getResumeSnapshot>>;

function formatDate(val?: string | Date | null): string {
  if (!val) return "";
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? "" : val.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  const str = String(val).trim();
  if (!str) return "";
  if (/^\d{4}-\d{2}/.test(str)) {
    try {
      const d = new Date(str);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
      }
    } catch {
      // ignore
    }
  }
  return str;
}

function sectionHeading(title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 120 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 6, color: "1E293B" },
    },
    children: [
      new TextRun({
        text: title.toUpperCase(),
        bold: true,
        size: 22,
        color: "0F172A",
      }),
    ],
  });
}

function bodyParagraph(text: string): Paragraph {
  return new Paragraph({
    spacing: { after: 80 },
    children: [new TextRun({ text, size: 20, color: "334155" })],
  });
}

function bulletParagraph(text: string): Paragraph {
  return new Paragraph({
    spacing: { after: 60 },
    bullet: { level: 0 },
    children: [new TextRun({ text: text.replace(/^[•\-*]\s*/, "").trim(), size: 20, color: "334155" })],
  });
}

/**
 * ATS-friendly single-column Word export from DB snapshot (same source as PDFKit).
 */
export async function generateResumeDocxBuffer(snapshot: ResumeSnapshot): Promise<Buffer> {
  const personal = snapshot.personal;
  const name = personal?.fullName || snapshot.resume.name || "Resume";
  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [new TextRun({ text: name, bold: true, size: 32, color: "0F172A" })],
    })
  );

  const title = personal?.professionalTitle || snapshot.resume.targetRole;
  if (title) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 120 },
        children: [new TextRun({ text: title, size: 22, color: "475569" })],
      })
    );
  }

  const contactParts = [
    personal?.email,
    personal?.phone,
    personal?.location,
    personal?.linkedin,
    personal?.github,
    personal?.portfolio,
  ].filter(Boolean);
  if (contactParts.length) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [new TextRun({ text: contactParts.join("  |  "), size: 18, color: "64748B" })],
      })
    );
  }

  const summary = snapshot.resume.professionalSummary || "";
  if (summary.trim()) {
    children.push(sectionHeading("Summary"));
    children.push(bodyParagraph(summary.trim()));
  }

  const experiences = (snapshot.experiences || []).filter((e) => !/intern|trainee/i.test(e.jobTitle || ""));
  if (experiences.length) {
    children.push(sectionHeading("Professional Experience"));
    for (const exp of experiences) {
      const start = formatDate(exp.startDate);
      const end = exp.currentlyWorking ? "Present" : formatDate(exp.endDate);
      const dateStr = start ? `${start} – ${end || "Present"}` : end;
      const header = [exp.jobTitle, exp.company].filter(Boolean).join(" · ");
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 40 },
          children: [
            new TextRun({ text: header, bold: true, size: 22, color: "0F172A" }),
            ...(dateStr
              ? [new TextRun({ text: `\t${dateStr}`, size: 18, color: "64748B" })]
              : []),
          ],
        })
      );
      if (exp.location) {
        children.push(bodyParagraph(exp.location));
      }
      const rawBullets = Array.isArray((exp as any).bulletPoints) ? (exp as any).bulletPoints : [];
      const { description, bullets } = normalizeExperienceContent(exp.description, rawBullets);
      if (description) children.push(bodyParagraph(description));
      for (const b of bullets) {
        children.push(bulletParagraph(b));
      }
    }
  }

  if (snapshot.education?.length) {
    children.push(sectionHeading("Education"));
    for (const edu of snapshot.education) {
      const line = [edu.degree, edu.fieldOfStudy, edu.institution].filter(Boolean).join(" · ");
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 40 },
          children: [new TextRun({ text: line, bold: true, size: 22, color: "0F172A" })],
        })
      );
      const dates = [formatDate(edu.startDate), formatDate(edu.endDate)].filter(Boolean).join(" – ");
      if (dates) children.push(bodyParagraph(dates));
      if (edu.gpa) children.push(bodyParagraph(`CGPA: ${edu.gpa}`));
    }
  }

  const skills = snapshot.skills || [];
  if (skills.length) {
    children.push(sectionHeading("Skills"));
    const byCat: Record<string, string[]> = {};
    for (const s of skills) {
      const cat = s.category?.trim() || "Skills";
      if (!byCat[cat]) byCat[cat] = [];
      if (s.name && !byCat[cat].includes(s.name)) byCat[cat].push(s.name);
    }
    for (const [cat, names] of Object.entries(byCat)) {
      children.push(
        new Paragraph({
          spacing: { after: 60 },
          children: [
            new TextRun({ text: `${cat}: `, bold: true, size: 20 }),
            new TextRun({ text: names.join(", "), size: 20, color: "334155" }),
          ],
        })
      );
    }
  }

  if (snapshot.projects?.length) {
    children.push(sectionHeading("Projects"));
    for (const p of snapshot.projects) {
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 40 },
          children: [new TextRun({ text: p.name, bold: true, size: 22, color: "0F172A" })],
        })
      );
      const rawBullets = Array.isArray((p as any).bulletPoints) ? (p as any).bulletPoints : [];
      const { description, bullets } = normalizeExperienceContent(p.description, rawBullets);
      if (description) children.push(bodyParagraph(description));
      for (const b of bullets) children.push(bulletParagraph(b));
      if (p.technologies) children.push(bodyParagraph(`Technologies: ${p.technologies}`));
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 720, bottom: 720, left: 720 },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}