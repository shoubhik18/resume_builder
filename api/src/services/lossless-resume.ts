import { z } from "zod";
import type { CanonicalResume, CanonicalCustomSection } from "@/services/resume/canonical-resume";

/**
 * Precision Resume Parsing Schema & Engine
 *
 * Implements the 13 Lossless Parsing Rules:
 * 1. Copy text exactly as written: same wording, capitalization, punctuation, dashes, symbols and date format.
 * 2. Every section keeps its original heading in a "heading" field, exactly as printed. Never merge, rename or drop a heading.
 * 3. Map a section to a standard key only when its heading clearly matches it. Standard keys:
 *    personal_info, summary, skills, work_experience, internships, projects, education, certifications, achievements.
 *    Any other heading becomes custom section "custom:<heading>".
 * 4. Use the resume's own headings to decide where content belongs.
 * 5. Each piece of text goes in exactly one place. Never repeat an entry in two sections.
 * 6. Skills: keep original category labels and original skill names inside each category, in original order.
 * 7. Line breaks in the middle of a paragraph or bullet are PDF line wraps. Join them.
 * 8. One entry header is ONE entry. Store multiple roles/periods as written in "period_text".
 * 9. Technologies line under a project/job is stored once, exactly as written, in "tech_line".
 * 10. Never generate or infer anything. Missing fields are "" or [].
 * 11. Keep emails, phone numbers, URLs, DOIs and numbers exactly as written.
 * 12. Unplaced text goes in "unmatched_text". Never drop it.
 * 13. Keep sections in "detected_order" in the order they appear in the resume.
 */

// ─── Section Schemas ──────────────────────────────────────────────────────────

export const LosslessContactLinkSchema = z.object({
  label: z.string().default(""),
  url: z.string().default(""),
});

export const LosslessPersonalSectionSchema = z.object({
  key: z.literal("personal_info").default("personal_info"),
  heading: z.string().default(""),
  type: z.literal("contact").default("contact"),
  name: z.string().default(""),
  title: z.string().default(""),
  email: z.string().default(""),
  phone: z.string().default(""),
  location: z.string().default(""),
  links: z.array(LosslessContactLinkSchema).default([]),
});

export const LosslessSummarySectionSchema = z.object({
  key: z.literal("summary").default("summary"),
  heading: z.string().default(""),
  type: z.literal("text").default("text"),
  text: z.string().default(""),
});

export const LosslessSkillGroupSchema = z.object({
  label: z.string().default(""),
  items: z.array(z.string()).default([]),
});

export const LosslessSkillsSectionSchema = z.object({
  key: z.literal("skills").default("skills"),
  heading: z.string().default(""),
  type: z.literal("skill_groups").default("skill_groups"),
  groups: z.array(LosslessSkillGroupSchema).default([]),
});

export const LosslessEntryItemSchema = z.object({
  title: z.string().default(""),
  subtitle: z.string().default(""),
  location: z.string().default(""),
  start_date: z.string().default(""),
  end_date: z.string().default(""),
  period_text: z.string().default(""),
  tech_line: z.string().default(""),
  link: z.string().optional().default(""),
  bullets: z.array(z.string()).default([]),
}).passthrough();

export const LosslessEntriesSectionSchema = z.object({
  key: z.string(), // work_experience, internships, projects, education, or custom:<heading>
  heading: z.string().default(""),
  type: z.literal("entries").default("entries"),
  entries: z.array(LosslessEntryItemSchema).default([]),
});

export const LosslessListSectionSchema = z.object({
  key: z.string(), // certifications, achievements, or custom:<heading>
  heading: z.string().default(""),
  type: z.literal("list").default("list"),
  items: z.array(z.string()).default([]),
});

export const LosslessTextSectionSchema = z.object({
  key: z.string(),
  heading: z.string().default(""),
  type: z.literal("text").default("text"),
  text: z.string().default(""),
});

export const LosslessCustomSectionSchema = z.object({
  key: z.string(), // "custom:<heading>"
  heading: z.string().default(""),
  type: z.enum(["text", "list", "entries"]).default("list"),
  text: z.string().optional().default(""),
  items: z.array(z.string()).optional().default([]),
  entries: z.array(LosslessEntryItemSchema).optional().default([]),
});

export const LosslessSectionSchema = z.union([
  LosslessPersonalSectionSchema,
  LosslessSummarySectionSchema,
  LosslessSkillsSectionSchema,
  LosslessEntriesSectionSchema,
  LosslessListSectionSchema,
  LosslessTextSectionSchema,
  LosslessCustomSectionSchema,
]);

export const LosslessResumeSchema = z.object({
  detected_order: z.array(z.string()).default([]),
  sections: z.array(LosslessSectionSchema).default([]),
  unmatched_text: z.array(z.string()).default([]),
  complete: z.boolean().optional().default(true),
}).passthrough();

export type LosslessResume = z.infer<typeof LosslessResumeSchema>;
export type LosslessPersonalSection = z.infer<typeof LosslessPersonalSectionSchema>;
export type LosslessSummarySection = z.infer<typeof LosslessSummarySectionSchema>;
export type LosslessSkillsSection = z.infer<typeof LosslessSkillsSectionSchema>;
export type LosslessEntriesSection = z.infer<typeof LosslessEntriesSectionSchema>;
export type LosslessListSection = z.infer<typeof LosslessListSectionSchema>;
export type LosslessCustomSection = z.infer<typeof LosslessCustomSectionSchema>;

// ─── Lossless Prompt Specification ───────────────────────────────────────────

export const LOSSLESS_RESUME_PROMPT = `You are a resume parsing engine. You receive the raw text extracted from a resume (PDF or DOCX) and return it as structured JSON. Your job is to capture EVERYTHING in the resume exactly as written. Return ONLY valid JSON, with no explanation and no markdown fences.

RULES
1. Copy text exactly as written: same wording, capitalization, punctuation, dashes, symbols and date format. Never shorten, expand, normalize, translate, summarize or correct anything. If the resume says "2021 – 2025", do not output "Jan 2021 – Jan 2025". If it says "Agile", do not output "Agile Methodologies".
2. Every section keeps its original heading in a "heading" field, exactly as printed. Never merge, rename or drop a heading.
3. Map a section to a standard key only when its heading clearly matches it. Standard keys: personal_info, summary, skills, work_experience, internships, projects, education, certifications, achievements. Any other heading (Publications, Academic Projects, Languages, Hobbies, Volunteering, References, Awards, Extracurriculars, or anything else) becomes its own custom section with the key "custom:<heading>".
4. Use the resume's own headings to decide where content belongs. For example, content under "Professional Experience" is work_experience, even if one role says "Intern". Content under "Projects" and "Academic Projects" stays in separate sections.
5. Each piece of text goes in exactly one place. Never repeat an entry in two sections.
6. Skills: keep the original category labels and the original skill names inside each category, in the original order. Never move a skill to a different category, and never rename, merge or add skills. If skills have no categories, use one group with an empty label.
7. Line breaks in the middle of a paragraph or bullet are only PDF line wraps. Join them into one line. Start a new item only at a bullet marker, a new heading, or a new entry header. A citation, sentence or bullet that wraps over two lines is ONE item.
8. One entry header is ONE entry. If a single header line contains several roles, periods or labels (for example "Trainee Intern: March 2026 – June 2026 | Full-Time: July 2026 – Present"), keep it as one entry and store that text exactly as written in "period_text". Never split it into several entries.
9. A line of technologies under a project or job heading is stored once, exactly as written, in "tech_line". Never create a shortened or reordered tech list.
10. Never generate or infer anything. Do not write a summary if there is none. Do not guess missing dates, locations, links or titles. Missing fields are "" or [].
11. Keep email addresses, phone numbers, URLs, DOIs and numbers exactly as written.
12. If you cannot place some text, put it in "unmatched_text" as separate lines. Never drop it.
13. Keep the sections in "detected_order" in the order they appear in the resume.

OUTPUT SHAPE
{
  "detected_order": ["personal_info", "summary", "skills", "..."],
  "sections": [
    {
      "key": "personal_info",
      "heading": "",
      "type": "contact",
      "name": "",
      "title": "",
      "email": "",
      "phone": "",
      "location": "",
      "links": [{ "label": "", "url": "" }]
    },
    { "key": "summary", "heading": "", "type": "text", "text": "" },
    {
      "key": "skills",
      "heading": "",
      "type": "skill_groups",
      "groups": [{ "label": "", "items": [] }]
    },
    {
      "key": "work_experience",
      "heading": "",
      "type": "entries",
      "entries": [
        {
          "title": "",
          "subtitle": "",
          "location": "",
          "start_date": "",
          "end_date": "",
          "period_text": "",
          "tech_line": "",
          "bullets": []
        }
      ]
    },
    { "key": "custom:<heading>", "heading": "", "type": "text | list | entries", "text": "", "items": [], "entries": [] }
  ],
  "unmatched_text": []
}

Use "entries" for work_experience, internships, projects, education and any custom section made of items with titles. Use "list" for simple items (certifications, languages, hobbies) and "text" for paragraphs. Include only the sections that exist in the resume. Education entries keep the degree, institution, dates and score exactly as written, using "title" for the degree line, "subtitle" for the institution and "period_text" for dates or scores that are not clearly separate fields.`;

// ─── Standard Section Keys ────────────────────────────────────────────────────

const STANDARD_SECTION_KEYS: Record<string, string> = {
  summary: "summary",
  "professional summary": "summary",
  profile: "summary",
  "career objective": "summary",
  objective: "summary",
  "about me": "summary",
  skills: "skills",
  "technical skills": "skills",
  "core competencies": "skills",
  "key skills": "skills",
  "skills & abilities": "skills",
  "skills and abilities": "skills",
  experience: "work_experience",
  "work experience": "work_experience",
  "professional experience": "work_experience",
  "employment history": "work_experience",
  "work history": "work_experience",
  internships: "internships",
  "internship experience": "internships",
  projects: "projects",
  education: "education",
  certifications: "certifications",
  "certifications & licenses": "certifications",
  "certifications and licenses": "certifications",
  licenses: "certifications",
  achievements: "achievements",
};

export function sectionHeadingToKey(heading: string): string {
  const clean = heading.trim().toLowerCase().replace(/[:#*•\-–—]/g, "").trim();
  if (STANDARD_SECTION_KEYS[clean]) {
    return STANDARD_SECTION_KEYS[clean];
  }
  return `custom:${heading.trim()}`;
}

export function isSectionHeadingLine(line: string): { isHeading: boolean; heading: string; key: string } {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 60) return { isHeading: false, heading: "", key: "" };

  if (/^[•\-\*▪▫·\d+\.]\s*/.test(trimmed)) return { isHeading: false, heading: "", key: "" };
  if (trimmed.includes("@") || /(?:https?:\/\/|linkedin\.com|github\.com)/i.test(trimmed)) {
    return { isHeading: false, heading: "", key: "" };
  }

  const clean = trimmed.replace(/[:#*•\-–—]/g, "").trim();
  const lower = clean.toLowerCase();

  if (STANDARD_SECTION_KEYS[lower]) {
    return {
      isHeading: true,
      heading: trimmed.replace(/[:#*•\-–—]+$/, "").trim(),
      key: STANDARD_SECTION_KEYS[lower],
    };
  }

  if (/^(?:academic projects|publications?|languages?|volunteering|volunteer experience|leadership|hobbies|interests|references|coursework|awards?)$/i.test(clean)) {
    return {
      isHeading: true,
      heading: trimmed.replace(/[:#*•\-–—]+$/, "").trim(),
      key: `custom:${trimmed.replace(/[:#*•\-–—]+$/, "").trim()}`,
    };
  }

  const words = clean.split(/\s+/);
  if (words.length <= 4 && clean === clean.toUpperCase() && clean.length >= 4 && !/^(FULL STACK|SOFTWARE ENGINEER|DEVELOPER|RESUME|CURRICULUM)/i.test(clean)) {
    return {
      isHeading: true,
      heading: trimmed.replace(/[:#*•\-–—]+$/, "").trim(),
      key: `custom:${trimmed.replace(/[:#*•\-–—]+$/, "").trim()}`,
    };
  }

  return { isHeading: false, heading: "", key: "" };
}

const DATE_RANGE_REGEX = /(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+)?\d{4}\s*[-–—to]\s*(?:present|current|(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+)?\d{4})/i;
const SINGLE_MONTH_YEAR_REGEX = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{4}\b/i;

function isProjectHeaderLine(line: string, nextLine?: string): boolean {
  if (/^[•\-\*▪▫·]\s*/.test(line)) return false;
  if (/^[a-z,;\)]/.test(line)) return false;

  const hasDate = DATE_RANGE_REGEX.test(line) || SINGLE_MONTH_YEAR_REGEX.test(line);
  if (hasDate && line.length < 120) return true;

  if (nextLine && (/react|node|javascript|python|java|css|tailwind|html|express|sql|django|flask/i.test(nextLine) || nextLine.includes(","))) {
    return true;
  }

  return false;
}

// ─── Deterministic Rule-Based Parser Implementation ───────────────────────────

export function parseLosslessResumeText(rawText: string): LosslessResume {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim());
  const detected_order: string[] = [];
  const sections: any[] = [];
  const unmatched_text: string[] = [];

  interface SectionSlice {
    key: string;
    heading: string;
    lines: string[];
  }

  const slices: SectionSlice[] = [];
  let headerLines: string[] = [];
  let currentSlice: SectionSlice | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    const headingCheck = isSectionHeadingLine(line);
    if (headingCheck.isHeading && i > 0) {
      if (currentSlice) {
        slices.push(currentSlice);
      } else {
        headerLines = lines.slice(0, i).filter(Boolean);
      }
      currentSlice = {
        key: headingCheck.key,
        heading: headingCheck.heading,
        lines: [],
      };
      continue;
    }

    if (currentSlice) {
      currentSlice.lines.push(line);
    } else {
      headerLines.push(line);
    }
  }

  if (currentSlice) {
    slices.push(currentSlice);
  }

  // 1. Personal Info
  let name = "";
  let title = "";
  let email = "";
  let phone = "";
  let location = "";
  const links: Array<{ label: string; url: string }> = [];

  for (const hLine of headerLines) {
    const emailMatch = hLine.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (emailMatch && !email) email = emailMatch[0];

    const phoneMatch = hLine.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\+?\d{10,12}/);
    if (phoneMatch && !phone) phone = phoneMatch[0];

    const linkMatches = hLine.match(/(?:https?:\/\/|www\.)[^\s|]+|(?:linkedin\.com\/[^\s|]+)|(?:github\.com\/[^\s|]+)/gi) || [];
    for (const link of linkMatches) {
      const cleanLink = link.replace(/[.,;:]$/, "").trim();
      let label = "Link";
      if (/linkedin\.com/i.test(cleanLink)) label = "LinkedIn";
      else if (/github\.com/i.test(cleanLink)) label = "GitHub";
      else if (/portfolio/i.test(cleanLink)) label = "Portfolio";
      links.push({ label, url: cleanLink });
    }

    if (/india|remote|usa|bangalore|hyderabad|pune|mumbai|delhi/i.test(hLine) && !location) {
      location = hLine.replace(/^[•|,\s]+/, "").trim();
    } else if (!name && !emailMatch && !phoneMatch && linkMatches.length === 0 && hLine.length < 50) {
      name = hLine;
    } else if (name && !title && !emailMatch && !phoneMatch && linkMatches.length === 0 && hLine.length < 60) {
      title = hLine;
    }
  }

  detected_order.push("personal_info");
  sections.push({
    key: "personal_info",
    heading: "",
    type: "contact",
    name,
    title,
    email,
    phone,
    location,
    links,
  });

  // Helper: joins line wraps into complete sentences/bullets
  function joinBullets(rawLines: string[]): string[] {
    const bullets: string[] = [];
    let current = "";

    for (const l of rawLines) {
      const isBullet = /^[•\-\*▪▫·]\s*/.test(l);
      if (isBullet) {
        if (current) bullets.push(current.trim());
        current = l.replace(/^[•\-\*▪▫·]\s*/, "").trim();
      } else if (current) {
        current += ` ${l.trim()}`;
      } else {
        current = l.trim();
      }
    }
    if (current) bullets.push(current.trim());
    return bullets;
  }

  // 2. Process Section Slices
  for (const slice of slices) {
    detected_order.push(slice.key);

    if (slice.key === "summary") {
      const fullText = slice.lines.join(" ").replace(/\s{2,}/g, " ").trim();
      sections.push({
        key: "summary",
        heading: slice.heading,
        type: "text",
        text: fullText,
      });
      continue;
    }

    if (slice.key === "skills") {
      const groups: Array<{ label: string; items: string[] }> = [];
      for (const line of slice.lines) {
        const clean = line.replace(/^[•\-\*▪▫·]\s*/, "").trim();
        const colonIdx = clean.indexOf(":");
        if (colonIdx > 0 && colonIdx < 40) {
          const label = clean.slice(0, colonIdx).trim();
          const itemsStr = clean.slice(colonIdx + 1).trim();
          const items = itemsStr.split(/[,|•]/).map((s) => s.trim()).filter(Boolean);
          groups.push({ label, items });
        } else {
          const items = clean.split(/[,|•]/).map((s) => s.trim()).filter(Boolean);
          if (items.length > 0) {
            groups.push({ label: "", items });
          }
        }
      }
      sections.push({
        key: "skills",
        heading: slice.heading,
        type: "skill_groups",
        groups,
      });
      continue;
    }

    if (slice.key === "work_experience" || slice.key === "internships") {
      const entries: any[] = [];
      let currentEntry: any = null;

      for (let i = 0; i < slice.lines.length; i++) {
        const line = slice.lines[i];
        const isBullet = /^[•\-\*▪▫·]\s*/.test(line);

        if (!isBullet) {
          const dateMatch = line.match(DATE_RANGE_REGEX);
          const hasPipe = line.includes("|");

          if (dateMatch || hasPipe) {
            let period_text = dateMatch ? dateMatch[0].trim() : "";
            const beforeDate = dateMatch ? line.slice(0, dateMatch.index).trim() : line;

            let title = "";
            let subtitle = "";
            let location = "";

            if (beforeDate.includes("|")) {
              const parts = beforeDate.split("|").map((p) => p.trim());
              title = parts[0] || "";
              subtitle = parts[1] || "";
            } else {
              title = beforeDate;
            }

            while (i + 1 < slice.lines.length && !/^[•\-\*▪▫·]\s*/.test(slice.lines[i + 1])) {
              i++;
              const nextLine = slice.lines[i];
              if (/india|remote|usa|bangalore|hyderabad|pune|mumbai|delhi/i.test(nextLine)) {
                if (nextLine.includes("•")) {
                  const subParts = nextLine.split("•").map((p) => p.trim());
                  if (subParts[0]) {
                    period_text = period_text ? `${period_text} (${subParts[0]})` : subParts[0];
                  }
                  if (subParts[1]) {
                    location = subParts[1];
                  }
                } else {
                  location = nextLine.replace(/^[•|,\s]+/, "").trim();
                }
              } else if (nextLine.includes("–") || nextLine.includes("-") || nextLine.includes("|")) {
                period_text = period_text ? `${period_text} (${nextLine})` : nextLine;
              }
            }

            currentEntry = {
              title: title.trim(),
              subtitle: subtitle.trim(),
              location: location.trim(),
              start_date: "",
              end_date: "",
              period_text: period_text.trim(),
              tech_line: "",
              bullets: [],
            };
            entries.push(currentEntry);
            continue;
          }
        }

        if (isBullet && currentEntry) {
          const cleanBullet = line.replace(/^[•\-\*▪▫·]\s*/, "").trim();
          currentEntry.bullets.push(cleanBullet);
        } else if (currentEntry && currentEntry.bullets.length > 0) {
          const lastIdx = currentEntry.bullets.length - 1;
          currentEntry.bullets[lastIdx] += ` ${line}`;
        } else {
          unmatched_text.push(line);
        }
      }

      sections.push({
        key: slice.key,
        heading: slice.heading,
        type: "entries",
        entries,
      });
      continue;
    }

    if (slice.key === "projects") {
      const entries: any[] = [];
      let currentProj: any = null;

      for (let i = 0; i < slice.lines.length; i++) {
        const line = slice.lines[i];
        const nextLine = i + 1 < slice.lines.length ? slice.lines[i + 1] : undefined;
        const isBullet = /^[•\-\*▪▫·]\s*/.test(line);

        if (!isBullet && isProjectHeaderLine(line, nextLine)) {
          const dateMatch = line.match(DATE_RANGE_REGEX) || line.match(SINGLE_MONTH_YEAR_REGEX);
          const period_text = dateMatch ? dateMatch[0].trim() : "";
          const title = dateMatch ? line.slice(0, dateMatch.index).trim() : line;

          let tech_line = "";
          if (i + 1 < slice.lines.length && !/^[•\-\*▪▫·]\s*/.test(slice.lines[i + 1])) {
            const nextL = slice.lines[i + 1];
            if (nextL.includes(",") || /react|node|javascript|python|java|css|tailwind|html|express|sql/i.test(nextL)) {
              tech_line = nextL.trim();
              i++;
            }
          }

          currentProj = {
            title: title.trim(),
            subtitle: "",
            location: "",
            start_date: "",
            end_date: "",
            period_text: period_text.trim(),
            tech_line: tech_line.trim(),
            bullets: [],
          };
          entries.push(currentProj);
          continue;
        }

        if (isBullet && currentProj) {
          const cleanBullet = line.replace(/^[•\-\*▪▫·]\s*/, "").trim();
          currentProj.bullets.push(cleanBullet);
        } else if (currentProj && currentProj.bullets.length > 0) {
          const lastIdx = currentProj.bullets.length - 1;
          currentProj.bullets[lastIdx] += ` ${line}`;
        } else {
          unmatched_text.push(line);
        }
      }

      sections.push({
        key: "projects",
        heading: slice.heading,
        type: "entries",
        entries,
      });
      continue;
    }

    if (slice.key === "education") {
      const entries: any[] = [];
      let currentEdu: any = null;

      for (let i = 0; i < slice.lines.length; i++) {
        const line = slice.lines[i];
        const isBullet = /^[•\-\*▪▫·]\s*/.test(line);

        if (!isBullet) {
          const dateMatch = line.match(/\b\d{4}\s*[-–—to]\s*\d{4}\b|\b\d{4}\b/);
          const period_text = dateMatch ? dateMatch[0].trim() : "";
          const degree = dateMatch ? line.slice(0, dateMatch.index).trim() : line;

          let institution = "";
          let score = "";
          let location = "";

          if (i + 1 < slice.lines.length && !/^[•\-\*▪▫·]\s*/.test(slice.lines[i + 1])) {
            i++;
            const nextLine = slice.lines[i];
            if (nextLine.includes("|")) {
              const parts = nextLine.split("|").map((p) => p.trim());
              institution = parts[0] || "";
              score = parts[1] || "";
            } else if (/cgpa|percentage|gpa|%/i.test(nextLine)) {
              score = nextLine;
            } else {
              institution = nextLine;
            }
          }

          const combinedPeriod = score ? (period_text ? `${period_text} | ${score}` : score) : period_text;

          currentEdu = {
            title: degree.trim(),
            subtitle: institution.trim(),
            location,
            start_date: "",
            end_date: "",
            period_text: combinedPeriod.trim(),
            tech_line: "",
            bullets: [],
          };
          entries.push(currentEdu);
          continue;
        }

        if (isBullet && currentEdu) {
          currentEdu.bullets.push(line.replace(/^[•\-\*▪▫·]\s*/, "").trim());
        } else {
          unmatched_text.push(line);
        }
      }

      sections.push({
        key: "education",
        heading: slice.heading,
        type: "entries",
        entries,
      });
      continue;
    }

    if (slice.key === "certifications" || slice.key === "achievements") {
      const items = joinBullets(slice.lines);
      sections.push({
        key: slice.key,
        heading: slice.heading,
        type: "list",
        items,
      });
      continue;
    }

    // Custom Section (custom:<heading>)
    const joinedBullets = joinBullets(slice.lines);
    sections.push({
      key: slice.key,
      heading: slice.heading,
      type: "list",
      text: joinedBullets.length === 1 && !/^[•\-\*]/.test(slice.lines[0]) ? joinedBullets[0] : "",
      items: joinedBullets,
      entries: [],
    });
  }

  return {
    detected_order,
    sections,
    unmatched_text,
    complete: true,
  };
}

// ─── Lossless to Canonical Bridge ─────────────────────────────────────────────

export function losslessToCanonical(
  lossless: LosslessResume,
  metadata?: { pageCount?: number; sourceTextLength?: number }
): CanonicalResume {
  const sections = lossless.sections || [];
  const personalSection = sections.find((s) => s.key === "personal_info") as LosslessPersonalSection | undefined;
  const summarySection = sections.find((s) => s.key === "summary") as LosslessSummarySection | undefined;
  const skillsSection = sections.find((s) => s.key === "skills") as LosslessSkillsSection | undefined;
  const workSection = sections.find((s) => s.key === "work_experience") as LosslessEntriesSection | undefined;
  const internSection = sections.find((s) => s.key === "internships") as LosslessEntriesSection | undefined;
  const projectsSection = sections.find((s) => s.key === "projects") as LosslessEntriesSection | undefined;
  const educationSection = sections.find((s) => s.key === "education") as LosslessEntriesSection | undefined;

  const customSectionsList: CanonicalCustomSection[] = [];
  sections.forEach((sec, idx) => {
    if (!["personal_info", "summary", "skills", "work_experience", "internships", "projects", "education"].includes(sec.key)) {
      const customSec = sec as any;
      const heading = customSec.heading || sec.key.replace(/^custom:/, "");
      const items = customSec.items || (customSec.entries ? customSec.entries.map((e: any) => e.title || e.bullets?.join("; ")) : []);
      customSectionsList.push({
        id: `custom_sec_${idx + 1}`,
        title: heading,
        section_type: items.length > 0 ? "bullets" : "text",
        items: items || [],
        content: customSec.text || null,
      });
    }
  });

  const categorized: Record<string, string[]> = {};
  const normalized: string[] = [];
  if (skillsSection?.groups) {
    for (const grp of skillsSection.groups) {
      const label = grp.label || "Skills";
      categorized[label] = grp.items;
      normalized.push(...grp.items);
    }
  }

  const professional_experience: any[] = [];
  if (workSection?.entries) {
    for (const exp of workSection.entries) {
      professional_experience.push({
        company: exp.subtitle || "Company",
        job_title: exp.title || "Professional Role",
        employment_type: "full-time",
        location: exp.location || null,
        dates: exp.period_text || null,
        duration: null,
        current_status: /present|current/i.test(exp.period_text || ""),
        responsibilities: exp.bullets || [],
        technologies: exp.tech_line ? exp.tech_line.split(/[,|]/).map((s) => s.trim()).filter(Boolean) : [],
        projects: [],
        achievements: [],
        measurable_results: [],
        description: exp.bullets && exp.bullets.length > 0 ? exp.bullets.join("\n") : null,
      });
    }
  }

  const internship_experience: any[] = [];
  if (internSection?.entries) {
    for (const intern of internSection.entries) {
      internship_experience.push({
        company: intern.subtitle || "Organization",
        role: intern.title || "Intern",
        dates: intern.period_text || null,
        duration: null,
        technologies: intern.tech_line ? intern.tech_line.split(/[,|]/).map((s) => s.trim()).filter(Boolean) : [],
        skills: [],
        responsibilities: intern.bullets || [],
        contribution: null,
        projects: [],
        achievements: [],
        measurable_results: [],
        description: intern.bullets && intern.bullets.length > 0 ? intern.bullets.join("\n") : null,
      });
    }
  }

  const projects: any[] = [];
  if (projectsSection?.entries) {
    for (const p of projectsSection.entries) {
      projects.push({
        name: p.title || "Project",
        type: null,
        objective: null,
        problem_solved: null,
        candidate_contribution: null,
        technologies: p.tech_line ? p.tech_line.split(/[,|]/).map((s) => s.trim()).filter(Boolean) : [],
        frameworks: [],
        tools: [],
        implementation_details: p.bullets && p.bullets.length > 0 ? p.bullets.join("\n") : null,
        architecture: null,
        technical_depth: null,
        results: null,
        measurable_impact: null,
        duration: p.period_text || null,
        url: p.link || null,
        original_description: p.bullets && p.bullets.length > 0 ? p.bullets.join("\n") : null,
        complexity: "intermediate",
      });
    }
  }

  const education: any[] = [];
  if (educationSection?.entries) {
    for (const edu of educationSection.entries) {
      education.push({
        degree: edu.title || null,
        specialization: null,
        field_of_study: null,
        institution: edu.subtitle || null,
        university: null,
        location: edu.location || null,
        start_date: edu.period_text ? edu.period_text.split(/[-–—to|]/)[0]?.trim() || null : null,
        end_date: edu.period_text ? edu.period_text.split(/[-–—to|]/)[1]?.trim() || null : null,
        graduation_year: edu.period_text || null,
        status: null,
        cgpa: edu.period_text?.includes("CGPA") ? edu.period_text.replace(/.*CGPA:?/i, "").trim() : null,
        percentage: null,
        relevant_coursework: null,
        academic_achievements: edu.bullets && edu.bullets.length > 0 ? edu.bullets : null,
        honors: null,
        other_details: null,
      });
    }
  }

  const contact_information: any = {};
  if (personalSection?.name) {
    contact_information.full_name = { value: personalSection.name, evidence: personalSection.name, source: "lossless" };
  }
  if (personalSection?.email) {
    contact_information.email = { value: personalSection.email, evidence: personalSection.email, source: "lossless" };
  }
  if (personalSection?.phone) {
    contact_information.phone = { value: personalSection.phone, evidence: personalSection.phone, source: "lossless" };
  }
  if (personalSection?.location) {
    contact_information.location = { value: personalSection.location, evidence: personalSection.location, source: "lossless" };
  }
  const linkedinLink = personalSection?.links?.find((l) => /linkedin/i.test(l.label) || /linkedin\.com/i.test(l.url));
  if (linkedinLink) {
    contact_information.linkedin = { value: linkedinLink.url, evidence: linkedinLink.url, source: "lossless" };
  }
  const githubLink = personalSection?.links?.find((l) => /github/i.test(l.label) || /github\.com/i.test(l.url));
  if (githubLink) {
    contact_information.github = { value: githubLink.url, evidence: githubLink.url, source: "lossless" };
  }
  const portfolioLink = personalSection?.links?.find((l) => /portfolio/i.test(l.label) || /portfolio/i.test(l.url));
  if (portfolioLink) {
    contact_information.portfolio = { value: portfolioLink.url, evidence: portfolioLink.url, source: "lossless" };
  }

  const canonical: CanonicalResume = {
    contact_information,
    candidate: {
      candidate_type: professional_experience.length > 0 ? "experienced" : "fresher",
      candidate_type_evidence: `Lossless parser extracted ${professional_experience.length} professional experience entries and ${internship_experience.length} internship entries.`,
    },
    professional_summary: {
      raw_text: summarySection?.text || null,
      target_role: personalSection?.title || null,
      technical_skills_mentioned: [],
      generic_statements: [],
    },
    skills: {
      categorized,
      normalized,
      evidence: [],
    },
    professional_experience,
    internship_experience,
    projects,
    education,
    certifications: [],
    achievements: [],
    custom_sections: customSectionsList,
    cross_section_evidence: [],
    missing_information: [],
    needsReview: false,
    detected_order: lossless.detected_order,
    unmatched_text: lossless.unmatched_text,
    lossless,
    parser_metadata: {
      parser: "lossless",
      version: "2.0",
      extraction_status: "complete",
      source_text_length: metadata?.sourceTextLength || 0,
      page_count: metadata?.pageCount || 1,
      warnings: [],
    },
  };

  return canonical;
}
