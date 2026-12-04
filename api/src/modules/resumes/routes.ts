import { Router } from "express";
import { mkdirSync } from "fs";
import { readFile, unlink } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import multer from "multer";
import { PDFParse } from "pdf-parse";
import { z } from "zod";

import { db } from "@/db";
import {
  achievements,
  analysisIssues,
  certifications,
  chatConversations,
  chatMessages,
  education,
  experiences,
  personalInformation,
  projects,
  resumeSectionSettings,
  resumeAnalyses,
  resumeUploads,
  resumeVersions,
  resumes,
  skills,
  jobDescriptions,
  jobMatches,
} from "@/db/schema";
import { requireAuth } from "@/middlewares/auth";
import { uploadRateLimit, aiRateLimit } from "@/middlewares/rate-limit";
import { parseResumeText } from "@/services/parsing/resume-parser";
import { separateProjectTechAndClient } from "@/services/parsing/project-tech-client";
import {
  categorizedFromSkillRows,
  normalizeExtractionSkillCategory,
} from "@/services/parsing/extraction-skill-categories";
import { extractPdfEmbeddedLinks } from "@/services/pdf/pdf-link-extractor";
import { analyzeResumeSkills } from "@/services/skill-intelligence";
import { getOwnedResumeId, getResumeSnapshot } from "@/services/resume/resume-snapshot";
import aiAssistantRouter from "@/modules/ai-assistant/ai-assistant.routes";
import { generateResumePdf } from "@/services/pdf/pdf-generator";
import { generateResumeDocxBuffer } from "@/services/docx/resume-docx-generator";
import { generateSuggestion } from "@/services/ai/ai";
import { answerResumeQuestion } from "@/services/chat";
import { parseResumeWithGrok, analyzeExtractionQuality } from "@/services/parsing/grok-resume-parser";
import { parseResumeV2, v2ToCanonical } from "@/services/parsing/v2";
import type { ParsedResumeV2 } from "@/services/parsing/v2";
import { env } from "@/config/env";
import { parseJdWithGrok } from "@/services/parsing/grok-jd-parser";
import { matchResumeWithJd } from "@/services/matching/canonical-jd-matcher";
import { matchResumeToJD } from "@/services/matching/semantic-matcher";
import { extractJobTitle } from "@/services/matching/jd-analyzer";
import { awaitingConfirmation, scoreConfirmedResume, UNAVAILABLE_QUALITATIVE } from "@/services/ats/four-level-scorer";
import { canonicalForScoring } from "@/services/ats/scoring-view";
import { persistReviewedCanonical } from "@/services/resume/persist-uploaded-resume";
import { confirmReviewedExperienceLevel } from "@/services/resume/review-save";
import { reviewedResumeSchema } from "@/services/resume/apply-reviewed-resume";
import { reparseScoreTransition, restoredResumeFields, shouldArchiveBeforeReparse } from "@/services/ats/reparse-score";
import { evaluateQualitativeAts } from "@/services/ats/qualitative-ats";
import { atsRewriteRequestSchema, isRewriteAiConfigured, suggestAtsRewrites } from "@/services/ats/ats-rewrites";
import { flushCanonicalAndRescore, rescoreConfirmedResume } from "@/services/ats/confirmed-ats";
import { buildAtsReadabilityReport } from "@/services/ats/ats-readability";
import { scheduleBackgroundRescore } from "@/services/ats/rescore-scheduler";
import { scheduleCanonicalSync, scoringSnapshotFromDb, syncCanonicalFromDatabase } from "@/services/resume/canonical-sync";
import { EXPERIENCE_LEVELS } from "@/services/ats/four-level-spec";
import { normalizeEducation } from "@/services/parsing/education-normalizer";
import { CanonicalResume, CanonicalResumeSchema } from "@/services/resume/canonical-resume";
import { mapCanonicalResumeToDatabaseRows, selectResumeTargetRole } from "@/services/resume/resume-db-mapper";
import { persistParsedResumeUpload } from "@/services/resume/persist-uploaded-resume";
import { isSelectableTextAbsent, SCANNED_PDF_MESSAGE } from "@/services/parsing/selectable-text";
import { commitAfterObjectUpload, readStoredResumeBytes } from "@/services/storage/resume-file-storage";
import { analyzeResumeForPerfectScore } from "@/services/ai/ai-perfect-score";
import { validateResumeDocument } from "@/services/resume/resume-validator";
import { ResumeOrchestrator } from "@/agents/orchestrator";
import { runResumeAssistant } from "@/agents/resume-assistant-agent";
import { commitResumeProposal } from "@/services/resume/resume-proposal-committer";
import { findSimilarResumes, refreshResumeEmbedding } from "@/services/resume/resume-embeddings";
import { ResumeProposalSchema } from "@/agents/resume-assistant-types";
import { extractStructuredResumeData } from "@/services/parsing/resume-structure-extractor";
import {
  createResumeSchema,
  updateResumeSchema,
  renameResumeSchema,
  personalSchema,
  experienceSchema,
  educationSchema,
  skillSchema,
  projectSchema,
  certificationSchema,
  achievementSchema,
  summarySchema,
  sectionSettingsSchema,
  aiSuggestionRequestSchema,
  chatRequestSchema,
  acceptProposalSchema,
  jobDescriptionSchema,
  applyActionSchema,
  versionSchema,
  reorderSchema,
} from "./resumes.schema";
import { resumesService, validateResumeUpload } from "./resumes.service";
import { extractResumeFromBuffer } from "@/services/resume/unified-resume-extractor";

const ownedResume = (resumeId: string, userId: string) => resumesService.getOwnedResume(resumeId, userId);
const safeStr = (val: unknown, maxLen: number, fallback?: string) => resumesService.safeStr(val, maxLen, fallback);
const safeNullableStr = (val: unknown, maxLen: number) => resumesService.safeNullableStr(val, maxLen);
const isValidPdfHeader = (buffer: Buffer) => resumesService.isValidPdfHeader(buffer);

async function sendStoredUpload(
  res: { status: (code: number) => { json: (body: unknown) => void }; headersSent: boolean; send: (body: Buffer) => void },
  upload: { s3Key?: string | null; fileData?: string | null; storedPath?: string | null }
) {
  try {
    const bytes = await readStoredResumeBytes(upload);
    if (!bytes) {
      res.status(404).json({ error: "FILE_UNAVAILABLE", message: "The PDF binary could not be located in database or disk." });
      return;
    }
    res.send(bytes);
  } catch (error) {
    if (res.headersSent) return;
    const code = (error as { code?: string }).code;
    if (code === "STORAGE_NOT_CONFIGURED") {
      res.status(503).json({ error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." });
      return;
    }
    console.error("[ResumeDownload] Stored file could not be read.");
    res.status(500).json({ error: "STORAGE_READ_FAILED", message: "The original file could not be read." });
  }
}

const router = Router();
const uploadDirectory = path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? "uploads");
mkdirSync(uploadDirectory, { recursive: true });
const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || "").toLowerCase();
    if (ext === ".doc") {
      callback(new Error("Legacy .doc is not supported. Save as .docx."));
      return;
    }
    const allowedExt = ext === ".pdf" || ext === ".docx";
    const allowedMime =
      mime === "application/pdf" ||
      mime === "application/x-pdf" ||
      mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      mime === "application/octet-stream" ||
      mime === "";
    if (!allowedExt || !allowedMime) {
      callback(new Error("Only PDF and DOCX files are supported."));
      return;
    }
    callback(null, true);
  },
});

/** @deprecated use resumeUpload */
const pdfUpload = resumeUpload;

const jdStorage = multer.diskStorage({
  destination(_req, _file, callback) {
    callback(null, uploadDirectory);
  },
  filename(_req, file, callback) {
    const ext = path.extname(file.originalname).toLowerCase();
    callback(null, `jd-${randomUUID()}${ext}`);
  },
});

const jdDocumentUpload = multer({
  storage: jdStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, callback) {
    const ext = path.extname(file.originalname).toLowerCase();
    if ([".pdf", ".txt", ".md", ".text"].includes(ext)) {
      callback(null, true);
    } else {
      callback(new Error("UNSUPPORTED_FILE_TYPE"));
    }
  },
});

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeSectionScores(raw: Record<string, any> | undefined | null) {
  if (!raw || typeof raw !== "object") return raw;
  const canonicalOrder = ["contact", "summary", "experience", "internship", "education", "skills", "projects", "certifications", "achievements"];
  const result: Record<string, any> = {};

  for (const key of canonicalOrder) {
    if (raw[key]) {
      result[key] = raw[key];
    } else if (key === "experience" && (raw.workExperience || raw.experiences || raw.professionalExperience || raw.professional_experience || raw.work_experience)) {
      result.experience = raw.workExperience || raw.experiences || raw.professionalExperience || raw.professional_experience || raw.work_experience;
    } else if (key === "internship" && (raw.internships || raw.internship_experience)) {
      result.internship = raw.internships || raw.internship_experience;
    } else if (key === "contact" && (raw.personal || raw.personalInformation || raw.contact_information || raw.contactInformation)) {
      result.contact = raw.personal || raw.personalInformation || raw.contact_information || raw.contactInformation;
    }
  }

  const aliasKeys = new Set([
    "workExperience", "experiences", "internships", "personal", "personalInformation",
    "professionalExperience", "professional_experience", "internship_experience", "work_experience",
    "contact_information", "contactInformation", "professionalsummary", "technical_skills", "technicalskills"
  ]);
  for (const [k, v] of Object.entries(raw)) {
    if (!aliasKeys.has(k) && !result[k]) {
      result[k] = v;
    }
  }

  return result;
}

async function getOrCreateCanonicalResume(resumeId: string): Promise<CanonicalResume> {
  const [resRow] = await db
    .select({
      id: resumes.id,
      name: resumes.name,
      targetRole: resumes.targetRole,
      professionalSummary: resumes.professionalSummary,
      canonicalResume: resumes.canonicalResume,
    })
    .from(resumes)
    .where(eq(resumes.id, resumeId))
    .limit(1);

  if (resRow?.canonicalResume) {
    const canonical = resRow.canonicalResume as CanonicalResume;
    if (!canonical.contact_information) {
      canonical.contact_information = {};
    }
    const contact = canonical.contact_information;
    let needsUpdate = false;

    const hasName = Boolean(contact.full_name?.value && contact.full_name.value.trim().length > 1);
    const hasEmail = Boolean(contact.email?.value && contact.email.value.includes("@"));
    const hasPhone = Boolean(contact.phone?.value && contact.phone.value.replace(/\D/g, "").length >= 7);

    if (!hasName || !hasEmail || !hasPhone) {
      const [personal] = await db
        .select()
        .from(personalInformation)
        .where(eq(personalInformation.resumeId, resumeId))
        .limit(1);

      if (personal) {
        if (!hasName && personal.fullName) {
          contact.full_name = { value: personal.fullName, evidence: personal.fullName, source: "database" };
          needsUpdate = true;
        }
        if (!hasEmail && personal.email) {
          contact.email = { value: personal.email, evidence: personal.email, source: "database" };
          needsUpdate = true;
        }
        if (!hasPhone && personal.phone) {
          contact.phone = { value: personal.phone, evidence: personal.phone, source: "database" };
          needsUpdate = true;
        }
        if (!contact.linkedin?.value && personal.linkedin) {
          contact.linkedin = { value: personal.linkedin, evidence: personal.linkedin, source: "database" };
          needsUpdate = true;
        }
        if (!contact.github?.value && personal.github) {
          contact.github = { value: personal.github, evidence: personal.github, source: "database" };
          needsUpdate = true;
        }
        if (!contact.portfolio?.value && personal.portfolio) {
          contact.portfolio = { value: personal.portfolio, evidence: personal.portfolio, source: "database" };
          needsUpdate = true;
        }
      }

      const stillMissingName = !contact.full_name?.value || contact.full_name.value.trim().length <= 1;
      const stillMissingEmail = !contact.email?.value || !contact.email.value.includes("@");
      const stillMissingPhone = !contact.phone?.value || contact.phone.value.replace(/\D/g, "").length < 7;

      if (stillMissingName || stillMissingEmail || stillMissingPhone) {
        const [latestUpload] = await db
          .select({ extractedText: resumeUploads.extractedText })
          .from(resumeUploads)
          .where(eq(resumeUploads.resumeId, resumeId))
          .orderBy(desc(resumeUploads.createdAt))
          .limit(1);

        if (latestUpload?.extractedText) {
          const parsed = parseResumeText(latestUpload.extractedText);
          if (stillMissingName && parsed.personal?.fullName) {
            contact.full_name = { value: parsed.personal.fullName, evidence: parsed.personal.fullName, source: "header_fallback" };
            needsUpdate = true;
          }
          if (stillMissingEmail && parsed.personal?.email) {
            contact.email = { value: parsed.personal.email, evidence: parsed.personal.email, source: "header_fallback" };
            needsUpdate = true;
          }
          if (stillMissingPhone && parsed.personal?.phone) {
            contact.phone = { value: parsed.personal.phone, evidence: parsed.personal.phone, source: "header_fallback" };
            needsUpdate = true;
          }
          if (!contact.linkedin?.value && parsed.personal?.linkedin) {
            contact.linkedin = { value: parsed.personal.linkedin, evidence: parsed.personal.linkedin, source: "header_fallback" };
            needsUpdate = true;
          }
          if (!contact.github?.value && parsed.personal?.github) {
            contact.github = { value: parsed.personal.github, evidence: parsed.personal.github, source: "header_fallback" };
            needsUpdate = true;
          }
        }
      }

      if (needsUpdate) {
        canonical.contact_information = contact;
        const updatePayload: Record<string, any> = { canonicalResume: canonical };
        if (contact.full_name?.value && (!resRow.name || resRow.name === "Uploaded Resume")) {
          updatePayload.name = `${contact.full_name.value} - Resume`;
        }
        await db.update(resumes).set(updatePayload).where(eq(resumes.id, resumeId));

        const personalBackfill = {
          fullName: safeNullableStr(contact.full_name?.value, 255),
          email: safeNullableStr(contact.email?.value, 255),
          phone: safeNullableStr(contact.phone?.value, 50),
          location: safeNullableStr(contact.location?.value, 255),
          linkedin: safeNullableStr(contact.linkedin?.value, 500),
          github: safeNullableStr(contact.github?.value, 500),
          portfolio: safeNullableStr(contact.portfolio?.value, 500),
        };
        if (Object.values(personalBackfill).some(Boolean)) {
          await db.insert(personalInformation).values({
            resumeId,
            ...personalBackfill,
            updatedAt: new Date(),
          }).onConflictDoUpdate({
            target: personalInformation.resumeId,
            set: { ...personalBackfill, updatedAt: new Date() },
          });
        }
      }
    }

    // Clean professionalSummary ONLY if it is an accidental contact header leak (< 100 chars with email & phone)
    const isPureContactHeader = (text?: string | null) => {
      if (!text || text.trim().length === 0) return false;
      const t = text.trim();
      if (t.length > 100 && /\b(experience|developer|engineer|specialist|skilled|motivated|passionate|delivering|designing|proficient|building)\b/i.test(t)) {
        return false;
      }
      const hasEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(t);
      const hasPhone = /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\b\d{10}\b/.test(t);
      return t.length < 100 && hasEmail && hasPhone;
    };

    if (canonical.professional_summary?.raw_text && isPureContactHeader(canonical.professional_summary.raw_text)) {
      canonical.professional_summary.raw_text = null;
      await db.update(resumes).set({ professionalSummary: null, canonicalResume: canonical }).where(eq(resumes.id, resumeId));
    }

    if (resRow?.professionalSummary && isPureContactHeader(resRow.professionalSummary)) {
      await db.update(resumes).set({ professionalSummary: null }).where(eq(resumes.id, resumeId));
    }

    return canonical;
  }

  const [
    [personal],
    experienceRows,
    educationRows,
    skillRows,
    projectRows,
    certificationRows,
    achievementRows,
    [latestUpload],
  ] = await Promise.all([
    db.select().from(personalInformation).where(eq(personalInformation.resumeId, resumeId)).limit(1),
    db.select().from(experiences).where(eq(experiences.resumeId, resumeId)).orderBy(asc(experiences.displayOrder)),
    db.select().from(education).where(eq(education.resumeId, resumeId)).orderBy(asc(education.displayOrder)),
    db.select().from(skills).where(eq(skills.resumeId, resumeId)).orderBy(asc(skills.displayOrder)),
    db.select().from(projects).where(eq(projects.resumeId, resumeId)).orderBy(asc(projects.displayOrder)),
    db.select().from(certifications).where(eq(certifications.resumeId, resumeId)).orderBy(asc(certifications.displayOrder)),
    db.select().from(achievements).where(eq(achievements.resumeId, resumeId)).orderBy(asc(achievements.displayOrder)),
    db.select().from(resumeUploads).where(eq(resumeUploads.resumeId, resumeId)).orderBy(desc(resumeUploads.createdAt)).limit(1),
  ]);

  const rawText = latestUpload?.extractedText || "";
  const meta = analyzeExtractionQuality(rawText);

  const internshipRecords: any[] = [];
  const professionalRecords: any[] = [];

  experienceRows.forEach((exp) => {
    const combined = `${exp.jobTitle} ${exp.company} ${exp.description || ""}`;
    const isFullTime = /full[- ]?time/i.test(combined);
    const hasPermanentTitle = /(?:junior\s+)?software\s+engineer|\bfull[- ]?stack\b|\bdeveloper\b|\bconsultant\b|\banalyst\b/i.test(exp.jobTitle) && !/internship|intern$/i.test(exp.jobTitle.trim());
    const isIntern = /intern|trainee|apprentice/i.test(`${exp.jobTitle} ${exp.company}`) && !isFullTime && !hasPermanentTitle;

    if (isIntern) {
      internshipRecords.push({
        company: exp.company,
        role: exp.jobTitle,
        dates: [exp.startDate?.toISOString()?.slice(0, 10), exp.endDate?.toISOString()?.slice(0, 10)].filter(Boolean).join(" - ") || null,
        duration: null,
        technologies: [],
        skills: [],
        responsibilities: exp.description ? [exp.description] : [],
        contribution: null,
        projects: [],
        achievements: [],
        measurable_results: [],
        description: exp.description || null,
      });
    } else {
      let cleanTitle = exp.jobTitle
        .replace(/\s*\/\s*trainee\s*intern/i, "")
        .replace(/\s*\(intern\)/gi, "")
        .trim();
      if (!/full[- ]?time/i.test(cleanTitle) && isFullTime) {
        cleanTitle = `${cleanTitle} (Full-Time)`;
      }

      professionalRecords.push({
        company: exp.company,
        job_title: cleanTitle || exp.jobTitle,
        employment_type: isFullTime ? "full-time" : null,
        location: exp.location || null,
        dates: [exp.startDate?.toISOString()?.slice(0, 10), exp.endDate?.toISOString()?.slice(0, 10)].filter(Boolean).join(" - ") || null,
        duration: null,
        current_status: exp.currentlyWorking || null,
        responsibilities: exp.description ? [exp.description] : [],
        technologies: [],
        projects: [],
        achievements: [],
        measurable_results: [],
        description: exp.description || null,
      });
    }
  });

  const educationRecords = educationRows.map((edu) => {
    const norm = normalizeEducation({
      degree: edu.degree,
      fieldOfStudy: edu.fieldOfStudy,
      institution: edu.institution,
      startDate: edu.startDate?.toISOString()?.slice(0, 10),
      endDate: edu.endDate?.toISOString()?.slice(0, 10),
      cgpa: edu.gpa,
      location: edu.location,
      relevantCoursework: edu.relevantCoursework,
      honors: edu.honors,
    });
    return {
      degree: norm.degree,
      specialization: null,
      field_of_study: norm.fieldOfStudy,
      institution: norm.institution,
      university: null,
      location: norm.location,
      start_date: norm.startDate,
      end_date: norm.endDate,
      graduation_year: norm.graduationYear,
      status: null,
      cgpa: norm.cgpa,
      percentage: norm.percentage,
      relevant_coursework: norm.relevantCoursework ? [norm.relevantCoursework] : null,
      academic_achievements: null,
      honors: norm.honors ? [norm.honors] : null,
      other_details: null,
    };
  });

  const canonical: CanonicalResume = {
    parser_metadata: {
      parser: "database_snapshot",
      version: "1.0",
      extraction_status: meta.extraction_status,
      source_text_length: meta.source_text_length,
      page_count: meta.page_count,
      warnings: meta.warnings,
    },
    candidate: {
      candidate_type: professionalRecords.length > 0 ? "experienced" : "fresher",
      candidate_type_evidence: `Reconstructed from DB: ${professionalRecords.length} professional, ${internshipRecords.length} internships.`,
    },
    contact_information: {
      full_name: { value: personal?.fullName || null, evidence: personal?.fullName || null, source: "database" },
      email: { value: personal?.email || null, evidence: personal?.email || null, source: "database" },
      phone: { value: personal?.phone || null, evidence: personal?.phone || null, source: "database" },
      linkedin: { value: personal?.linkedin || null, evidence: personal?.linkedin || null, source: "database" },
      github: { value: personal?.github || null, evidence: personal?.github || null, source: "database" },
      portfolio: { value: personal?.portfolio || null, evidence: personal?.portfolio || null, source: "database" },
      location: { value: personal?.location || null, evidence: personal?.location || null, source: "database" },
    },
    professional_summary: {
      raw_text: resRow?.professionalSummary || null,
      professional_identity: resRow?.targetRole || null,
      technical_skills_mentioned: [],
      career_direction: null,
      target_role: resRow?.targetRole || null,
      specificity: resRow?.professionalSummary ? "medium" : null,
      generic_statements: [],
    },
    skills: {
      categorized: categorizedFromSkillRows(skillRows),
      normalized: skillRows.map((s) => s.name),
      evidence: skillRows.map((s) => ({
        skill: s.name,
        normalized_skill: s.name,
        category: normalizeExtractionSkillCategory(s.category),
        evidence_level: "listed_only" as const,
        sources: [{ section: "skills", evidence: s.name }],
      })),
    },
    education: educationRecords,
    internship_experience: internshipRecords,
    professional_experience: professionalRecords,
    projects: projectRows.map((p) => {
      const bullets = Array.isArray(p.bulletPoints)
        ? p.bulletPoints.filter((b: unknown): b is string => typeof b === "string" && Boolean(b.trim()))
        : [];
      return {
        name: p.name,
        type: null,
        objective: null,
        problem_solved: null,
        candidate_contribution: null,
        technologies: p.technologies ? p.technologies.split(/[,;]/).map((t) => t.trim()) : [],
        frameworks: [],
        tools: [],
        implementation_details: bullets.length > 0 ? bullets.join("\n") : null,
        architecture: null,
        technical_depth: null,
        results: null,
        measurable_impact: null,
        duration: null,
        url: p.projectUrl || null,
        github_url: p.githubUrl || null,
        original_description: p.description || null,
        complexity: "basic",
      };
    }),
    certifications: certificationRows.map((c) => ({
      name: c.name,
      issuer: c.issuer || null,
      date: c.issueDate?.toISOString() || null,
      year: null,
      credential_id: c.credentialId || null,
      credential_url: c.credentialUrl || null,
      description: null,
      related_skills: [],
    })),
    achievements: achievementRows.map((a) => ({
      title: a.title,
      type: a.type || null,
      organization: a.organization || null,
      date: a.achievementDate?.toISOString() || null,
      description: a.description || null,
      measurable_result: null,
      candidate_contribution: null,
    })),
    cross_section_evidence: [],
    missing_information: [],
  };

  await db.update(resumes).set({ canonicalResume: canonical }).where(eq(resumes.id, resumeId));
  return canonical;
}

router.use(requireAuth);

router.param("id", (req, res, next, value) => {
  const resumeId = Array.isArray(value) ? value[0] : String(value || "");
  if (!UUID_REGEX.test(resumeId)) {
    res.status(400).json({
      error: "INVALID_RESUME_ID",
      message: "Resume id must be a backend UUID. Create or open a resume from Upload, Scratch, or Templates instead of a local draft id.",
    });
    return;
  }
  next();
});

router.use((req, res, next) => {
  res.on("finish", () => {
    if (req.method === "GET" || req.method === "HEAD" || res.statusCode >= 400) return;
    const rawId = req.params.id;
    const resumeId = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!resumeId || !UUID_REGEX.test(resumeId)) return;
    void refreshResumeEmbedding(resumeId);
  });
  next();
});

router.post("/extract-jd-file", jdDocumentUpload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: "VALIDATION_ERROR", message: "Please upload a job description file (.pdf, .txt)." });
  }

  try {
    const ext = path.extname(file.originalname).toLowerCase();
    let text = "";

    if (ext === ".pdf" || file.mimetype === "application/pdf") {
      const buffer = await readFile(file.path);
      const parser = new PDFParse({ data: buffer });
      const result = await parser.getText();
      await parser.destroy().catch(() => undefined);
      text = (result.text || "").trim();
      if (Array.isArray(result.pages) && result.pages.length > 0) {
        const pageTexts = result.pages.map((p: any) => (p.text || "").trim()).filter(Boolean);
        const combined = pageTexts.join("\n\n").trim();
        if (combined.length > text.length) {
          text = combined;
        }
      }
    } else {
      text = await readFile(file.path, "utf8");
    }

    await unlink(file.path).catch(() => undefined);

    const trimmed = text.trim();
    if (!trimmed) {
      return res.status(422).json({ error: "EMPTY_FILE", message: "The file appears to be empty or could not be read." });
    }

    const title = extractJobTitle(trimmed);
    return res.json({ text: trimmed, title: title || null });
  } catch (err) {
    await unlink(file.path).catch(() => undefined);
    console.error("Error extracting JD file:", err);
    return res.status(500).json({ error: "PARSE_ERROR", message: "Failed to extract text from the file. Please try pasting the text directly." });
  }
});

router.post("/upload", uploadRateLimit, resumeUpload.single("file"), async (req, res, next) => {
  const file = req.file;
  console.log(
    `[ResumeUpload] received file=${file?.originalname || "none"} bytes=${file?.buffer?.length || 0} user=${res.locals.user?.id || "anon"}`
  );
  try {
    if (!file) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "A PDF or DOCX file is required." });
      return;
    }
    const validation = validateResumeUpload(file);
    if (!validation.valid) {
      res.status(validation.status).json({ error: validation.error, message: validation.message });
      return;
    }

    const buffer = file.buffer;

    let extraction;
    try {
      extraction = await extractResumeFromBuffer(buffer, file.originalname);
    } catch {
      console.error("Resume text extraction error.");
      res.status(422).json({
        error: "PARSE_FAILED",
        message: "The file could not be parsed. Please try another PDF or DOCX.",
      });
      return;
    }

    const extractedText = extraction.text;
    const embeddedLinks = extraction.embeddedLinks;
    const pageCount = extraction.pageCount;

    if (isSelectableTextAbsent(extractedText)) {
      res.status(422).json({ error: "SCANNED_PDF", message: SCANNED_PDF_MESSAGE });
      return;
    }

  const docValidation = validateResumeDocument(extractedText, file.originalname);
    if (!docValidation.isResume) {
      console.warn(`[ResumeUpload] Non-resume rejected: ${docValidation.detectedDocType}.`);
      res.status(422).json({
        error: "NOT_A_RESUME",
        message: docValidation.reason,
        detectedType: docValidation.detectedDocType,
      });
      return;
    }

    const mimeType =
      validation.kind === "docx"
        ? file.mimetype || "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : file.mimetype || "application/pdf";

    const parserMode = env.resumeParserV2;
    let v2: ParsedResumeV2 | null = null;
    if (parserMode === "on" || parserMode === "shadow") {
      const kind = validation.kind === "docx" ? "docx" : "pdf";
      v2 = await parseResumeV2(buffer, kind).catch((err) => {
        console.error("[ResumeParserV2]", err);
        return null;
      });
    }

    let canonical;
    let parserUsed: string;
    if (parserMode === "on" && v2) {
      canonical = v2ToCanonical(v2);
      parserUsed = v2.meta.parser;
    } else {
      const legacy = await parseResumeWithGrok(extractedText, pageCount, embeddedLinks);
      canonical = legacy.canonical;
      parserUsed = legacy.parserUsed;
      if (parserMode === "shadow" && v2) {
        console.log(
          `[ResumeParserV2] shadow jobs=${v2.experience.length} projects=${v2.projects.length} bullets=${v2.experience.reduce((sum, job) => sum + job.bullets.length, 0)} legacyParser=${parserUsed}`
        );
      }
    }
    const resumeName = canonical.contact_information?.full_name?.value
      ? `${canonical.contact_information.full_name.value} - Resume`
      : file.originalname.replace(/\.(pdf|docx)$/i, "").slice(0, 100) || "Uploaded Resume";
    const targetRole = selectResumeTargetRole(canonical);

    const pending = awaitingConfirmation(canonical);
    const { resume, analysis } = await persistParsedResumeUpload({
      userId: res.locals.user.id,
      buffer,
      originalName: file.originalname,
      mimeType,
      resumeName,
      targetRole,
      canonical,
      extractedText,
      v2: v2 ? { result: v2, issues: v2.issues } : null,
    });
    const resumeId = resume.id;

    const extractionWarnings = [
      ...extraction.warnings,
      ...(Array.isArray(canonical.parser_metadata?.warnings) ? canonical.parser_metadata.warnings : []),
    ];

    console.log(`[ResumeParser] resumeId=${resumeId} sourceTextLength=${extractedText.length} status=${canonical.parser_metadata.extraction_status}`);
    console.log(`[GrokParser] status=${parserUsed} outputLength=${JSON.stringify(canonical).length} projects=${canonical.projects.length} education=${canonical.education.length} skills=${canonical.skills.normalized.length}`);
    console.log(`[ATS] recommendation=${pending.recommendedExperienceLevel} years=${pending.recommendedExperienceYears} scoreStatus=awaiting_confirmation`);

    res.status(201).json({
      message: "Resume uploaded and parsed. Confirm the experience level before scoring.",
      resume: { ...resume, canonicalResume: canonical },
      analysis,
      score: null,
      scoreStatus: pending.scoreStatus,
      recommendedExperienceLevel: pending.recommendedExperienceLevel,
      recommendedExperienceYears: pending.recommendedExperienceYears,
      datesMissing: pending.recommendation.missingDates,
      extractedCharacterCount: extractedText.length,
      extractionWarnings,
      fileType: extraction.fileType,
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "STORAGE_NOT_CONFIGURED") {
      res.status(503).json({ error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." });
      return;
    }
    const failure = error as { code?: string; message?: string; cause?: { code?: string; message?: string; detail?: string } };
    console.error("[ResumeUploadError]", failure.code || "", failure.cause?.code || "", failure.cause?.detail || failure.cause?.message || failure.message);
    res.status(500).json({
      error: "UPLOAD_PROCESSING_ERROR",
      message: "Failed to process and parse resume. Please try again.",
    });
  }
});

router.post("/:id/upload", resumeUpload.single("file"), async (req, res, next) => {
  const file = req.file;
  const resumeId = String(req.params.id);
  try {
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    if (!file) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "A PDF or DOCX file is required." });
      return;
    }
    const validation = validateResumeUpload(file);
    if (!validation.valid) {
      res.status(validation.status).json({ error: validation.error, message: validation.message });
      return;
    }

    let extraction;
    try {
      extraction = await extractResumeFromBuffer(file.buffer, file.originalname);
    } catch {
      res.status(422).json({ error: "PARSE_FAILED", message: "The file could not be parsed." });
      return;
    }

    const extractedText = extraction.text;
    if (isSelectableTextAbsent(extractedText)) {
      res.status(422).json({ error: "SCANNED_PDF", message: SCANNED_PDF_MESSAGE });
      return;
    }

    const mimeType =
      validation.kind === "docx"
        ? file.mimetype || "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : file.mimetype || "application/pdf";

    const uploadId = randomUUID();
    const updatedUpload = await commitAfterObjectUpload({
      userId: res.locals.user.id,
      resumeId,
      uploadId,
      body: file.buffer,
      commit: ({ bucket, key }) =>
        db.transaction(async (tx) => {
          const [row] = await tx
            .insert(resumeUploads)
            .values({
              id: uploadId,
              resumeId,
              originalName: file.originalname.slice(0, 255),
              storedPath: key,
              mimeType,
              fileSize: file.buffer.length,
              status: "complete",
              extractedText,
              fileData: null,
              storageProvider: "s3",
              s3Bucket: bucket,
              s3Key: key,
            })
            .returning({ id: resumeUploads.id, status: resumeUploads.status, fileSize: resumeUploads.fileSize });
          return row;
        }),
    });

    res.status(201).json({
      message: "File uploaded and text extracted.",
      upload: updatedUpload,
      extractedCharacterCount: extractedText.length,
      extractionWarnings: extraction.warnings,
      fileType: extraction.fileType,
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "STORAGE_NOT_CONFIGURED") {
      res.status(503).json({ error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." });
      return;
    }
    next(error);
  }
});

router.post("/:id/uploads/:uploadId/parse", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    const uploadId = String(req.params.uploadId);
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }

    const [upload] = await db.select({ id: resumeUploads.id, extractedText: resumeUploads.extractedText }).from(resumeUploads).where(and(eq(resumeUploads.id, uploadId), eq(resumeUploads.resumeId, resumeId))).limit(1);
    if (!upload || !upload.extractedText) {
      res.status(404).json({ error: "NOT_FOUND", message: "Extracted resume text not found." });
      return;
    }

    // Document Guardrail: verify that the extracted document is genuinely a resume
    const parseDocValidation = validateResumeDocument(upload.extractedText);
    if (!parseDocValidation.isResume) {
      res.status(422).json({
        error: "NOT_A_RESUME",
        message: parseDocValidation.reason,
        detectedType: parseDocValidation.detectedDocType,
      });
      return;
    }

    const { canonical, parserUsed } = await parseResumeWithGrok(upload.extractedText);
    const pending = awaitingConfirmation(canonical);
    const snapshot = await getResumeSnapshot(resumeId);
    const archive = shouldArchiveBeforeReparse(snapshot);
    const transition = reparseScoreTransition({
      atsScore: snapshot.resume?.atsScore ?? null,
      experienceLevel: snapshot.resume?.experienceLevel ?? null,
      experienceLevelConfirmedAt: snapshot.resume?.experienceLevelConfirmedAt ?? null,
    });
    const mapped = mapCanonicalResumeToDatabaseRows(canonical, resumeId);
    let previousVersionId: string | null = null;

    await db.transaction(async (tx) => {
      if (archive) {
        const [version] = await tx.insert(resumeVersions).values({
          resumeId,
          label: "Before re-parse",
          snapshot: JSON.stringify(snapshot),
        }).returning({ id: resumeVersions.id });
        previousVersionId = version?.id ?? null;
      }
      const pendingAnalysis = {
        ...pending,
        previousConfirmedScore: transition.previous.atsScore,
        previousExperienceLevel: transition.previous.experienceLevel,
        previousVersionId,
      };
      await tx.update(resumes).set({
        professionalSummary: mapped.resumeUpdate.professionalSummary,
        targetRole: mapped.resumeUpdate.targetRole,
        customSections: mapped.resumeUpdate.customSections,
        unmatchedText: mapped.resumeUpdate.unmatchedText,
        detectedOrder: mapped.resumeUpdate.detectedOrder,
        atsScore: transition.live.atsScore,
        experienceLevel: transition.live.experienceLevel,
        experienceLevelConfirmedAt: transition.live.experienceLevelConfirmedAt,
        recommendedExperienceLevel: pending.recommendedExperienceLevel,
        recommendedExperienceYears: pending.recommendedExperienceYears,
        atsAnalysis: pendingAnalysis,
        canonicalResume: canonical,
        updatedAt: new Date(),
      }).where(eq(resumes.id, resumeId));

      if (Object.values(mapped.personal).some((value) => value !== null && value !== resumeId)) {
        await tx.insert(personalInformation).values({ ...mapped.personal, updatedAt: new Date() }).onConflictDoUpdate({
          target: personalInformation.resumeId,
          set: { ...mapped.personal, updatedAt: new Date() },
        });
      }

      await tx.delete(experiences).where(eq(experiences.resumeId, resumeId));
      await tx.delete(education).where(eq(education.resumeId, resumeId));
      await tx.delete(projects).where(eq(projects.resumeId, resumeId));
      await tx.delete(certifications).where(eq(certifications.resumeId, resumeId));
      await tx.delete(achievements).where(eq(achievements.resumeId, resumeId));
      await tx.delete(skills).where(eq(skills.resumeId, resumeId));

      if (mapped.skills.length > 0) await tx.insert(skills).values(mapped.skills);
      if (mapped.experiences.length > 0) await tx.insert(experiences).values(mapped.experiences);
      if (mapped.education.length > 0) await tx.insert(education).values(mapped.education);
      if (mapped.projects.length > 0) await tx.insert(projects).values(mapped.projects);
      if (mapped.certifications.length > 0) await tx.insert(certifications).values(mapped.certifications);
      if (mapped.achievements.length > 0) await tx.insert(achievements).values(mapped.achievements);
    });

    res.json({
      message: "Resume text parsed. Please review the imported fields.",
      canonical,
      parserUsed,
      score: null,
      scoreStatus: pending.scoreStatus,
      recommendedExperienceLevel: pending.recommendedExperienceLevel,
      recommendedExperienceYears: pending.recommendedExperienceYears,
      datesMissing: pending.recommendation.missingDates,
      previousConfirmedScore: transition.previous.atsScore,
      previousExperienceLevel: transition.previous.experienceLevel,
      previousVersionId,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const userResumes = await db
      .select()
      .from(resumes)
      .where(and(eq(resumes.userId, res.locals.user.id), isNull(resumes.deletedAt)))
      .orderBy(desc(resumes.updatedAt));

    // Interactive (built from scratch) vs Parsed Upload — based on whether a PDF upload exists,
    // NOT on canonicalResume (blank drafts also get an empty canonical document).
    const resumeIds = userResumes.map((r) => r.id);
    const uploadedIds = new Set<string>();
    if (resumeIds.length > 0) {
      const uploadRows = await db
        .select({ resumeId: resumeUploads.resumeId })
        .from(resumeUploads)
        .where(inArray(resumeUploads.resumeId, resumeIds));
      for (const row of uploadRows) uploadedIds.add(row.resumeId);
    }

    res.json({
      resumes: userResumes.map((r) => ({
        ...r,
        sourceType: uploadedIds.has(r.id) ? "uploaded" : "built",
        hasUpload: uploadedIds.has(r.id),
      })),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/trash", async (req, res, next) => {
  try {
    const trashedResumes = await db
      .select()
      .from(resumes)
      .where(and(eq(resumes.userId, res.locals.user.id), isNotNull(resumes.deletedAt)))
      .orderBy(desc(resumes.deletedAt));
    res.json({ resumes: trashedResumes });
  } catch (error) {
    next(error);
  }
});

router.delete("/trash/empty", async (req, res, next) => {
  try {
    await db
      .delete(resumes)
      .where(and(eq(resumes.userId, res.locals.user.id), isNotNull(resumes.deletedAt)));
    res.json({ message: "Trash emptied successfully." });
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const result = createResumeSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Please check your resume details.", issues: result.error.issues });
      return;
    }
    const canonical = CanonicalResumeSchema.parse({});
    // Empty draft — skip AI qualitative (would add 20s+ for no content).
    const scored = scoreConfirmedResume(canonical, result.data.experienceLevel, UNAVAILABLE_QUALITATIVE);
    const [resume] = await db.insert(resumes).values({
      userId: res.locals.user.id,
      name: result.data.name.trim(),
      targetRole: result.data.targetRole?.trim() || null,
      template: result.data.template || "classic",
      experienceLevel: result.data.experienceLevel,
      experienceLevelConfirmedAt: new Date(),
      atsScore: scored.overallScore,
      atsAnalysis: scored,
      canonicalResume: canonical,
    }).returning();
    void refreshResumeEmbedding(resume.id);
    res.status(201).json({ message: "Resume created successfully.", resume });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id/name", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const result = renameResumeSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const [resume] = await db.update(resumes).set({ name: result.data.name, updatedAt: new Date() }).where(eq(resumes.id, resumeId)).returning();
    res.json({ message: "Resume renamed successfully.", resume });
  } catch (error) { next(error); }
});

router.post("/:id/duplicate", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await getOwnedResumeId(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const snapshot = await getResumeSnapshot(resumeId);
    const [duplicate] = await db.insert(resumes).values({
      userId: res.locals.user.id,
      name: `${snapshot.resume.name} Copy`,
      targetRole: snapshot.resume.targetRole,
      template: snapshot.resume.template,
      accentColor: snapshot.resume.accentColor,
      headingFont: snapshot.resume.headingFont,
      bodyFont: snapshot.resume.bodyFont,
      photoUrl: snapshot.resume.photoUrl,
      atsScore: snapshot.resume.atsScore,
      atsAnalysis: snapshot.resume.atsAnalysis,
      canonicalResume: snapshot.resume.canonicalResume,
      professionalSummary: snapshot.resume.professionalSummary,
      experienceLevel: snapshot.resume.experienceLevel,
      experienceLevelConfirmedAt: snapshot.resume.experienceLevelConfirmedAt,
      recommendedExperienceLevel: snapshot.resume.recommendedExperienceLevel,
      recommendedExperienceYears: snapshot.resume.recommendedExperienceYears,
    }).returning();
    const fields = snapshotEntryFields;
    await db.transaction(async (transaction) => {
      if (snapshot.personal) await transaction.insert(personalInformation).values({ ...fields(snapshot.personal), resumeId: duplicate.id });
      if (snapshot.experiences.length) await transaction.insert(experiences).values(snapshot.experiences.map((entry) => ({ ...fields(entry), resumeId: duplicate.id })));
      if (snapshot.education.length) await transaction.insert(education).values(snapshot.education.map((entry) => ({ ...fields(entry), resumeId: duplicate.id })));
      if (snapshot.skills.length) await transaction.insert(skills).values(snapshot.skills.map((entry) => ({ ...fields(entry), resumeId: duplicate.id })));
      if (snapshot.projects.length) await transaction.insert(projects).values(snapshot.projects.map((entry) => ({ ...fields(entry), resumeId: duplicate.id })));
      if (snapshot.certifications.length) await transaction.insert(certifications).values(snapshot.certifications.map((entry) => ({ ...fields(entry), resumeId: duplicate.id })));
      if (snapshot.achievements.length) await transaction.insert(achievements).values(snapshot.achievements.map((entry) => ({ ...fields(entry), resumeId: duplicate.id })));
    });
    res.status(201).json({ message: "Resume duplicated successfully.", resume: duplicate });
  } catch (error) { next(error); }
});

router.post("/:id/restore", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    const [existing] = await db
      .select({ id: resumes.id })
      .from(resumes)
      .where(and(eq(resumes.id, resumeId), eq(resumes.userId, res.locals.user.id)))
      .limit(1);
    if (!existing) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const [restored] = await db
      .update(resumes)
      .set({ deletedAt: null, updatedAt: new Date() })
      .where(eq(resumes.id, resumeId))
      .returning();
    res.json({ message: "Resume restored successfully.", resume: restored });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id/permanent", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    const [existing] = await db
      .select({ id: resumes.id })
      .from(resumes)
      .where(and(eq(resumes.id, resumeId), eq(resumes.userId, res.locals.user.id)))
      .limit(1);
    if (!existing) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    await db.delete(resumes).where(eq(resumes.id, resumeId));
    res.json({ message: "Resume permanently deleted." });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/embeddings", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    const status = await refreshResumeEmbedding(resumeId);
    res.json({ status });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/similar", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    const matches = await findSimilarResumes(resumeId, res.locals.user.id);
    res.json({ matches });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    const [resume] = await db
      .select()
      .from(resumes)
      .where(and(eq(resumes.id, resumeId), eq(resumes.userId, res.locals.user.id), isNull(resumes.deletedAt)))
      .limit(1);
    if (!resume) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }

    const snapshot = await getResumeSnapshot(resumeId);

    // Populate data with fallback to canonicalResume if section tables are empty
    let personal = snapshot.personal;
    let experiencesList = snapshot.experiences;
    let educationList = snapshot.education;
    let skillsList = snapshot.skills;
    let projectsList = snapshot.projects;
    let certificationsList = snapshot.certifications;
    let achievementsList = snapshot.achievements;

    if (resume.canonicalResume) {
      const canonical = resume.canonicalResume as any;
      const mapped = mapCanonicalResumeToDatabaseRows(canonical, resumeId);

      if (!personal || !personal.fullName) {
        personal = {
          id: personal?.id || `personal_${resumeId}`,
          resumeId,
          fullName: personal?.fullName || mapped.personal.fullName || resume.name,
          professionalTitle: personal?.professionalTitle || mapped.personal.professionalTitle || resume.targetRole,
          email: personal?.email || mapped.personal.email,
          phone: personal?.phone || mapped.personal.phone,
          location: personal?.location || mapped.personal.location,
          linkedin: personal?.linkedin || mapped.personal.linkedin,
          github: personal?.github || mapped.personal.github,
          portfolio: personal?.portfolio || mapped.personal.portfolio,
          createdAt: personal?.createdAt || new Date(),
          updatedAt: personal?.updatedAt || new Date(),
        };
      }

      if (experiencesList.length === 0 && mapped.experiences.length > 0) {
        experiencesList = mapped.experiences.map((exp, idx) => ({
          id: `exp_canonical_${idx}`,
          ...exp,
          createdAt: new Date(),
          updatedAt: new Date(),
        })) as any;
      }

      if (educationList.length === 0 && mapped.education.length > 0) {
        educationList = mapped.education.map((edu, idx) => ({
          id: `edu_canonical_${idx}`,
          ...edu,
          createdAt: new Date(),
          updatedAt: new Date(),
        })) as any;
      }

      if (skillsList.length === 0 && mapped.skills.length > 0) {
        skillsList = mapped.skills.map((sk, idx) => ({
          id: `sk_canonical_${idx}`,
          ...sk,
          createdAt: new Date(),
          updatedAt: new Date(),
        })) as any;
      }

      if (projectsList.length === 0 && mapped.projects.length > 0) {
        projectsList = mapped.projects.map((pr, idx) => ({
          id: `pr_canonical_${idx}`,
          ...pr,
          createdAt: new Date(),
          updatedAt: new Date(),
        })) as any;
      }

      if (certificationsList.length === 0 && mapped.certifications.length > 0) {
        certificationsList = mapped.certifications.map((c, idx) => ({
          id: `cert_canonical_${idx}`,
          ...c,
          issueDate: null,
          expirationDate: null,
          credentialId: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        })) as any;
      }

      if (achievementsList.length === 0 && mapped.achievements.length > 0) {
        achievementsList = mapped.achievements.map((ach, idx) => ({
          id: `ach_canonical_${idx}`,
          ...ach,
          achievementDate: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        })) as any;
      }
    }

    const mergedResume = {
      ...resume,
      fullName: personal?.fullName || resume.name,
      professionalTitle: personal?.professionalTitle || resume.targetRole,
      email: personal?.email,
      phone: personal?.phone,
      location: personal?.location,
      linkedin: personal?.linkedin,
      github: personal?.github,
      portfolio: personal?.portfolio,
      summary: resume.professionalSummary || (resume.canonicalResume as any)?.professional_summary?.raw_text || "",
    };

    const structured = extractStructuredResumeData(snapshot);

    const linesFromDescription = (value: unknown) =>
      typeof value === "string" && value.trim()
        ? value.split("\n").map((line) => line.replace(/^[•\-\*▪●]\s*/, "").trim()).filter(Boolean)
        : [];
    const savedBulletList = (entry: { bulletPoints?: unknown; bullets?: unknown; description?: unknown }) => {
      if (Array.isArray(entry.bulletPoints) && entry.bulletPoints.length > 0) return entry.bulletPoints;
      if (Array.isArray(entry.bullets) && entry.bullets.length > 0) return entry.bullets;
      return linesFromDescription(entry.description);
    };

    const enhancedExperiences = experiencesList.map((e: any) => {
      const bullets = savedBulletList(e);
      return {
        ...e,
        bulletPoints: bullets,
        bullets,
      };
    });

    const enhancedProjects = projectsList.map((p: any) => {
      const bullets = savedBulletList(p);
      const technologies = Array.isArray(p.technologies)
        ? p.technologies
        : (typeof p.technologies === "string" && p.technologies.trim().length > 0
          ? p.technologies.split(",").map((t: string) => t.trim()).filter(Boolean)
          : []);
      const separated = separateProjectTechAndClient({
        bullets,
        technologies,
        organization: typeof p.organization === "string" ? p.organization : null,
      });
      return {
        ...p,
        title: p.title || p.name,
        organization: separated.organization,
        technologies: separated.technologies,
        bulletPoints: separated.bullets,
        bullets: separated.bullets,
      };
    });

    const enhancedEducation = educationList.map((ed: any) => ({
      ...ed,
      grade: ed.grade || ed.gpa || null,
    }));

    res.json({
      resume: mergedResume,
      personal,
      experiences: enhancedExperiences,
      education: enhancedEducation,
      educations: enhancedEducation,
      skills: skillsList,
      projects: enhancedProjects,
      certifications: certificationsList,
      achievements: achievementsList,
      // Enhanced structured sections matching the exact candidate layout
      structured,
      workExperiences: structured.workExperiences,
      internships: structured.internships,
      courses: structured.courses,
      nonTechnicalSkills: structured.nonTechnicalSkills,
      groupedSkills: structured.groupedSkills,
      customSections: resume.customSections || (resume.canonicalResume as any)?.custom_sections || structured.customSections || [],
      unmatchedText: resume.unmatchedText || (resume.canonicalResume as any)?.unmatched_text || [],
      detectedOrder: resume.detectedOrder || (resume.canonicalResume as any)?.detected_order || [],
    });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await getOwnedResumeId(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    await db.update(resumes).set({ deletedAt: new Date() }).where(eq(resumes.id, resumeId));
    res.json({ message: "Resume moved to trash.", resumeId });
  } catch (error) { next(error); }
});

router.put("/:id/reviewed-canonical", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const parsed = reviewedResumeSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: parsed.error.issues });
    const saved = await persistReviewedCanonical(resumeId, parsed.data);
    if (!saved.ok) return res.status(saved.status).json({ error: saved.error, score: null, scoreStatus: "awaiting_confirmation" });
    res.json({
      canonicalResume: saved.canonical,
      scoreStatus: saved.scoreStatus,
      score: saved.score,
      previousConfirmedScore: saved.previousConfirmedScore,
    });
  } catch (error) { next(error); }
});

router.post("/:id/experience-level", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const parsed = z.object({
      experienceLevel: z.enum(EXPERIENCE_LEVELS),
      review: reviewedResumeSchema,
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR", message: "Choose Fresher, Entry, Experienced, or Senior and include the reviewed resume.", score: null });
    const confirmed = await confirmReviewedExperienceLevel(
      db,
      resumeId,
      parsed.data.experienceLevel,
      parsed.data.review,
      async (snapshot) => {
        const canonical = canonicalForScoring(snapshot.resume.canonicalResume, scoringSnapshotFromDb(snapshot as any));
        // Fast path: deterministic score immediately so the builder can open.
        // Qualitative Gemini/Groq runs in the background and refreshes the stored score.
        return scoreConfirmedResume(canonical, parsed.data.experienceLevel, UNAVAILABLE_QUALITATIVE);
      },
    );
    if (!confirmed.ok) {
      return res.status(confirmed.status).json({ error: confirmed.error, score: null, scoreStatus: "awaiting_confirmation" });
    }
    const rescored = await rescoreConfirmedResume(resumeId);
    const finalScore = typeof rescored.score === "number" ? rescored.score : confirmed.score;
  const finalAnalysis = rescored.analysis ?? confirmed.analysis;
    res.json({
      scoreStatus: "confirmed",
      experienceLevel: confirmed.experienceLevel,
      score: finalScore,
      aiEvaluation: finalAnalysis?.aiEvaluation ?? "unavailable",
      analysis: finalAnalysis,
      qualitativePending: false,
    });
  } catch (error) { next(error); }
});

router.post("/:id/ats-qualitative-retry", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const [before] = await db.select({
      experienceLevel: resumes.experienceLevel,
      canonicalResume: resumes.canonicalResume,
    }).from(resumes).where(eq(resumes.id, resumeId)).limit(1);
    if (!before?.experienceLevel) return res.status(409).json({ error: "EXPERIENCE_LEVEL_REQUIRED", scoreStatus: "awaiting_confirmation", score: null });
    const canonicalBefore = JSON.stringify(before.canonicalResume ?? null);
    const rescored = await rescoreConfirmedResume(resumeId);
    const [after] = await db.select({ canonicalResume: resumes.canonicalResume }).from(resumes).where(eq(resumes.id, resumeId)).limit(1);
    if (JSON.stringify(after?.canonicalResume ?? null) !== canonicalBefore) {
      await db.update(resumes).set({ canonicalResume: before.canonicalResume }).where(eq(resumes.id, resumeId));
    }
    res.json({
      scoreStatus: "confirmed",
      score: rescored.score,
      aiEvaluation: rescored.analysis?.aiEvaluation ?? "unavailable",
      analysis: rescored.analysis,
    });
  } catch (error) { next(error); }
});

router.get("/:id/analysis", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });

    const [resumeRow] = await db
      .select({
        id: resumes.id,
        name: resumes.name,
        atsScore: resumes.atsScore,
        atsAnalysis: resumes.atsAnalysis,
      })
      .from(resumes)
      .where(eq(resumes.id, resumeId))
      .limit(1);

    const [personal] = await db.select().from(personalInformation).where(eq(personalInformation.resumeId, resumeId)).limit(1);

    const forceRecalculate = req.query.recalculate === "true";
    if (forceRecalculate) {
      const rescored = await rescoreConfirmedResume(resumeId);
      if (!rescored.updated || !rescored.analysis) {
        return res.json({
          scoreStatus: "awaiting_confirmation",
          score: null,
          analysis: { overallScore: null, resumeId },
          issues: [],
          personal: personal || null,
        });
      }
      return res.json({
        scoreStatus: "confirmed",
        score: rescored.score,
        aiEvaluation: rescored.analysis.aiEvaluation,
        analysis: { overallScore: rescored.analysis.overallScore, resumeId },
        issues: rescored.analysis.issues,
        sectionScores: rescored.analysis.sectionScores,
        personal: personal || null,
      });
    }

    // Stored scores stay as they are until the owner confirms a level or asks to recalculate.
    if (resumeRow?.atsAnalysis) {
      const stored = resumeRow.atsAnalysis as any;
      const legacyAnalysis = {
        id: resumeId,
        resumeId,
        overallScore: stored.overallScore,
        contactScore: stored.sectionScores?.contact?.score || 0,
        sectionCompletenessScore: stored.overallScore,
        experienceQualityScore: stored.sectionScores?.experience?.score || 0,
        skillsScore: stored.sectionScores?.skills?.score || 0,
        keywordScore: stored.overallScore,
        formattingScore: 100,
        readabilityScore: 100,
        createdAt: new Date().toISOString(),
      };

      const readability = buildAtsReadabilityReport(
        (resumeRow.canonicalResume || {}) as import("@/services/resume/canonical-resume").CanonicalResume,
      );
      return res.json({
        score: typeof resumeRow.atsScore === "number" ? resumeRow.atsScore : null,
        scoreStatus: typeof resumeRow.atsScore === "number" ? "confirmed" : "awaiting_confirmation",
        analysis: legacyAnalysis,
        issues: stored.issues || [],
        skillProfile: null,
        isHighestScore: stored.isHighestScore,
        whatToAdd: stored.whatToAdd,
        candidateClassification: stored.candidateClassification,
        dynamicWeights: stored.dynamicWeights,
        sectionScores: sanitizeSectionScores(stored.sectionScores),
        projectScores: stored.projectScores,
        checklist: stored.checklist,
        personal: personal || null,
        coachingScore: stored.coachingScore || stored.perfectScore || null,
        qualitativePending: stored.aiEvaluation === "unavailable",
        scoringVersion: stored.scoringVersion ?? 1,
        readability,
      });
    }

    res.json({
      scoreStatus: "awaiting_confirmation",
      score: null,
      analysis: { overallScore: null, resumeId },
      issues: [],
      personal: personal || null,
    });
  } catch (error) { next(error); }
});

router.post("/:id/analysis", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });

    const rescored = await rescoreConfirmedResume(resumeId);
    if (!rescored.updated || !rescored.analysis) {
      return res.status(409).json({ error: "EXPERIENCE_LEVEL_REQUIRED", scoreStatus: "awaiting_confirmation", score: null });
    }
    res.status(201).json({
      scoreStatus: "confirmed",
      score: rescored.score,
      aiEvaluation: rescored.analysis.aiEvaluation,
      analysis: { overallScore: rescored.analysis.overallScore, resumeId },
      issues: rescored.analysis.issues,
      sectionScores: rescored.analysis.sectionScores,
    });
  } catch (error) { next(error); }
});

router.post("/:id/ai-perfect-score", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    }

    const [resumeRow] = await db.select({
      canonicalResume: resumes.canonicalResume,
      atsScore: resumes.atsScore,
    }).from(resumes).where(eq(resumes.id, resumeId)).limit(1);
    if (!resumeRow?.canonicalResume) {
      return res.status(409).json({ error: "CANONICAL_REQUIRED", atsScore: resumeRow?.atsScore ?? null, coachingScore: null });
    }
    const coachingScore = await analyzeResumeForPerfectScore(resumeRow.canonicalResume as any);
    res.json({ coachingScore, atsScore: resumeRow.atsScore ?? null });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/assistant/propose", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    }
    const result = chatRequestSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    }

    const promptText = (result.data.prompt || result.data.question)!.trim();

    let conversationId = result.data.conversationId;
    if (conversationId) {
      const [conversation] = await db
        .select({ id: chatConversations.id })
        .from(chatConversations)
        .where(and(eq(chatConversations.id, conversationId), eq(chatConversations.resumeId, resumeId)))
        .limit(1);
      if (!conversation) return res.status(404).json({ error: "NOT_FOUND", message: "Conversation not found." });
    } else {
      const [conversation] = await db.insert(chatConversations).values({ resumeId }).returning({ id: chatConversations.id });
      conversationId = conversation.id;
    }

    await db.insert(chatMessages).values({ conversationId, role: "user", content: promptText });

    const assistantResult = await runResumeAssistant(resumeId, promptText);

    let assistantMsg = "";
    if (assistantResult.type === "proposal") {
      assistantMsg = assistantResult.proposal.explanation;
    } else if (assistantResult.type === "clarify") {
      assistantMsg = assistantResult.question;
    } else if (assistantResult.type === "chat") {
      assistantMsg = assistantResult.answer;
    } else {
      assistantMsg = assistantResult.message;
    }

    await db.insert(chatMessages).values({ conversationId, role: "assistant", content: assistantMsg });

    res.json({
      conversationId,
      ...assistantResult,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/assistant/accept", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    }
    const result = acceptProposalSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    }

    const { proposal, force } = result.data;
    if (proposal.resumeId !== resumeId) {
      return res.status(400).json({ error: "INVALID_PROPOSAL", message: "Proposal resume ID does not match route." });
    }

    try {
      const commitRes = await commitResumeProposal(resumeId, proposal, res.locals.user.id, { force });
      res.json(commitRes);
    } catch (err: any) {
      if (err?.message === "VERSION_CONFLICT") {
        return res.status(409).json({
          error: "VERSION_CONFLICT",
          message: "This resume was modified in another session. Please reload to review the latest changes and try again.",
        });
      }
      throw err;
    }
  } catch (error) {
    next(error);
  }
});

router.post("/:id/assistant", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const result = chatRequestSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });

    const promptText = (result.data.prompt || result.data.question)!.trim();

    let conversationId = result.data.conversationId;
    if (conversationId) {
      const [conversation] = await db.select({ id: chatConversations.id }).from(chatConversations).where(and(eq(chatConversations.id, conversationId), eq(chatConversations.resumeId, resumeId))).limit(1);
      if (!conversation) return res.status(404).json({ error: "NOT_FOUND", message: "Conversation not found." });
    } else {
      const [conversation] = await db.insert(chatConversations).values({ resumeId }).returning({ id: chatConversations.id });
      conversationId = conversation.id;
    }

    await db.insert(chatMessages).values({ conversationId, role: "user", content: promptText });

    const assistantResult = await runResumeAssistant(resumeId, promptText);
    let assistantMsg = "";
    if (assistantResult.type === "proposal") {
      assistantMsg = assistantResult.proposal.explanation;
    } else if (assistantResult.type === "clarify") {
      assistantMsg = assistantResult.question;
    } else if (assistantResult.type === "chat") {
      assistantMsg = assistantResult.answer;
    } else {
      assistantMsg = assistantResult.message;
    }

    await db.insert(chatMessages).values({ conversationId, role: "assistant", content: assistantMsg });

    res.json({
      conversationId,
      answer: { answer: assistantMsg },
      ...assistantResult,
    });
  } catch (error) { next(error); }
});

router.post("/:id/ai/suggestion", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const result = aiSuggestionRequestSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    try {
      const suggestion = await generateSuggestion(result.data);
      res.json({ suggestion });
    } catch (error) {
      if (error instanceof Error && error.message === "AI_PROVIDER_NOT_CONFIGURED") {
        res.status(503).json({ error: "AI_UNAVAILABLE", message: "AI suggestions are not configured yet. Your resume data is safe and the deterministic tools remain available." });
        return;
      }
      throw error;
    }
  } catch (error) { next(error); }
});

router.post("/:id/builder/sync", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const [row] = await db.select({ experienceLevel: resumes.experienceLevel, atsScore: resumes.atsScore }).from(resumes).where(eq(resumes.id, resumeId)).limit(1);
    if (row?.experienceLevel) {
      const rescored = await flushCanonicalAndRescore(resumeId);
      return res.json({ ok: true, score: rescored.score, scoreStatus: "confirmed" });
    }
    await syncCanonicalFromDatabase(resumeId);
    res.json({ ok: true, score: row?.atsScore ?? null, scoreStatus: "awaiting_confirmation" });
  } catch (error) { next(error); }
});

router.post("/:id/ats-rewrites", aiRateLimit, async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const parsed = atsRewriteRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: parsed.error.issues });
    if (!isRewriteAiConfigured()) {
      return res.status(503).json({ error: "AI_UNAVAILABLE", message: "AI rewrites are not configured yet. Your resume data is safe." });
    }
    try {
      res.json(await suggestAtsRewrites(parsed.data));
    } catch (error) {
      console.warn("[AtsRewrites] AI call failed:", (error as Error)?.message);
      res.status(502).json({ error: "AI_REWRITE_FAILED", message: "The AI could not produce rewrites right now. Please try again." });
    }
  } catch (error) { next(error); }
});

async function requireConfirmedAtsScore(resumeId: string): Promise<{ experienceLevel: string; atsScore: number } | null> {
  const [row] = await db.select({
    experienceLevel: resumes.experienceLevel,
    atsScore: resumes.atsScore,
  }).from(resumes).where(eq(resumes.id, resumeId)).limit(1);
  if (!row?.experienceLevel || typeof row.atsScore !== "number") return null;
  return { experienceLevel: row.experienceLevel, atsScore: row.atsScore };
}

router.get("/:id/job-matches", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    if (!(await requireConfirmedAtsScore(resumeId))) {
      return res.status(409).json({ error: "EXPERIENCE_LEVEL_REQUIRED", scoreStatus: "awaiting_confirmation", score: null });
    }

    const matchesData = await db
      .select({ match: jobMatches, jobDescription: jobDescriptions })
      .from(jobMatches)
      .innerJoin(jobDescriptions, eq(jobMatches.jobDescriptionId, jobDescriptions.id))
      .where(eq(jobMatches.resumeId, resumeId))
      .orderBy(desc(jobMatches.createdAt));

    const matches = matchesData.map(({ match, jobDescription }) => {
      const isHighestScore = match.overallMatchScore >= 95;
      const scoreGap = Math.max(0, 100 - match.overallMatchScore);
      const verdict = isHighestScore
        ? `Highest Match! Your resume hits the top JD match tier (${match.overallMatchScore}%).`
        : `Your resume matches ${match.overallMatchScore}% of the job description. Follow the suggestions below on what to add to reach 100%.`;

      const missingTech = JSON.parse(match.missingTechnicalSkills || "[]");
      const missingTools = JSON.parse(match.missingTools || "[]");
      const missingSoft = JSON.parse(match.missingSoftSkills || "[]");
      const missingCerts = JSON.parse(match.missingCertifications || "[]");

      const itemsToAdd: any[] = [];
      if (missingTech.length > 0) {
        itemsToAdd.push({
          category: "Technical Skills",
          priority: missingTech.length > 3 ? "critical" : "high",
          title: "Add Missing Technical Skills From Job Post",
          description: `The job description requires ${missingTech.length} technical skills missing from your resume.`,
          items: missingTech,
          actionInstruction: "Add these skills to your Skills section and mention them in relevant experience bullet points.",
          examplePlacement: `Demonstrated expertise in ${missingTech.slice(0, 3).join(", ")} by...`,
        });
      }
      if (missingTools.length > 0) {
        itemsToAdd.push({
          category: "Tools & Technologies",
          priority: "high",
          title: "Add Missing Tools & Software",
          description: `The job description lists ${missingTools.length} tools or technologies not found on your resume.`,
          items: missingTools,
          actionInstruction: "List these tools in your technical environment or project toolstacks.",
          examplePlacement: `Environment / Tools: ${missingTools.join(", ")}`,
        });
      }
      if (missingSoft.length > 0) {
        itemsToAdd.push({
          category: "Soft Skills",
          priority: "medium",
          title: "Incorporate Role-Specific Soft Skills",
          description: `Missing competencies: ${missingSoft.slice(0, 5).join(", ")}.`,
          items: missingSoft,
          actionInstruction: "Highlight these interpersonal and operational competencies within your work achievements.",
        });
      }
      if (match.experienceGap) {
        itemsToAdd.push({
          category: "Experience",
          priority: "critical",
          title: "Address Required Experience Level",
          description: match.experienceGap,
          items: [match.experienceGap],
          actionInstruction: "Explicitly detail your cumulative tenure, leadership milestones, and relevant projects.",
        });
      }

      const whatToAdd = {
        isHighestScore,
        currentScore: match.overallMatchScore,
        highestPossibleScore: 100,
        scoreGap,
        verdict,
        itemsToAdd,
      };

      return {
        match: {
          ...match,
          matchingTechnicalSkills: JSON.parse(match.matchingTechnicalSkills || "[]"),
          missingTechnicalSkills: missingTech,
          matchingSoftSkills: JSON.parse(match.matchingSoftSkills || "[]"),
          missingSoftSkills: missingSoft,
          matchingTools: JSON.parse(match.matchingTools || "[]"),
          missingTools: missingTools,
          matchingCertifications: JSON.parse(match.matchingCertifications || "[]"),
          missingCertifications: missingCerts,
          suggestions: JSON.parse(match.suggestions || "[]"),
          isHighestScore,
          scoreGap,
          verdict,
          whatToAdd,
        },
        jobDescription,
      };
    });

    res.json({ matches });
  } catch (error) { next(error); }
});

router.post("/:id/job-matches", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const confirmedScore = await requireConfirmedAtsScore(resumeId);
    if (!confirmedScore) {
      return res.status(409).json({ error: "EXPERIENCE_LEVEL_REQUIRED", scoreStatus: "awaiting_confirmation", score: null });
    }
    const result = jobDescriptionSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", message: result.error.issues[0]?.message || "Job description must be at least 50 characters.", issues: result.error.issues });

    const canonical = await getOrCreateCanonicalResume(resumeId);
    const [resume] = await db.select({ atsScore: resumes.atsScore, targetRole: resumes.targetRole }).from(resumes).where(eq(resumes.id, resumeId)).limit(1);

    const { parsedJd } = await parseJdWithGrok(result.data.content);
    const basicAtsScore = confirmedScore.atsScore;
    const matchResult = matchResumeWithJd(canonical, parsedJd, basicAtsScore);

    const [jobDescription] = await db.insert(jobDescriptions).values({
      resumeId,
      title: result.data.title?.trim() || parsedJd.job_title || null,
      content: result.data.content.trim(),
    }).returning();

    const [match] = await db.insert(jobMatches).values({
      resumeId,
      jobDescriptionId: jobDescription.id,
      overallMatchScore: matchResult.overallMatchScore,
      basicAtsScore: matchResult.basicAtsScore,
      technicalSkillsScore: matchResult.technicalSkillsScore,
      softSkillsScore: matchResult.softSkillsScore,
      toolsScore: matchResult.toolsScore,
      certificationsScore: matchResult.certificationsScore,
      experienceScore: matchResult.experienceScore,
      titleMatchScore: matchResult.titleMatchScore,
      matchingTechnicalSkills: JSON.stringify(matchResult.matchingTechnicalSkills),
      missingTechnicalSkills: JSON.stringify(matchResult.missingTechnicalSkills),
      matchingSoftSkills: JSON.stringify(matchResult.matchingSoftSkills),
      missingSoftSkills: JSON.stringify(matchResult.missingSoftSkills),
      matchingTools: JSON.stringify(matchResult.matchingTools),
      missingTools: JSON.stringify(matchResult.missingTools),
      matchingCertifications: JSON.stringify([]),
      missingCertifications: JSON.stringify([]),
      requiredExperience: matchResult.requiredExperience,
      actualExperience: matchResult.actualExperience,
      experienceGap: matchResult.experienceGap,
      suggestions: JSON.stringify(matchResult.suggestions),
    }).returning();

    const isHighestScore = matchResult.overallMatchScore >= 95;
    const scoreGap = Math.max(0, 100 - matchResult.overallMatchScore);
    const verdict = isHighestScore
      ? `Highest Match! Your resume hits the top JD match tier (${matchResult.overallMatchScore}%).`
      : `Your resume matches ${matchResult.overallMatchScore}% of the job description.`;

    const whatToAdd = {
      isHighestScore,
      currentScore: matchResult.overallMatchScore,
      highestPossibleScore: 100,
      scoreGap,
      verdict,
      itemsToAdd: matchResult.missingRequirements.map((mr) => ({
        category: mr.category,
        priority: mr.priority,
        title: `Add ${mr.requirement}`,
        description: mr.recommendation,
        items: [mr.requirement],
        actionInstruction: `Add ${mr.requirement} to your Skills section or experience bullet points.`,
        examplePlacement: `Demonstrated expertise in ${mr.requirement}`,
      })),
    };

    res.status(201).json({
      match,
      jobDescription,
      analysis: matchResult,
      isHighestScore,
      whatToAdd,
      candidateClassification: canonical.candidate?.candidate_type || "fresher",
      factorScores: matchResult.factorScores,
      matchedRequirements: matchResult.matchedRequirements,
      weakRequirements: matchResult.weakRequirements,
      missingRequirements: matchResult.missingRequirements,
    });
  } catch (error) {
    console.error("Error in POST /:id/job-matches:", error);
    res.status(500).json({
      error: "JOB_MATCH_ERROR",
      message: error instanceof Error ? error.message : "Failed to analyze job description match.",
    });
  }
});

router.delete("/:id/job-matches", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    }

    await db.delete(jobMatches).where(eq(jobMatches.resumeId, resumeId));
    await db.delete(jobDescriptions).where(eq(jobDescriptions.resumeId, resumeId));

    res.json({ success: true, message: "Job matches and job descriptions removed." });
  } catch (error) { next(error); }
});

router.post("/:id/apply-action", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    }
    const result = applyActionSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    }

    const { actionType, payload, jdId } = result.data;

    // Get current resume snapshot to record "before" state
    const beforeSnapshot = await getResumeSnapshot(resumeId);
    const beforeAtsScore = beforeSnapshot.resume.atsScore || 50;

    // Fetch latest JD Match for "before" JD score
    const [latestJdMatch] = await db
      .select()
      .from(jobMatches)
      .where(eq(jobMatches.resumeId, resumeId))
      .orderBy(desc(jobMatches.createdAt))
      .limit(1);
    const beforeJdMatchScore = latestJdMatch ? latestJdMatch.overallMatchScore : null;

    let appliedDescription = "";

    // Apply the action according to actionType
    if (actionType === "add_to_skills") {
      const skillName = String(payload.skill || payload.name || "").trim();
      let category = String(payload.category || "").trim();

      const PROGRAMMING_LANGS = [
        "python", "python3", "javascript", "typescript", "java", "c", "c++", "cpp", "c#", "csharp",
        "go", "golang", "rust", "ruby", "php", "swift", "kotlin", "scala", "r",
        "dart", "perl", "haskell", "lua", "sql", "plsql", "pl/sql", "html", "css", "html5", "css3",
        "sass", "scss", "bash", "shell", "powershell", "zsh", "matlab", "vba", "assembly",
        "groovy", "elixir", "clojure", "erlang", "julia", "solidity"
      ];
      const FRAMEWORKS = [
        "react", "react.js", "reactjs", "next.js", "nextjs", "vue", "vue.js", "vuejs",
        "nuxt", "nuxtjs", "angular", "angularjs", "svelte", "sveltekit", "django", "flask",
        "fastapi", "spring", "spring boot", "express", "express.js", "expressjs", "nest.js",
        "nestjs", "node.js", "nodejs", "node", "asp.net", ".net", ".net core", "rails",
        "ruby on rails", "laravel", "symfony", "pytorch", "tensorflow", "keras",
        "scikit-learn", "pandas", "numpy", "tailwind", "tailwindcss", "bootstrap",
        "material-ui", "mui", "redux", "redux toolkit", "graphql", "apollo", "prisma",
        "hibernate", "jest", "mocha", "cypress", "playwright"
      ];
      const DATABASES = [
        "postgresql", "postgres", "mysql", "mongodb", "redis", "sqlite", "oracle",
        "mssql", "sql server", "mariadb", "cassandra", "dynamodb", "couchdb",
        "neo4j", "elasticsearch", "opensearch", "snowflake", "bigquery", "firebase",
        "supabase", "cockroachdb"
      ];
      const TOOLS_PLATFORMS = [
        "docker", "kubernetes", "k8s", "aws", "amazon web services", "gcp",
        "google cloud", "azure", "git", "github", "gitlab", "bitbucket", "ci/cd",
        "jenkins", "circleci", "github actions", "terraform", "ansible", "linux",
        "unix", "ubuntu", "nginx", "apache", "kafka", "rabbitmq", "jira", "postman",
        "vite", "webpack", "babel"
      ];
      const SOFT_SKILLS = [
        "leadership", "communication", "teamwork", "collaboration", "problem solving",
        "critical thinking", "adaptability", "time management", "mentorship",
        "conflict resolution", "agile", "scrum"
      ];

      const lowerName = skillName.toLowerCase();
      if (PROGRAMMING_LANGS.some(x => lowerName === x || lowerName === x + " programming")) {
        category = "Languages";
      } else if (FRAMEWORKS.some(x => lowerName === x || lowerName.includes(x))) {
        category = "Frameworks & Libraries";
      } else if (DATABASES.some(x => lowerName === x || lowerName.includes(x))) {
        category = "Databases";
      } else if (TOOLS_PLATFORMS.some(x => lowerName === x || lowerName.includes(x))) {
        category = "Tools & Platforms";
      } else if (SOFT_SKILLS.some(x => lowerName === x || lowerName.includes(x))) {
        category = "Soft Skills";
      } else if (!category || category.toLowerCase() === "technical skills" || category.toLowerCase() === "technical" || category.toLowerCase() === "general") {
        category = "Technical Skills";
      }

      if (skillName) {
        const [existing] = await db
          .select({ id: skills.id, category: skills.category })
          .from(skills)
          .where(and(eq(skills.resumeId, resumeId), eq(skills.name, skillName)))
          .limit(1);
        if (!existing) {
          await db.insert(skills).values({
            resumeId,
            name: skillName,
            category,
          });
          appliedDescription = `Added '${skillName}' to ${category}.`;
        } else {
          if (existing.category !== category) {
            await db.update(skills).set({ category }).where(eq(skills.id, existing.id));
            appliedDescription = `Moved '${skillName}' to ${category}.`;
          } else {
            appliedDescription = `'${skillName}' is already in your ${category}.`;
          }
        }
      }
    } else if (actionType === "add_to_project" || actionType === "improve_project") {
      const skill = payload.skill || payload.technology;
      const [firstProject] = await db
        .select()
        .from(projects)
        .where(eq(projects.resumeId, resumeId))
        .orderBy(desc(projects.createdAt))
        .limit(1);

      if (payload.name) {
        // Explicit new project or user submitted project details
        const projName = String(payload.name).trim();
        const projTech = String(payload.technologies || skill || "").trim();
        const projDesc = String(payload.description || "").trim();
        await db.insert(projects).values({
          resumeId,
          name: projName,
          technologies: projTech || null,
          description: projDesc || null,
          projectUrl: payload.projectUrl ? String(payload.projectUrl).trim() : null,
          githubUrl: payload.githubUrl ? String(payload.githubUrl).trim() : null,
        });
        appliedDescription = `Added project '${projName}'.`;
      } else if (firstProject) {
        let updatedTech = firstProject.technologies || "";
        if (skill && !updatedTech.toLowerCase().includes(String(skill).toLowerCase())) {
          updatedTech = updatedTech ? `${updatedTech}, ${skill}` : String(skill);
        }
        let updatedDesc = firstProject.description || "";
        if (payload.improvedDescription) {
          updatedDesc = String(payload.improvedDescription);
        } else if (skill && !updatedDesc.toLowerCase().includes(String(skill).toLowerCase())) {
          updatedDesc = `${updatedDesc}\n- Integrated ${skill} into the application architecture to ensure high reliability and performance.`;
        }
        await db
          .update(projects)
          .set({ technologies: updatedTech, description: updatedDesc, updatedAt: new Date() })
          .where(eq(projects.id, firstProject.id));
        appliedDescription = `Updated project '${firstProject.name}' with ${skill ? `'${skill}'` : 'enhanced description'}.`;
      } else {
        // No project exists yet: add a starter high-impact project template
        const defaultName = "Full-Stack Web Application";
        const defaultTech = skill ? `React, Next.js, Node.js, ${skill}` : "React, Next.js, TypeScript, Node.js, SQL";
        const defaultDesc = "- Architected and deployed an end-to-end web application with responsive UI and RESTful backend APIs.\n- Implemented database persistence with performance optimization and automated testing.\n- Enhanced user workflows with state management and sub-100ms interaction latencies.";
        await db.insert(projects).values({
          resumeId,
          name: defaultName,
          technologies: defaultTech,
          description: defaultDesc,
        });
        appliedDescription = `Added portfolio project '${defaultName}'.`;
      }
    } else if (actionType === "improve_summary") {
      const summaryText = payload.summary || payload.targetRole;
      if (summaryText) {
        const updateFields: Record<string, any> = { updatedAt: new Date() };
        if (payload.summary) updateFields.professionalSummary = String(payload.summary);
        if (payload.targetRole) updateFields.targetRole = String(payload.targetRole);
        await db.update(resumes).set(updateFields).where(eq(resumes.id, resumeId));
        appliedDescription = "Updated professional summary and headline.";
      }
    } else if (actionType === "add_certification") {
      const certName = String(payload.certification || payload.name || "AWS Certified Cloud Practitioner").trim();
      const issuer = String(payload.issuer || "Amazon Web Services").trim();
      if (certName) {
        await db.insert(certifications).values({
          resumeId,
          name: certName,
          issuer: issuer || null,
        });
        appliedDescription = `Added certification '${certName}'.`;
      }
    } else if (actionType === "add_contact") {
      const updateFields: Record<string, any> = { updatedAt: new Date() };
      if (payload.linkedin !== undefined) updateFields.linkedin = String(payload.linkedin);
      if (payload.github !== undefined) updateFields.github = String(payload.github);
      if (payload.portfolio !== undefined) updateFields.portfolio = String(payload.portfolio);
      if (payload.fullName !== undefined) updateFields.fullName = String(payload.fullName);
      if (payload.email !== undefined) updateFields.email = String(payload.email);
      if (payload.phone !== undefined) updateFields.phone = String(payload.phone);
      if (payload.location !== undefined) updateFields.location = String(payload.location);

      const [existingPersonal] = await db
        .select({ id: personalInformation.id })
        .from(personalInformation)
        .where(eq(personalInformation.resumeId, resumeId))
        .limit(1);

      if (existingPersonal) {
        await db.update(personalInformation).set(updateFields).where(eq(personalInformation.resumeId, resumeId));
      } else {
        await db.insert(personalInformation).values({
          resumeId,
          ...updateFields,
        });
      }
      appliedDescription = "Updated contact links.";
    } else if (actionType === "improve_education") {
      const institution = String(payload.institution || "State University").trim();
      const degree = String(payload.degree || "Bachelor of Technology").trim();
      const fieldOfStudy = String(payload.fieldOfStudy || "Computer Science").trim();
      await db.insert(education).values({
        resumeId,
        institution,
        degree,
        fieldOfStudy,
        location: payload.location ? String(payload.location) : null,
      });
      appliedDescription = `Added education: ${degree} in ${fieldOfStudy}.`;
    } else if (actionType === "add_to_experience" || actionType === "improve_experience") {
      const jobTitle = String(payload.jobTitle || "Software Engineer").trim();
      const company = String(payload.company || "Technology Corp").trim();
      const bulletToAdd = payload.bullet || payload.description;

      const [firstExp] = await db
        .select()
        .from(experiences)
        .where(eq(experiences.resumeId, resumeId))
        .orderBy(desc(experiences.createdAt))
        .limit(1);

      if (actionType === "improve_experience" && firstExp && bulletToAdd) {
        const updatedDesc = firstExp.description
          ? `${firstExp.description}\n- ${String(bulletToAdd).replace(/^-\s*/, "")}`
          : `- ${String(bulletToAdd).replace(/^-\s*/, "")}`;
        await db.update(experiences).set({ description: updatedDesc, updatedAt: new Date() }).where(eq(experiences.id, firstExp.id));
        appliedDescription = `Enhanced experience achievements at ${firstExp.company}.`;
      } else {
        await db.insert(experiences).values({
          resumeId,
          jobTitle,
          company,
          description: bulletToAdd ? String(bulletToAdd) : "- Engineered scalable features and collaborated with cross-functional teams to deliver production releases with high test coverage.",
        });
        appliedDescription = `Added experience at ${company}.`;
      }
    }

    // Now re-fetch all updated resume entities
    const [[personal], [resume], experienceRows, educationRows, skillRows, projectRows, certificationRows, achievementRows] = await Promise.all([
      db.select().from(personalInformation).where(eq(personalInformation.resumeId, resumeId)).limit(1),
      db.select({ targetRole: resumes.targetRole, professionalSummary: resumes.professionalSummary, atsScore: resumes.atsScore }).from(resumes).where(eq(resumes.id, resumeId)).limit(1),
      db.select({ description: experiences.description, jobTitle: experiences.jobTitle, company: experiences.company, startDate: experiences.startDate, endDate: experiences.endDate, currentlyWorking: experiences.currentlyWorking }).from(experiences).where(eq(experiences.resumeId, resumeId)),
      db.select({ id: education.id, relevantCoursework: education.relevantCoursework, degree: education.degree, fieldOfStudy: education.fieldOfStudy, institution: education.institution }).from(education).where(eq(education.resumeId, resumeId)),
      db.select({ name: skills.name, category: skills.category }).from(skills).where(eq(skills.resumeId, resumeId)),
      db.select({ description: projects.description, name: projects.name, technologies: projects.technologies }).from(projects).where(eq(projects.resumeId, resumeId)),
      db.select({ id: certifications.id, name: certifications.name, issuer: certifications.issuer }).from(certifications).where(eq(certifications.resumeId, resumeId)),
      db.select({ id: achievements.id, title: achievements.title }).from(achievements).where(eq(achievements.resumeId, resumeId)),
    ]);

    const canonical = await getOrCreateCanonicalResume(resumeId);
    await db.update(resumes).set({
      canonicalResume: canonical,
      updatedAt: new Date(),
    }).where(eq(resumes.id, resumeId));
    const rescored = await rescoreConfirmedResume(resumeId);
    const scoreForMatch = rescored.score ?? resume?.atsScore ?? beforeAtsScore;
    const scored: any = rescored.analysis ?? { overallScore: scoreForMatch, issues: [], sectionScores: {} };
    scored.overallScore = scoreForMatch;

    // Recalculate JD Match if a JD exists
    let newJdMatchScore: number | null = null;
    let updatedJdMatchResult: any = null;

    const targetJdId = jdId || (latestJdMatch ? latestJdMatch.jobDescriptionId : undefined);
    if (targetJdId) {
      const [jdRow] = await db
        .select()
        .from(jobDescriptions)
        .where(eq(jobDescriptions.id, targetJdId))
        .limit(1);

      if (jdRow) {
        const { parsedJd } = await parseJdWithGrok(jdRow.content);
        updatedJdMatchResult = matchResumeWithJd(canonical, parsedJd, scored.overallScore);
        newJdMatchScore = updatedJdMatchResult.overallMatchScore;

        if (latestJdMatch) {
          await db
            .update(jobMatches)
            .set({
              overallMatchScore: updatedJdMatchResult.overallMatchScore,
              basicAtsScore: scored.overallScore,
              technicalSkillsScore: updatedJdMatchResult.technicalSkillsScore,
              matchingTechnicalSkills: JSON.stringify(updatedJdMatchResult.matchingTechnicalSkills),
              missingTechnicalSkills: JSON.stringify(updatedJdMatchResult.missingTechnicalSkills),
              matchingTools: JSON.stringify(updatedJdMatchResult.matchingTools),
              missingTools: JSON.stringify(updatedJdMatchResult.missingTools),
              suggestions: JSON.stringify(updatedJdMatchResult.suggestions),
            })
            .where(eq(jobMatches.id, latestJdMatch.id));
        }
      }
    }

    // Section 34: Compute Score Changes Breakdown
    const atsDelta = scored.overallScore - beforeAtsScore;
    const jdDelta = (newJdMatchScore !== null && beforeJdMatchScore !== null)
      ? newJdMatchScore - beforeJdMatchScore
      : 0;

    const scoreChanges: Array<{ factor: string; delta: number; explanation: string }> = [];

    if (actionType === "add_to_skills") {
      scoreChanges.push({
        factor: "Skills Evidence",
        delta: Math.max(1, atsDelta),
        explanation: `Indexed '${payload.skill}' into candidate skill inventory.`,
      });
      if (jdDelta > 0) {
        scoreChanges.push({
          factor: "JD Requirement Matching",
          delta: jdDelta,
          explanation: `Covered missing technical requirement in job description.`,
        });
      }
    } else if (actionType === "add_to_project" || actionType === "improve_project") {
      scoreChanges.push({
        factor: "Project Relevance",
        delta: Math.max(1, atsDelta),
        explanation: "Strengthened practical implementation evidence in portfolio projects.",
      });
    } else if (actionType === "add_contact") {
      scoreChanges.push({
        factor: "Contact Completeness",
        delta: Math.max(1, atsDelta),
        explanation: "Added professional profile link to increase recruiter reach.",
      });
    } else if (actionType === "improve_education") {
      scoreChanges.push({
        factor: "Education Credentials",
        delta: Math.max(1, atsDelta),
        explanation: "Added degree and academic credentials for ATS requirements.",
      });
    } else if (actionType === "add_certification") {
      scoreChanges.push({
        factor: "Certifications",
        delta: Math.max(1, atsDelta),
        explanation: "Added verified industry certification.",
      });
    } else if (actionType === "add_to_experience" || actionType === "improve_experience") {
      scoreChanges.push({
        factor: "Experience Depth",
        delta: Math.max(1, atsDelta),
        explanation: "Expanded professional experience and responsibilities.",
      });
    }

    res.json({
      success: true,
      message: appliedDescription || "Action applied successfully.",
      appliedDescription,
      before: {
        basicAtsScore: beforeAtsScore,
        jdMatchScore: beforeJdMatchScore,
      },
      after: {
        basicAtsScore: scored.overallScore,
        jdMatchScore: newJdMatchScore,
      },
      scoreChanges,
      analysis: scored,
      whatToAdd: scored.whatToAdd,
      perfectScore: null,
      candidateClassification: scored.candidateClassification,
      dynamicWeights: scored.dynamicWeights,
      sectionScores: scored.sectionScores,
      projectScores: scored.projectScores,
      checklist: updatedJdMatchResult?.checklist || scored.checklist,
      jdMatch: updatedJdMatchResult,
    });
  } catch (error) { next(error); }
});

function snapshotEntryFields<T extends Record<string, unknown>>(entry: T) {
  const fields = { ...entry } as T & Record<string, unknown>;
  delete fields.id;
  delete fields.createdAt;
  delete fields.updatedAt;
  delete fields.resumeId;
  return fields;
}

router.get("/:id/versions", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await getOwnedResumeId(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const versions = await db.select({ id: resumeVersions.id, label: resumeVersions.label, createdAt: resumeVersions.createdAt }).from(resumeVersions).where(eq(resumeVersions.resumeId, resumeId)).orderBy(desc(resumeVersions.createdAt));
    res.json({ versions });
  } catch (error) { next(error); }
});

router.post("/:id/versions", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await getOwnedResumeId(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const result = versionSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const snapshot = await getResumeSnapshot(resumeId);
    const [version] = await db.insert(resumeVersions).values({ resumeId, label: result.data.label.trim(), snapshot: JSON.stringify(snapshot) }).returning({ id: resumeVersions.id, label: resumeVersions.label, createdAt: resumeVersions.createdAt });
    res.status(201).json({ version });
  } catch (error) { next(error); }
});

router.post("/:id/versions/:versionId/restore", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await getOwnedResumeId(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const [version] = await db.select().from(resumeVersions).where(and(eq(resumeVersions.id, String(req.params.versionId)), eq(resumeVersions.resumeId, resumeId))).limit(1);
    if (!version) return res.status(404).json({ error: "NOT_FOUND", message: "Version not found." });
    const snapshot = JSON.parse(version.snapshot) as Awaited<ReturnType<typeof getResumeSnapshot>>;
    const preservedResume = restoredResumeFields(snapshot.resume as unknown as Record<string, unknown>);
    await db.transaction(async (transaction) => {
      await transaction.update(resumes).set({ name: snapshot.resume.name, template: snapshot.resume.template, ...preservedResume, updatedAt: new Date() }).where(eq(resumes.id, resumeId));
      await transaction.delete(personalInformation).where(eq(personalInformation.resumeId, resumeId));
      await transaction.delete(experiences).where(eq(experiences.resumeId, resumeId));
      await transaction.delete(education).where(eq(education.resumeId, resumeId));
      await transaction.delete(skills).where(eq(skills.resumeId, resumeId));
      await transaction.delete(projects).where(eq(projects.resumeId, resumeId));
      await transaction.delete(certifications).where(eq(certifications.resumeId, resumeId));
      await transaction.delete(achievements).where(eq(achievements.resumeId, resumeId));
      if (snapshot.personal) {
        await transaction.insert(personalInformation).values({ ...snapshotEntryFields(snapshot.personal), resumeId });
      }
      if (snapshot.experiences.length) {
        await transaction.insert(experiences).values(snapshot.experiences.map((entry) => ({ ...snapshotEntryFields(entry), resumeId })));
      }
      if (snapshot.education.length) {
        await transaction.insert(education).values(snapshot.education.map((entry) => ({ ...snapshotEntryFields(entry), resumeId })));
      }
      if (snapshot.skills.length) {
        await transaction.insert(skills).values(snapshot.skills.map((entry) => ({ ...snapshotEntryFields(entry), resumeId })));
      }
      if (snapshot.projects.length) {
        await transaction.insert(projects).values(snapshot.projects.map((entry) => ({ ...snapshotEntryFields(entry), resumeId })));
      }
      if (snapshot.certifications.length) {
        await transaction.insert(certifications).values(snapshot.certifications.map((entry) => ({ ...snapshotEntryFields(entry), resumeId })));
      }
      if (snapshot.achievements.length) {
        await transaction.insert(achievements).values(snapshot.achievements.map((entry) => ({ ...snapshotEntryFields(entry), resumeId })));
      }
    });
    res.json({ message: "Resume version restored successfully.", score: preservedResume.atsScore ?? null, experienceLevel: preservedResume.experienceLevel ?? null });
  } catch (error) { next(error); }
});

router.get("/:id/docx", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await getOwnedResumeId(resumeId, res.locals.user.id))) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    }
    const snapshot = await getResumeSnapshot(resumeId);
    const fileName = `${snapshot.resume.name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "resume"}.docx`;
    const buffer = await generateResumeDocxBuffer(snapshot);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (error) {
    next(error);
  }
});

router.get("/:id/pdf", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await getOwnedResumeId(resumeId, res.locals.user.id))) return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    const snapshot = await getResumeSnapshot(resumeId);
    const rawPages = req.query.pages ? parseInt(req.query.pages as string, 10) : undefined;
    const pagesParam = typeof rawPages === "number" && !isNaN(rawPages) && rawPages > 0 ? rawPages : undefined;
    const fileName = `${snapshot.resume.name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "resume"}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);

    const pdfStream = generateResumePdf(snapshot, { targetPages: pagesParam });
    const chunks: Buffer[] = [];
    pdfStream.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdfStream.on("end", async () => {
      try {
        const fullBuffer = Buffer.concat(chunks);
        await db
          .update(resumes)
          .set({ lastGeneratedPdf: fullBuffer.toString("base64") })
          .where(eq(resumes.id, resumeId));
      } catch {
        // non-blocking cache update
      }
    });
    pdfStream.pipe(res);
  } catch (error) { next(error); }
});

router.get("/:id/original-pdf", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    }
    const [upload] = await db
      .select({
        s3Key: resumeUploads.s3Key,
        fileData: resumeUploads.fileData,
        originalName: resumeUploads.originalName,
        mimeType: resumeUploads.mimeType,
        storedPath: resumeUploads.storedPath,
      })
      .from(resumeUploads)
      .where(eq(resumeUploads.resumeId, resumeId))
      .orderBy(desc(resumeUploads.createdAt))
      .limit(1);

    if (!upload) {
      return res.status(404).json({ error: "NOT_FOUND", message: "No uploaded PDF found for this resume." });
    }

    const fileName = upload.originalName || "resume.pdf";
    res.setHeader("Content-Type", upload.mimeType || "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(fileName)}"`);
    await sendStoredUpload(res, upload);
  } catch (error) {
    next(error);
  }
});

router.get("/:id/uploads/:uploadId/download", async (req, res, next) => {
  try {
    const resumeId = String(req.params.id);
    const uploadId = String(req.params.uploadId);
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    }
    const [upload] = await db
      .select({
        s3Key: resumeUploads.s3Key,
        fileData: resumeUploads.fileData,
        originalName: resumeUploads.originalName,
        mimeType: resumeUploads.mimeType,
        storedPath: resumeUploads.storedPath,
      })
      .from(resumeUploads)
      .where(and(eq(resumeUploads.id, uploadId), eq(resumeUploads.resumeId, resumeId)))
      .limit(1);

    if (!upload) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Upload record not found." });
    }

    const fileName = upload.originalName || "uploaded-resume.pdf";
    res.setHeader("Content-Type", upload.mimeType || "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(fileName)}"`);
    await sendStoredUpload(res, upload);
  } catch (error) {
    next(error);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    const result = updateResumeSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
      return;
    }
    const { languages, ...fields } = result.data;
    let canonicalResume: unknown;
    if (Object.prototype.hasOwnProperty.call(req.body, "languages")) {
      const [current] = await db.select({ canonicalResume: resumes.canonicalResume }).from(resumes).where(eq(resumes.id, req.params.id)).limit(1);
      const canonical = current?.canonicalResume && typeof current.canonicalResume === "object" ? { ...(current.canonicalResume as object) } : {};
      (canonical as { languages?: unknown }).languages = languages ?? [];
      canonicalResume = canonical;
    }
    const [resume] = await db.update(resumes).set({
      ...fields,
      ...(canonicalResume ? { canonicalResume } : {}),
      updatedAt: new Date(),
    }).where(eq(resumes.id, req.params.id)).returning();
    res.json({ message: "Resume updated successfully.", resume });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/personal", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    const [personal] = await db.select().from(personalInformation).where(eq(personalInformation.resumeId, req.params.id)).limit(1);
    res.json({ personal: personal ?? null });
  } catch (error) {
    next(error);
  }
});

router.put("/:id/personal", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    const result = personalSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Please check your personal information.", issues: result.error.issues });
      return;
    }
    const data = result.data;
    const cleanData = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, typeof value === "string" ? value.trim() || null : value])) as z.infer<typeof personalSchema>;
    if (cleanData.email) cleanData.email = cleanData.email.toLowerCase();
    const [personal] = await db.insert(personalInformation).values({ resumeId: req.params.id, ...cleanData, updatedAt: new Date() }).onConflictDoUpdate({ target: personalInformation.resumeId, set: { ...cleanData, updatedAt: new Date() } }).returning();
    await db.update(resumes).set({ updatedAt: new Date() }).where(and(eq(resumes.id, req.params.id), eq(resumes.userId, res.locals.user.id)));
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ message: "Personal information saved successfully.", personal });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/experiences", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ message: "Resume not found." });
      return;
    }
    const result = await db.select().from(experiences).where(eq(experiences.resumeId, req.params.id)).orderBy(asc(experiences.displayOrder), asc(experiences.startDate));
    res.json({ experiences: result });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/experiences", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ message: "Resume not found." });
      return;
    }
    const result = experienceSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ message: "Invalid experience data.", errors: result.error.flatten() });
      return;
    }
    const data = result.data;
    const bullets = data.bulletPoints || data.bullets;
    const [experience] = await db.insert(experiences).values({
      resumeId: req.params.id,
      jobTitle: data.jobTitle,
      company: data.company,
      location: data.location || null,
      startDate: optionalDate(data.startDate),
      endDate: optionalDate(data.endDate),
      currentlyWorking: data.currentlyWorking ?? false,
      description: data.description || (bullets ? bullets.join("\n") : null),
      bulletPoints: bullets || (data.description ? data.description.split("\n").map(s => s.trim()).filter(Boolean) : []),
      employmentType: data.employmentType || null,
      displayOrder: data.displayOrder ?? 0,
    }).returning();
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.status(201).json({ message: "Experience added successfully.", experience });
  } catch (error) {
    next(error);
  }
});

router.put("/:id/experiences/:entryId", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = experienceSchema.partial().safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const data = result.data;
    const bullets = data.bulletPoints || data.bullets;
    const updatePayload: any = {
      ...data,
      updatedAt: new Date(),
    };
    delete updatePayload.bullets;
    if (data.startDate !== undefined) updatePayload.startDate = optionalDate(data.startDate);
    else delete updatePayload.startDate;
    if (data.endDate !== undefined) updatePayload.endDate = optionalDate(data.endDate);
    else delete updatePayload.endDate;
    if (updatePayload.employmentType === undefined) delete updatePayload.employmentType;
    if (bullets !== undefined) {
      updatePayload.bulletPoints = bullets;
      if (!updatePayload.description && bullets.length > 0) {
        updatePayload.description = bullets.join("\n");
      }
    }
    const [entry] = await db.update(experiences).set(updatePayload).where(and(eq(experiences.id, req.params.entryId), eq(experiences.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Experience not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ experience: entry });
  } catch (error) { next(error); }
});

router.delete("/:id/experiences/:entryId", async (req, res, next) => {
  try {
    if (!UUID_REGEX.test(req.params.entryId)) return res.status(404).json({ message: "Experience not found." });
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const [entry] = await db.delete(experiences).where(and(eq(experiences.id, req.params.entryId), eq(experiences.resumeId, req.params.id))).returning({ id: experiences.id });
    if (!entry) return res.status(404).json({ message: "Experience not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ message: "Experience deleted successfully." });
  } catch (error) { next(error); }
});

router.patch("/:id/experiences/:entryId/order", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = reorderSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const [entry] = await db.update(experiences).set({ displayOrder: result.data.displayOrder, updatedAt: new Date() }).where(and(eq(experiences.id, req.params.entryId), eq(experiences.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Experience not found." });
    res.json({ experience: entry });
  } catch (error) { next(error); }
});

function optionalDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
}

router.get("/:id/summary", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    const [resume] = await db.select({ professionalSummary: resumes.professionalSummary }).from(resumes).where(eq(resumes.id, req.params.id)).limit(1);
    res.json({ professionalSummary: resume?.professionalSummary ?? null });
  } catch (error) {
    next(error);
  }
});

router.put("/:id/summary", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    const result = summarySchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid professional summary.", issues: result.error.issues });
      return;
    }
    const [resume] = await db.update(resumes).set({ professionalSummary: result.data.professionalSummary?.trim() || null, updatedAt: new Date() }).where(eq(resumes.id, req.params.id)).returning({ professionalSummary: resumes.professionalSummary });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ message: "Professional summary saved successfully.", professionalSummary: resume.professionalSummary });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/custom-sections", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    const [resume] = await db
      .select({ customSections: resumes.customSections, canonicalResume: resumes.canonicalResume })
      .from(resumes)
      .where(eq(resumes.id, req.params.id))
      .limit(1);
    const customSections = (resume?.customSections && Array.isArray(resume.customSections) && resume.customSections.length > 0)
      ? resume.customSections
      : ((resume?.canonicalResume as any)?.custom_sections || []);
    res.json({ customSections });
  } catch (error) {
    next(error);
  }
});

router.put("/:id/custom-sections", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    const customSections = Array.isArray(req.body.customSections) ? req.body.customSections : [];
    const [resume] = await db
      .select({ canonicalResume: resumes.canonicalResume })
      .from(resumes)
      .where(eq(resumes.id, req.params.id))
      .limit(1);
    const current = (resume?.canonicalResume as any) || {};
    const updatedCanonical = {
      ...current,
      custom_sections: customSections,
    };
    await db
      .update(resumes)
      .set({
        customSections,
        canonicalResume: updatedCanonical,
        updatedAt: new Date(),
      })
      .where(eq(resumes.id, req.params.id));
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ message: "Custom sections updated successfully.", customSections });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/completion", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }

    const [[personal], resumeRows, experienceRows, educationRows, skillRows, projectRows, certificationRows, achievementRows] = await Promise.all([
      db.select().from(personalInformation).where(eq(personalInformation.resumeId, req.params.id)).limit(1),
      db.select({ professionalSummary: resumes.professionalSummary }).from(resumes).where(eq(resumes.id, req.params.id)).limit(1),
      db.select({ id: experiences.id }).from(experiences).where(eq(experiences.resumeId, req.params.id)).limit(1),
      db.select({ id: education.id }).from(education).where(eq(education.resumeId, req.params.id)).limit(1),
      db.select({ id: skills.id }).from(skills).where(eq(skills.resumeId, req.params.id)).limit(1),
      db.select({ id: projects.id }).from(projects).where(eq(projects.resumeId, req.params.id)).limit(1),
      db.select({ id: certifications.id }).from(certifications).where(eq(certifications.resumeId, req.params.id)).limit(1),
      db.select({ id: achievements.id }).from(achievements).where(eq(achievements.resumeId, req.params.id)).limit(1),
    ]);

    const checks = [
      { key: "fullName", label: "Full Name", complete: Boolean(personal?.fullName), why: "Your name identifies the candidate to recruiters.", section: "personal" },
      { key: "email", label: "Email", complete: Boolean(personal?.email), why: "Recruiters need a reliable way to contact you.", section: "personal" },
      { key: "professionalTitle", label: "Professional Title", complete: Boolean(personal?.professionalTitle), why: "A clear title quickly communicates your professional focus.", section: "personal" },
      { key: "summary", label: "Professional Summary", complete: Boolean(resumeRows[0]?.professionalSummary), why: "A summary communicates your role, experience, and focus quickly.", section: "summary" },
      { key: "experience", label: "Work Experience", complete: experienceRows.length > 0, why: "Experience demonstrates how you have applied your skills.", section: "experience" },
      { key: "education", label: "Education", complete: educationRows.length > 0, why: "Education provides important context for your qualifications.", section: "education" },
      { key: "skills", label: "Skills", complete: skillRows.length > 0, why: "Skills help recruiters and ATS systems match you to roles.", section: "skills" },
      { key: "projects", label: "Projects", complete: projectRows.length > 0, why: "Projects provide evidence of practical work and abilities.", section: "projects" },
      { key: "certifications", label: "Certifications", complete: certificationRows.length > 0, why: "Certifications can validate specialized knowledge.", section: "certifications" },
      { key: "achievements", label: "Achievements", complete: achievementRows.length > 0, why: "Achievements show impact beyond basic responsibilities.", section: "achievements" },
    ];
    const completedCount = checks.filter((check) => check.complete).length;
    const completionPercentage = Math.round((completedCount / checks.length) * 100);
    const missingFields = checks.filter((check) => !check.complete).map(({ key, label, why, section }) => ({ key, label, why, section }));

    await db.update(resumes).set({ completionPercentage, updatedAt: new Date() }).where(eq(resumes.id, req.params.id));
    res.json({ completionPercentage, missingFields });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/section-settings", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    const [settings] = await db.select().from(resumeSectionSettings).where(eq(resumeSectionSettings.resumeId, req.params.id)).limit(1);
    res.json({ settings: settings ?? null });
  } catch (error) {
    next(error);
  }
});

router.put("/:id/section-settings", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
      return;
    }
    const result = sectionSettingsSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid section settings.", issues: result.error.issues });
      return;
    }
    const [settings] = await db.insert(resumeSectionSettings).values({ resumeId: req.params.id, ...result.data, updatedAt: new Date() }).onConflictDoUpdate({ target: resumeSectionSettings.resumeId, set: { ...result.data, updatedAt: new Date() } }).returning();
    await db.update(resumes).set({ updatedAt: new Date() }).where(eq(resumes.id, req.params.id));
    res.json({ message: "Section settings saved successfully.", settings });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/education", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const entries = await db.select().from(education).where(eq(education.resumeId, req.params.id)).orderBy(asc(education.displayOrder), asc(education.startDate));
    res.json({ education: entries });
  } catch (error) { next(error); }
});

router.post("/:id/education", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = educationSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const data = result.data;
    const [entry] = await db.insert(education).values({ ...data, resumeId: req.params.id, startDate: optionalDate(data.startDate), endDate: optionalDate(data.endDate) }).returning();
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.status(201).json({ message: "Education added successfully.", education: entry });
  } catch (error) { next(error); }
});

router.get("/:id/skills", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const entries = await db.select().from(skills).where(eq(skills.resumeId, req.params.id)).orderBy(asc(skills.displayOrder), asc(skills.name));

    const PROGRAMMING_LANGS = [
      "python", "python3", "javascript", "typescript", "java", "c", "c++", "c#",
      "go", "golang", "rust", "ruby", "php", "swift", "kotlin", "scala", "r",
      "dart", "perl", "haskell", "lua", "sql", "html", "css", "html5", "css3",
      "bash", "shell", "powershell"
    ];
    for (const s of entries) {
      if (PROGRAMMING_LANGS.includes(s.name.toLowerCase().trim()) && (!s.category || s.category.toLowerCase() === "technical skills" || s.category.toLowerCase() === "programming")) {
        s.category = "Languages";
        await db.update(skills).set({ category: "Languages" }).where(eq(skills.id, s.id)).catch(() => { });
      }
    }

    res.json({ skills: entries });
  } catch (error) { next(error); }
});

router.post("/:id/skills", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = skillSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const [entry] = await db.insert(skills).values({ ...result.data, resumeId: req.params.id, category: result.data.category || "other" }).returning();
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.status(201).json({ message: "Skill added successfully.", skill: entry });
  } catch (error) { next(error); }
});

router.get("/:id/projects", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const entries = await db.select().from(projects).where(eq(projects.resumeId, req.params.id)).orderBy(asc(projects.displayOrder), asc(projects.projectDate));
    res.json({ projects: entries });
  } catch (error) { next(error); }
});

router.post("/:id/projects", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = projectSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const data = result.data;
    const bullets = data.bulletPoints || data.bullets;
    const insertPayload: any = {
      ...data,
      resumeId: req.params.id,
    };
    if (data.projectDate !== undefined) insertPayload.projectDate = optionalDate(data.projectDate);
    if (bullets !== undefined) {
      insertPayload.bulletPoints = bullets;
      delete insertPayload.bullets;
      if (!insertPayload.description && bullets.length > 0) {
        insertPayload.description = bullets.join("\n");
      }
    }
    const [entry] = await db.insert(projects).values(insertPayload).returning();
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.status(201).json({ message: "Project added successfully.", project: entry });
  } catch (error) { next(error); }
});

router.get("/:id/certifications", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const entries = await db.select().from(certifications).where(eq(certifications.resumeId, req.params.id)).orderBy(asc(certifications.displayOrder), asc(certifications.issueDate));
    res.json({ certifications: entries });
  } catch (error) { next(error); }
});

router.post("/:id/certifications", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = certificationSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const data = result.data;
    const [entry] = await db.insert(certifications).values({ ...data, resumeId: req.params.id, issueDate: optionalDate(data.issueDate), expirationDate: optionalDate(data.expirationDate) }).returning();
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.status(201).json({ message: "Certification added successfully.", certification: entry });
  } catch (error) { next(error); }
});

router.get("/:id/achievements", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const entries = await db.select().from(achievements).where(eq(achievements.resumeId, req.params.id)).orderBy(asc(achievements.displayOrder), asc(achievements.achievementDate));
    res.json({ achievements: entries });
  } catch (error) { next(error); }
});

router.post("/:id/achievements", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = achievementSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const data = result.data;
    const [entry] = await db.insert(achievements).values({ ...data, resumeId: req.params.id, achievementDate: optionalDate(data.achievementDate) }).returning();
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.status(201).json({ message: "Achievement added successfully.", achievement: entry });
  } catch (error) { next(error); }
});

router.put("/:id/education/:entryId", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = educationSchema.partial().safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const data = result.data;
    const [entry] = await db.update(education).set({ ...data, startDate: optionalDate(data.startDate), endDate: optionalDate(data.endDate), updatedAt: new Date() }).where(and(eq(education.id, req.params.entryId), eq(education.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Education entry not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ education: entry });
  } catch (error) { next(error); }
});

router.delete("/:id/education/:entryId", async (req, res, next) => {
  try {
    if (!UUID_REGEX.test(req.params.entryId)) return res.status(404).json({ message: "Education entry not found." });
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const [entry] = await db.delete(education).where(and(eq(education.id, req.params.entryId), eq(education.resumeId, req.params.id))).returning({ id: education.id });
    if (!entry) return res.status(404).json({ message: "Education entry not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ message: "Education entry deleted successfully." });
  } catch (error) { next(error); }
});

router.patch("/:id/education/:entryId/order", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = reorderSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const [entry] = await db.update(education).set({ displayOrder: result.data.displayOrder, updatedAt: new Date() }).where(and(eq(education.id, req.params.entryId), eq(education.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Education entry not found." });
    res.json({ education: entry });
  } catch (error) { next(error); }
});

router.put("/:id/skills/:entryId", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = skillSchema.partial().safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const [entry] = await db.update(skills).set({ ...result.data, updatedAt: new Date() }).where(and(eq(skills.id, req.params.entryId), eq(skills.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Skill not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ skill: entry });
  } catch (error) { next(error); }
});

router.delete("/:id/skills/:entryId", async (req, res, next) => {
  try {
    if (!UUID_REGEX.test(req.params.entryId)) return res.status(404).json({ message: "Skill not found." });
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const [entry] = await db.delete(skills).where(and(eq(skills.id, req.params.entryId), eq(skills.resumeId, req.params.id))).returning({ id: skills.id });
    if (!entry) return res.status(404).json({ message: "Skill not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ message: "Skill deleted successfully." });
  } catch (error) { next(error); }
});

router.patch("/:id/skills/:entryId/order", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = reorderSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const [entry] = await db.update(skills).set({ displayOrder: result.data.displayOrder, updatedAt: new Date() }).where(and(eq(skills.id, req.params.entryId), eq(skills.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Skill not found." });
    res.json({ skill: entry });
  } catch (error) { next(error); }
});

router.put("/:id/projects/:entryId", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = projectSchema.partial().safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const data = result.data;
    const bullets = data.bulletPoints || data.bullets;
    const updatePayload: any = {
      ...data,
      updatedAt: new Date(),
    };
    if (data.projectDate !== undefined) updatePayload.projectDate = optionalDate(data.projectDate);
    else delete updatePayload.projectDate;
    if (data.displayOrder === undefined) delete updatePayload.displayOrder;
    if (bullets !== undefined) {
      updatePayload.bulletPoints = bullets;
      delete updatePayload.bullets;
      if (!updatePayload.description && bullets.length > 0) {
        updatePayload.description = bullets.join("\n");
      }
    }
    const [entry] = await db.update(projects).set(updatePayload).where(and(eq(projects.id, req.params.entryId), eq(projects.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Project not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ project: entry });
  } catch (error) { next(error); }
});

router.delete("/:id/projects/:entryId", async (req, res, next) => {
  try {
    if (!UUID_REGEX.test(req.params.entryId)) return res.status(404).json({ message: "Project not found." });
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const [entry] = await db.delete(projects).where(and(eq(projects.id, req.params.entryId), eq(projects.resumeId, req.params.id))).returning({ id: projects.id });
    if (!entry) return res.status(404).json({ message: "Project not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ message: "Project deleted successfully." });
  } catch (error) { next(error); }
});

router.patch("/:id/projects/:entryId/order", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = reorderSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const [entry] = await db.update(projects).set({ displayOrder: result.data.displayOrder, updatedAt: new Date() }).where(and(eq(projects.id, req.params.entryId), eq(projects.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Project not found." });
    res.json({ project: entry });
  } catch (error) { next(error); }
});

router.put("/:id/certifications/:entryId", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = certificationSchema.partial().safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const data = result.data;
    const [entry] = await db.update(certifications).set({ ...data, issueDate: optionalDate(data.issueDate), expirationDate: optionalDate(data.expirationDate), updatedAt: new Date() }).where(and(eq(certifications.id, req.params.entryId), eq(certifications.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Certification not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ certification: entry });
  } catch (error) { next(error); }
});

router.delete("/:id/certifications/:entryId", async (req, res, next) => {
  try {
    if (!UUID_REGEX.test(req.params.entryId)) return res.status(404).json({ message: "Certification not found." });
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const [entry] = await db.delete(certifications).where(and(eq(certifications.id, req.params.entryId), eq(certifications.resumeId, req.params.id))).returning({ id: certifications.id });
    if (!entry) return res.status(404).json({ message: "Certification not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ message: "Certification deleted successfully." });
  } catch (error) { next(error); }
});

router.patch("/:id/certifications/:entryId/order", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = reorderSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const [entry] = await db.update(certifications).set({ displayOrder: result.data.displayOrder, updatedAt: new Date() }).where(and(eq(certifications.id, req.params.entryId), eq(certifications.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Certification not found." });
    res.json({ certification: entry });
  } catch (error) { next(error); }
});

router.put("/:id/achievements/:entryId", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = achievementSchema.partial().safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const data = result.data;
    const [entry] = await db.update(achievements).set({ ...data, achievementDate: optionalDate(data.achievementDate), updatedAt: new Date() }).where(and(eq(achievements.id, req.params.entryId), eq(achievements.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Achievement not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ achievement: entry });
  } catch (error) { next(error); }
});

router.delete("/:id/achievements/:entryId", async (req, res, next) => {
  try {
    if (!UUID_REGEX.test(req.params.entryId)) return res.status(404).json({ message: "Achievement not found." });
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const [entry] = await db.delete(achievements).where(and(eq(achievements.id, req.params.entryId), eq(achievements.resumeId, req.params.id))).returning({ id: achievements.id });
    if (!entry) return res.status(404).json({ message: "Achievement not found." });
    // Debounced — a burst of autosave writes must not each launch qualitative ATS
    scheduleCanonicalSync(String(req.params.id));
    scheduleBackgroundRescore(String(req.params.id));
    res.json({ message: "Achievement deleted successfully." });
  } catch (error) { next(error); }
});

router.patch("/:id/achievements/:entryId/order", async (req, res, next) => {
  try {
    if (!(await ownedResume(req.params.id, res.locals.user.id))) return res.status(404).json({ message: "Resume not found." });
    const result = reorderSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "VALIDATION_ERROR", issues: result.error.issues });
    const [entry] = await db.update(achievements).set({ displayOrder: result.data.displayOrder, updatedAt: new Date() }).where(and(eq(achievements.id, req.params.entryId), eq(achievements.resumeId, req.params.id))).returning();
    if (!entry) return res.status(404).json({ message: "Achievement not found." });
    res.json({ achievement: entry });
  } catch (error) { next(error); }
});

// ==========================================
// MULTI-AGENT ARCHITECTURE ENDPOINTS
// ==========================================

// 1. Multi-Agent Orchestrator Upload (Extractor -> Parser -> ATS Scorer -> Snapshot)
router.post("/agent/upload", resumeUpload.single("file"), async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "A PDF or DOCX file is required." });
    }
    const validation = validateResumeUpload(file);
    if (!validation.valid) {
      return res.status(validation.status).json({ error: validation.error, message: validation.message });
    }
    const result = await ResumeOrchestrator.executeUploadPipeline({
      fileBuffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      fileSize: file.size,
      userId: res.locals.user.id,
      resumeName: req.body?.name || undefined,
    });
    res.status(201).json(result);
  } catch (error: any) {
    const code = error?.code;
    if (code === "SCANNED_PDF") {
      return res.status(422).json({ error: "SCANNED_PDF", message: error.message || SCANNED_PDF_MESSAGE });
    }
    if (code === "STORAGE_NOT_CONFIGURED") {
      return res.status(503).json({ error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." });
    }
    const msg = error?.message || "";
    if (
      msg.includes("Cannot analyze") ||
      msg.includes("not appear to be a resume") ||
      msg.includes("not a resume")
    ) {
      return res.status(422).json({
        error: "NOT_A_RESUME",
        message: msg,
      });
    }
    next(error);
  }
});

// 2. Editor Agent + Guardrail Agent Suggestion Pipeline (with bounded revision loop)
router.post("/:id/agent/suggest", async (req, res, next) => {
  try {
    const resumeId = req.params.id;
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    }
    const { selectedText, instruction, sectionContext, jobDescription, userNote } = req.body;
    if (!selectedText || !instruction || !sectionContext) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "selectedText, instruction, and sectionContext are required.",
      });
    }
    const result = await ResumeOrchestrator.executeImprovementPipeline({
      resumeId,
      userId: res.locals.user.id,
      selectedText,
      instruction,
      sectionContext,
      jobDescription,
      userNote,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// 3. Parser Pass 2: Apply Approved Edit (Snapshot -> Patch -> Sync DB -> Live ATS Re-Score)
router.post("/:id/agent/apply-edit", async (req, res, next) => {
  try {
    const resumeId = req.params.id;
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    }
    const { section, itemIndex, updatedContent, changeDescription } = req.body;
    if (!section || updatedContent === undefined) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "section and updatedContent are required.",
      });
    }
    const result = await ResumeOrchestrator.executeApplyEditPipeline({
      resumeId,
      userId: res.locals.user.id,
      section,
      itemIndex: typeof itemIndex === "number" ? itemIndex : undefined,
      updatedContent,
      changeDescription,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// Resume Version Snapshots History
router.get("/:id/agent/versions", async (req, res, next) => {
  try {
    const resumeId = req.params.id;
    if (!(await ownedResume(resumeId, res.locals.user.id))) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Resume not found." });
    }
    const versions = await db
      .select({
        id: resumeVersions.id,
        label: resumeVersions.label,
        createdAt: resumeVersions.createdAt,
      })
      .from(resumeVersions)
      .where(eq(resumeVersions.resumeId, resumeId))
      .orderBy(desc(resumeVersions.createdAt));

    res.json({ versions });
  } catch (error) {
    next(error);
  }
});

router.use(aiAssistantRouter);

export default router;