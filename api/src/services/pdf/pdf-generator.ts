import PDFDocument from "pdfkit";
import type { getResumeSnapshot } from "@/services/resume/resume-snapshot";
import { extractStructuredResumeData, StructuredResumeData } from "@/services/parsing/resume-structure-extractor";

type ResumeSnapshot = Awaited<ReturnType<typeof getResumeSnapshot>>;

export interface GeneratePdfOptions {
  targetPages?: number;
}

export type ResumePdfDocument = PDFKit.PDFDocument & {
  pageCount: number;
  fits?: boolean;
  pagesNeeded?: number;
};

function ensureSpace(doc: PDFKit.PDFDocument, neededHeight: number) {
  const bottomLimit = doc.page.height - doc.page.margins.bottom;
  const topLimit = doc.page.margins.top;
  const usable = doc.page.height - topLimit - doc.page.margins.bottom;

  if (neededHeight > usable) {
    return;
  }

  if (doc.y > topLimit + 1 && doc.y + neededHeight > bottomLimit) {
    doc.addPage();
  }
}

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
    } catch {}
  }
  return str;
}

/**
 * Draws description lines supporting hanging indents for bullet points (- or •)
 */
function renderBulletLine(
  doc: PDFKit.PDFDocument,
  text: string,
  width: number,
  fontScale: number,
  spacingScale: number,
  baseFont: string,
  boldFont: string,
  bodyColor: string,
  bulletSymbol: string = "-"
) {
  if (!text || !text.trim()) return;
  const cleanLine = text.replace(/^[•\-*]\s*/, "").trim();
  const leftMargin = doc.page.margins.left;
  const bulletIndent = 12;
  const bulletWidth = width - bulletIndent;

  doc.font(baseFont).fontSize(8.5 * fontScale);
  const neededH = doc.heightOfString(cleanLine, { width: bulletWidth, lineGap: 1.5 * spacingScale }) + 4;
  ensureSpace(doc, neededH);

  const startY = doc.y;

  // Check if bullet starts with bold prefix (e.g. "Tech Stack:")
  const boldPrefixMatch = cleanLine.match(/^(Tech Stack:|Major in|Key Achievements?:)/i);
  doc.font(baseFont).fontSize(8.5 * fontScale).fillColor(bodyColor);
  doc.text(bulletSymbol, leftMargin, startY, { lineBreak: false });

  if (boldPrefixMatch) {
    const prefix = boldPrefixMatch[0];
    const rest = cleanLine.substring(prefix.length).trim();
    doc.font(boldFont).text(prefix, leftMargin + bulletIndent, startY, {
      continued: true,
      lineGap: 1.5 * spacingScale,
    });
    doc.font(baseFont).text(` ${rest}`, {
      width: bulletWidth,
      lineGap: 1.5 * spacingScale,
    });
  } else {
    doc.text(cleanLine, leftMargin + bulletIndent, startY, {
      width: bulletWidth,
      lineGap: 1.5 * spacingScale,
    });
  }
  doc.moveDown(0.12 * spacingScale);
}

function measureBulletLineHeight(
  doc: PDFKit.PDFDocument,
  text: string,
  width: number,
  fontScale: number,
  spacingScale: number,
  baseFont: string
): number {
  if (!text || !text.trim()) return 0;
  const cleanLine = text.replace(/^[•\-*]\s*/, "").trim();
  const bulletIndent = 12;
  const bulletWidth = width - bulletIndent;
  doc.font(baseFont).fontSize(8.5 * fontScale);
  const textH = doc.heightOfString(cleanLine, { width: bulletWidth, lineGap: 1.5 * spacingScale });
  return textH + doc.currentLineHeight(true) * (0.12 * spacingScale);
}

function renderResume(
  document: PDFKit.PDFDocument,
  snapshot: ResumeSnapshot,
  fontScale: number = 1.0,
  spacingScale: number = 1.0
) {
  const structured = extractStructuredResumeData(snapshot);
  const resume = snapshot.resume;
  const minimal = resume.template === "minimal";

  const bodyColor = "#0f172a";
  const baseFont = minimal ? "Times-Roman" : "Helvetica";
  const boldFont = minimal ? "Times-Bold" : "Helvetica-Bold";

  const leftMargin = document.page.margins.left;
  const rightMargin = document.page.margins.right;
  const contentWidth = document.page.width - leftMargin - rightMargin;
  const rightEdge = leftMargin + contentWidth;

  document.font(baseFont);

  // ── 1. HEADER (Candidate Name & Contact Info) ──
  const fullName = structured.personal.fullName || "Your Full Name";
  document
    .font(boldFont)
    .fontSize(18 * fontScale)
    .fillColor("#000000")
    .text(fullName, leftMargin, document.y, { align: "center", width: contentWidth });

  if (structured.personal.professionalTitle) {
    document.moveDown(0.15 * spacingScale);
    document
      .font(baseFont)
      .fontSize(9.5 * fontScale)
      .fillColor("#334155")
      .text(structured.personal.professionalTitle, leftMargin, document.y, { align: "center", width: contentWidth });
  }

  // Contact line 1: Location
  if (structured.personal.location) {
    document.moveDown(0.2 * spacingScale);
    document
      .font(baseFont)
      .fontSize(8.5 * fontScale)
      .fillColor("#1e293b")
      .text(structured.personal.location, leftMargin, document.y, { align: "center", width: contentWidth });
  }

  // Contact line 2: Email | Phone | LinkedIn | GitHub | Portfolio
  const links = [
    structured.personal.email,
    structured.personal.phone,
    structured.personal.linkedin ? structured.personal.linkedin.replace(/^https?:\/\/(www\.)?/, "") : null,
    structured.personal.github ? structured.personal.github.replace(/^https?:\/\/(www\.)?/, "") : null,
    structured.personal.portfolio ? structured.personal.portfolio.replace(/^https?:\/\/(www\.)?/, "") : null,
  ].filter(Boolean);

  if (links.length > 0) {
    document.moveDown(0.15 * spacingScale);
    document
      .font(baseFont)
      .fontSize(8 * fontScale)
      .fillColor("#1e293b")
      .text(links.join("  |  "), leftMargin, document.y, { align: "center", width: contentWidth });
  }

  document.moveDown(0.4 * spacingScale);

  // Helper for Section Headings with clean full-width underline
  const drawSectionHeading = (title: string) => {
    document.moveDown(0.45 * spacingScale);
    document
      .font(boldFont)
      .fontSize(10 * fontScale)
      .fillColor("#000000")
      .text(title, leftMargin, document.y);
    const lineY = document.y + 1;
    document
      .strokeColor("#475569")
      .lineWidth(0.75)
      .moveTo(leftMargin, lineY)
      .lineTo(rightEdge, lineY)
      .stroke();
    document.moveDown(0.28 * spacingScale);
  };

  const getSectionHeadingHeight = () => {
    return 10 * fontScale + 6 + 0.45 * spacingScale * 10;
  };

  // ── 2. ABOUT ME / PROFESSIONAL SUMMARY ──
  if (structured.summary && structured.summary.trim()) {
    const summaryH = document
      .font(baseFont)
      .fontSize(8.5 * fontScale)
      .heightOfString(structured.summary, { width: contentWidth, lineGap: 1.5 * spacingScale });
    ensureSpace(document, getSectionHeadingHeight() + summaryH + 10);
    drawSectionHeading(structured.sectionTitles?.['summary'] || "About Me");
    document
      .font(baseFont)
      .fontSize(8.5 * fontScale)
      .fillColor(bodyColor)
      .text(structured.summary, leftMargin, document.y, {
        width: contentWidth,
        lineGap: 1.5 * spacingScale,
        align: "justify",
      });
  }

  // ── 3. EDUCATION ──
  if (structured.education.length > 0) {
    ensureSpace(document, getSectionHeadingHeight() + 35);
    drawSectionHeading(structured.sectionTitles?.['education'] || "Education");

    for (let i = 0; i < structured.education.length; i++) {
      const edu = structured.education[i];
      const startD = formatDate(edu.startDate);
      const endD = formatDate(edu.endDate);
      const dateText = startD && endD ? `${startD} – ${endD}` : endD || startD || "";
      const leftDegree = `${edu.institution}${edu.degree ? `, ${edu.degree}` : ""}${edu.fieldOfStudy ? ` (${edu.fieldOfStudy})` : ""}`;
      const entryH = measureEntryHeight(document, leftDegree, dateText, edu.gpa ? `GPA: ${edu.gpa}` : null, contentWidth, fontScale, spacingScale, baseFont, boldFont);
      ensureSpace(document, entryH);

      const dateWidth = dateText ? 150 : 0;
      const leftWidth = contentWidth - dateWidth;
      const startY = document.y;

      const hLeft = document.font(boldFont).fontSize(9 * fontScale).heightOfString(leftDegree, { width: leftWidth });
      const hDate = dateText ? document.font(baseFont).fontSize(8.5 * fontScale).heightOfString(dateText, { width: dateWidth }) : 0;

      if (dateText) {
        document
          .font(baseFont)
          .fontSize(8.5 * fontScale)
          .fillColor("#334155")
          .text(dateText, rightEdge - dateWidth, startY, {
            width: dateWidth,
            align: "right",
            lineBreak: false,
          });
      }

      document
        .font(boldFont)
        .fontSize(9 * fontScale)
        .fillColor("#000000")
        .text(edu.institution, leftMargin, startY, {
          lineBreak: false,
          continued: Boolean(edu.degree || edu.fieldOfStudy),
        });

      if (edu.degree || edu.fieldOfStudy) {
        document
          .font(baseFont)
          .fontSize(9 * fontScale)
          .fillColor("#1e293b")
          .text(`, ${edu.degree || ""}${edu.fieldOfStudy ? ` (${edu.fieldOfStudy})` : ""}`, {
            lineBreak: false,
          });
      }

      document.y = startY + Math.max(hLeft, hDate) + 1.5;
      document.x = leftMargin;

      if (edu.gpa) {
        document
          .font(baseFont)
          .fontSize(8 * fontScale)
          .fillColor("#475569")
          .text(`GPA: ${edu.gpa}`, leftMargin, document.y, { width: contentWidth });
      }
      document.moveDown(0.18 * spacingScale);
    }
  }

  // ── 4. TECHNICAL SKILLS (Grouped by Category with Bullets) ──
  const groupEntries = Object.entries(structured.groupedSkills);
  if (groupEntries.length > 0 || structured.skills.length > 0) {
    ensureSpace(document, getSectionHeadingHeight() + 30);
    drawSectionHeading(structured.sectionTitles?.['skills'] || "Technical Skills");

    if (groupEntries.length > 0) {
      for (const [category, skillList] of groupEntries) {
        const line = `${skillList.join(", ")}`;
        const bulletIndent = 12;
        const bulletWidth = contentWidth - bulletIndent;
        ensureSpace(document, 16);
        const startY = document.y;

        document.font(baseFont).fontSize(8.5 * fontScale).fillColor(bodyColor);
        document.text("•", leftMargin, startY, { lineBreak: false });

        document.font(boldFont).fontSize(8.5 * fontScale).text(`${category}: `, leftMargin + bulletIndent, startY, {
          continued: true,
          lineGap: 1.5 * spacingScale,
        });
        document.font(baseFont).text(line, {
          width: bulletWidth,
          lineGap: 1.5 * spacingScale,
        });
        document.moveDown(0.1 * spacingScale);
      }
    } else {
      const line = structured.skills.map((s) => s.name).join(", ");
      document.font(baseFont).fontSize(8.5 * fontScale).fillColor(bodyColor).text(line, leftMargin, document.y, {
        width: contentWidth,
        lineGap: 1.5 * spacingScale,
      });
      document.moveDown(0.2 * spacingScale);
    }
  }

  // ── 5. PROJECTS ──
  if (structured.projects.length > 0) {
    ensureSpace(document, getSectionHeadingHeight() + 45);
    drawSectionHeading(structured.sectionTitles?.['projects'] || "Projects");

    for (let i = 0; i < structured.projects.length; i++) {
      const proj = structured.projects[i];
      const fullDesc = [proj.description, proj.technologies ? `Tech Stack: ${proj.technologies}` : null].filter(Boolean).join("\n");
      const entryH = measureEntryHeight(document, proj.name, "", fullDesc, contentWidth, fontScale, spacingScale, baseFont, boldFont);
      ensureSpace(document, entryH);

      document
        .font(boldFont)
        .fontSize(9 * fontScale)
        .fillColor("#000000")
        .text(proj.name, leftMargin, document.y, {
          lineBreak: true,
        });

      if (proj.description) {
        const lines = proj.description.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        for (const line of lines) {
          renderBulletLine(document, line, contentWidth, fontScale, spacingScale, baseFont, boldFont, bodyColor, "•");
        }
      }

      if (proj.technologies) {
        renderBulletLine(document, `Tech Stack: ${proj.technologies}`, contentWidth, fontScale, spacingScale, baseFont, boldFont, bodyColor, "•");
      }

      document.moveDown(0.25 * spacingScale);
    }
  }

  // ── 6. WORK EXPERIENCE (Separate Section) ──
  if (structured.workExperiences.length > 0) {
    ensureSpace(document, getSectionHeadingHeight() + 45);
    drawSectionHeading(structured.sectionTitles?.['experience'] || "Work Experience");

    for (let i = 0; i < structured.workExperiences.length; i++) {
      const exp = structured.workExperiences[i];
      const startD = formatDate(exp.startDate);
      const endD = exp.currentlyWorking ? "Present" : formatDate(exp.endDate) || "Present";
      const dateText = startD ? `${startD} – ${endD}` : endD;
      const titleText = `${exp.jobTitle} — ${exp.company}${exp.location ? ` (${exp.location})` : ""}`;
      const entryH = measureEntryHeight(document, titleText, dateText, exp.description, contentWidth, fontScale, spacingScale, baseFont, boldFont);
      ensureSpace(document, entryH);

      const dateWidth = dateText ? 150 : 0;
      const leftWidth = contentWidth - dateWidth;
      const startY = document.y;

      if (dateText) {
        document
          .font(baseFont)
          .fontSize(8.5 * fontScale)
          .fillColor("#334155")
          .text(dateText, rightEdge - dateWidth, startY, {
            width: dateWidth,
            align: "right",
            lineBreak: false,
          });
      }

      document
        .font(boldFont)
        .fontSize(9 * fontScale)
        .fillColor("#000000")
        .text(exp.jobTitle, leftMargin, startY, {
          lineBreak: false,
          continued: true,
        });

      document
        .font(baseFont)
        .fontSize(9 * fontScale)
        .fillColor("#000000")
        .text(` — ${exp.company}${exp.location ? ` (${exp.location})` : ""}`, {
          lineBreak: false,
        });

      const hLeft = document.font(boldFont).fontSize(9 * fontScale).heightOfString(`${exp.jobTitle} — ${exp.company}`, { width: leftWidth });
      document.y = startY + hLeft + 2;
      document.x = leftMargin;

      if (exp.description) {
        const lines = exp.description.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        for (const line of lines) {
          renderBulletLine(document, line, contentWidth, fontScale, spacingScale, baseFont, boldFont, bodyColor, "-");
        }
      }

      document.moveDown(0.25 * spacingScale);
    }
  }

  // ── 7. INTERNSHIP EXPERIENCE (Separate Section matching Candidate Image) ──
  if (structured.internships.length > 0) {
    ensureSpace(document, getSectionHeadingHeight() + 45);
    drawSectionHeading("Internship Experience");

    for (let i = 0; i < structured.internships.length; i++) {
      const intern = structured.internships[i];
      const dateText = intern.dates || (intern.startDate ? `${formatDate(intern.startDate)} – ${formatDate(intern.endDate) || "Present"}` : formatDate(intern.endDate) || "");
      const titleText = `${intern.role} — ${intern.company}${intern.location ? ` (${intern.location})` : ""}`;
      const entryH = measureEntryHeight(document, titleText, dateText, intern.description, contentWidth, fontScale, spacingScale, baseFont, boldFont);
      ensureSpace(document, entryH);

      const dateWidth = dateText ? 150 : 0;
      const leftWidth = contentWidth - dateWidth;
      const startY = document.y;

      if (dateText) {
        document
          .font(baseFont)
          .fontSize(8.5 * fontScale)
          .fillColor("#334155")
          .text(dateText, rightEdge - dateWidth, startY, {
            width: dateWidth,
            align: "right",
            lineBreak: false,
          });
      }

      document
        .font(boldFont)
        .fontSize(9 * fontScale)
        .fillColor("#000000")
        .text(intern.role, leftMargin, startY, {
          lineBreak: false,
          continued: true,
        });

      document
        .font(baseFont)
        .fontSize(9 * fontScale)
        .fillColor("#000000")
        .text(` — ${intern.company}${intern.location ? ` (${intern.location})` : ""}`, {
          lineBreak: false,
        });

      const hLeft = document.font(boldFont).fontSize(9 * fontScale).heightOfString(`${intern.role} — ${intern.company}`, { width: leftWidth });
      document.y = startY + hLeft + 2;
      document.x = leftMargin;

      if (intern.description) {
        const lines = intern.description.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        for (const line of lines) {
          renderBulletLine(document, line, contentWidth, fontScale, spacingScale, baseFont, boldFont, bodyColor, "-");
        }
      }

      document.moveDown(0.25 * spacingScale);
    }
  }

  // ── 8. COURSES ──
  if (structured.courses.length > 0) {
    ensureSpace(document, getSectionHeadingHeight() + 35);
    drawSectionHeading("Courses");

    for (let i = 0; i < structured.courses.length; i++) {
      const course = structured.courses[i];
      const dateText = course.dates || "";
      const dateWidth = dateText ? 150 : 0;
      const leftWidth = contentWidth - dateWidth;
      ensureSpace(document, 25);
      const startY = document.y;

      if (dateText) {
        document
          .font(baseFont)
          .fontSize(8.5 * fontScale)
          .fillColor("#334155")
          .text(dateText, rightEdge - dateWidth, startY, {
            width: dateWidth,
            align: "right",
            lineBreak: false,
          });
      }

      document
        .font(boldFont)
        .fontSize(9 * fontScale)
        .fillColor("#000000")
        .text(course.title, leftMargin, startY, {
          lineBreak: false,
          continued: Boolean(course.institution),
        });

      if (course.institution) {
        document
          .font(baseFont)
          .fontSize(9 * fontScale)
          .fillColor("#000000")
          .text(` — ${course.institution}`, {
            lineBreak: false,
          });
      }

      const hLeft = document.font(boldFont).fontSize(9 * fontScale).heightOfString(`${course.title} — ${course.institution || ""}`, { width: leftWidth });
      document.y = startY + hLeft + 2;
      document.x = leftMargin;

      if (course.description) {
        const lines = course.description.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        for (const line of lines) {
          renderBulletLine(document, line, contentWidth, fontScale, spacingScale, baseFont, boldFont, bodyColor, "-");
        }
      }

      document.moveDown(0.2 * spacingScale);
    }
  }

  // ── 9. CERTIFICATIONS ──
  if (structured.certifications.length > 0) {
    ensureSpace(document, getSectionHeadingHeight() + 35);
    drawSectionHeading(structured.sectionTitles?.['certifications'] || "Certifications");

    for (let i = 0; i < structured.certifications.length; i++) {
      const cert = structured.certifications[i];
      const certText = `${cert.name}${cert.issuer ? ` — ${cert.issuer}` : ""}${cert.issueDate ? `, ${formatDate(cert.issueDate)}` : ""}`;
      renderBulletLine(document, certText, contentWidth, fontScale, spacingScale, baseFont, boldFont, bodyColor, "-");
    }
    document.moveDown(0.2 * spacingScale);
  }

  // ── 10. NON-TECHNICAL SKILLS ──
  if (structured.nonTechnicalSkills.length > 0) {
    ensureSpace(document, getSectionHeadingHeight() + 35);
    drawSectionHeading("Non-Technical Skills");

    for (const skill of structured.nonTechnicalSkills) {
      renderBulletLine(document, skill, contentWidth, fontScale, spacingScale, baseFont, boldFont, bodyColor, "-");
    }
    document.moveDown(0.2 * spacingScale);
  }

  // ── 11. REMAINING CUSTOM SECTIONS ──
  if (structured.customSections.length > 0) {
    for (const cs of structured.customSections) {
      ensureSpace(document, getSectionHeadingHeight() + 25);
      drawSectionHeading(cs.title);
      const items = Array.isArray(cs.items) ? cs.items : (Array.isArray((cs as any).bullets) ? (cs as any).bullets : null);
      if (items && items.length > 0) {
        for (const item of items) {
          const itemText = typeof item === "string" ? item : (item?.text || item?.description || item?.name || JSON.stringify(item));
          renderBulletLine(document, itemText, contentWidth, fontScale, spacingScale, baseFont, boldFont, bodyColor, "-");
        }
      } else if (cs.content) {
        document.font(baseFont).fontSize(8.5 * fontScale).fillColor(bodyColor).text(cs.content, leftMargin, document.y, {
          width: contentWidth,
          lineGap: 1.5 * spacingScale,
        });
      }
      document.moveDown(0.2 * spacingScale);
    }
  }
}

function dryRunPageCount(snapshot: ResumeSnapshot, fontScale: number, spacingScale: number): number {
  const dryDoc = new PDFDocument({
    size: "A4",
    margins: { top: 36, bottom: 36, left: 38, right: 38 },
    bufferPages: true,
  });
  dryDoc.on("data", () => {});
  dryDoc.on("error", () => {});
  renderResume(dryDoc, snapshot, fontScale, spacingScale);
  pruneTrailingEmptyPages(dryDoc);
  const count = dryDoc.bufferedPageRange().count;
  dryDoc.end();
  return count;
}

/**
 * Prunes trailing empty pages created if a section break happened right at the bottom margin.
 */
function pruneTrailingEmptyPages(document: PDFKit.PDFDocument) {
  const buffer = (document as any)._pageBuffer;
  if (!Array.isArray(buffer) || buffer.length <= 1) return;

  const topLimit = document.page.margins.top;
  // If the last page has no substantial content rendered (y is within 6pt of top margin)
  if (document.y <= topLimit + 6) {
    buffer.pop();
    document.switchToPage(buffer.length - 1);
  }
}

function measureEntryHeight(
  doc: PDFKit.PDFDocument,
  title: string,
  dateText: string,
  description: string | null | undefined,
  width: number,
  fontScale: number,
  spacingScale: number,
  baseFont: string,
  boldFont: string
): number {
  const dateWidth = dateText ? 150 : 0;
  const leftWidth = width - dateWidth;
  doc.font(boldFont).fontSize(9 * fontScale);
  const hLeft = doc.heightOfString(title, { width: leftWidth });
  doc.font(baseFont).fontSize(8.5 * fontScale);
  const hDate = dateText ? doc.heightOfString(dateText, { width: dateWidth }) : 0;
  let totalH = Math.max(hLeft, hDate) + 2;

  if (description) {
    const lines = description.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const bulletWidth = width - 12;
    doc.font(baseFont).fontSize(8.5 * fontScale);
    for (const line of lines) {
      const cleanLine = line.replace(/^[•\-*]\s*/, "").trim();
      totalH += doc.heightOfString(cleanLine, { width: bulletWidth, lineGap: 1.5 * spacingScale }) +
        doc.currentLineHeight(true) * (0.12 * spacingScale);
    }
  }
  totalH += 0.25 * spacingScale * 10;
  return totalH;
}

export function generateResumePdf(snapshot: ResumeSnapshot, options?: GeneratePdfOptions): ResumePdfDocument {
  // First, measure unconstrained page count
  const unconstrainedPages = dryRunPageCount(snapshot, 1.0, 1.0);

  let targetPages = options?.targetPages;

  // AUTO-COMPACTING: If no targetPages was explicitly requested:
  // If the resume spills into 3 pages, check if it can comfortably fit into 2 pages to cut trailing extra white pages!
  if (!targetPages) {
    if (unconstrainedPages > 2) {
      const candidateFit = dryRunPageCount(snapshot, 0.96, 0.80);
      if (candidateFit <= 2) {
        targetPages = 2;
      }
    }
  }

  let selectedFontScale = 1.0;
  let selectedSpacingScale = 1.0;
  let fits: boolean | undefined = undefined;
  let pagesNeeded: number | undefined = undefined;

  if (typeof targetPages === "number" && targetPages > 0) {
    const spacingSteps = [1.0, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65];
    const fontSteps = [1.0, 0.98, 0.96, 0.94, 0.92];

    let foundFit = false;

    for (const fScale of fontSteps) {
      for (const sScale of spacingSteps) {
        const pages = dryRunPageCount(snapshot, fScale, sScale);
        if (pages <= targetPages) {
          selectedFontScale = fScale;
          selectedSpacingScale = sScale;
          fits = true;
          pagesNeeded = pages;
          foundFit = true;
          break;
        }
      }
      if (foundFit) break;
    }

    if (!foundFit) {
      selectedFontScale = 0.94;
      selectedSpacingScale = 0.65;
      fits = false;
      pagesNeeded = dryRunPageCount(snapshot, 0.94, 0.65);
    }
  }

  // Create actual standard A4 PDF document
  const document = new PDFDocument({
    size: "A4",
    margins: { top: 36, bottom: 36, left: 38, right: 38 },
    bufferPages: true,
  });

  renderResume(document, snapshot, selectedFontScale, selectedSpacingScale);
  pruneTrailingEmptyPages(document);

  const range = document.bufferedPageRange();
  const totalPages = range.count;
  const docResult = document as unknown as ResumePdfDocument;
  docResult.pageCount = totalPages;

  if (targetPages !== undefined) {
    docResult.fits = fits;
    docResult.pagesNeeded = pagesNeeded ?? totalPages;
  }

  const minimal = snapshot.resume.template === "minimal";
  const baseFont = minimal ? "Times-Roman" : "Helvetica";

  // Add clean page numbers in bottom-right corner if document spans multiple pages
  if (totalPages > 1) {
    for (let i = 0; i < totalPages; i++) {
      document.switchToPage(i);
      document
        .font(baseFont)
        .fontSize(8)
        .fillColor("#64748b")
        .text(`Page ${i + 1} / ${totalPages}`, 38, document.page.height - 24, {
          align: "right",
          width: document.page.width - 76,
          lineBreak: false,
        });
    }
  }

  document.end();
  return docResult;
}
