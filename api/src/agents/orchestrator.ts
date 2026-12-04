/**
 * ResumeOrchestrator
 *
 * Central coordinator connecting specialized agents:
 * 1. ExtractorAgent: Raw file text extraction & quality validation
 * 2. ParserAgent: Multi-pass CanonicalResume extraction (Grok / fallback)
 * 3. AtsAgent: Deterministic 0-100 scoring & issues generation
 * 4. ParserPass2Agent: Controlled edit application, DB sync & versioning
 * 5. EditorAgent: AI-powered resume enhancement suggestions
 * 6. GuardrailAgent: Factual verification, anti-hallucination & safety checks
 *
 * Manages workflows, bounded revision loops, and state transitions.
 */

import { randomUUID } from "crypto";
import { eq, and } from "drizzle-orm";
import { db } from "../db";
import {
  resumes,
  resumeUploads,
  resumeVersions,
} from "../db/schema";
import { CanonicalResume } from "@/services/resume/canonical-resume";
import { mapCanonicalResumeToDatabaseRows, selectResumeTargetRole } from "@/services/resume/resume-db-mapper";
import { insertMappedResumeChildren } from "@/services/resume/persist-uploaded-resume";

import type { ExtractorOutput } from "./extractor-agent";
import { extractResumeFromBuffer } from "@/services/resume/unified-resume-extractor";
import { isSelectableTextAbsent, scannedPdfError } from "@/services/parsing/selectable-text";
import { commitAfterObjectUpload } from "@/services/storage/resume-file-storage";
import { runParserAgent, ParserAgentOutput } from "./parser-agent";
import { awaitingConfirmation } from "@/services/ats/four-level-scorer";
import { runParserPass2Agent, ParserPass2Input, ParserPass2Output } from "./parser-pass2-agent";
import { runEditorAgent, EditorAgentInput, EditorAgentOutput } from "./editor-agent";
import { runGuardrailAgent, GuardrailOutput } from "./guardrail-agent";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface UploadWorkflowInput {
  fileBuffer: Buffer;
  originalName: string;
  mimeType: string;
  fileSize: number;
  userId: string;
  resumeName?: string;
}

export interface UploadWorkflowOutput {
  resumeId: string;
  name: string;
  extractor: ExtractorOutput;
  parser: ParserAgentOutput;
  ats: ReturnType<typeof awaitingConfirmation>;
  overallScore: null;
  scoreStatus: "awaiting_confirmation";
  recommendedExperienceLevel: string;
  recommendedExperienceYears: number;
  warnings: string[];
}

export interface SuggestionWorkflowInput {
  resumeId: string;
  userId: string;
  selectedText: string;
  instruction: EditorAgentInput["instruction"];
  sectionContext: string;
  jobDescription?: string | null;
  userNote?: string | null;
}

export interface SuggestionWorkflowOutput {
  editorOutput: EditorAgentOutput;
  guardrailOutput: GuardrailOutput;
  revisionAttempts: number;
  finalSuggestedText: string;
  status: "ready_for_review" | "warning_needs_attention";
}

// ─── Orchestrator Class ───────────────────────────────────────────────────────

export class ResumeOrchestrator {
  /**
   * 1. COMPLETE UPLOAD PIPELINE
   * Extractor -> Parser Agent -> ATS Agent -> DB Persistence -> Snapshot
   */
  public static async executeUploadPipeline(
    input: UploadWorkflowInput
  ): Promise<UploadWorkflowOutput> {
    const { fileBuffer, originalName, mimeType, fileSize, userId, resumeName } = input;
    const finalResumeName = resumeName || originalName.replace(/\.[^/.]+$/, "") || "My Resume";

    console.log(`[Orchestrator] Starting upload pipeline for: ${originalName}`);

    // Step 1: Run Extractor Agent
    const extractorResult = await extractResumeFromBuffer(fileBuffer, originalName);
    console.log(
      `[Orchestrator] Extractor completed. Length: ${extractorResult.characterCount}, Status: ${extractorResult.extractionStatus}`
    );

    if (isSelectableTextAbsent(extractorResult.text)) {
      throw scannedPdfError();
    }

    // Pre-parsing Guardrail Check: Validate that the document is genuinely a resume
    if (extractorResult.validation && !extractorResult.validation.isResume) {
      console.warn(
        `[Orchestrator] Document rejected: ${extractorResult.validation.detectedDocType}. Reason: ${extractorResult.validation.reason}`
      );
      throw new Error(extractorResult.validation.reason);
    }

    // Step 2: Run Parser Agent
    const parserResult = await runParserAgent({ extractorOutput: extractorResult });
    console.log(
      `[Orchestrator] Parser completed using: ${parserResult.parserUsed}. Valid: ${parserResult.valid}`
    );

    const pending = awaitingConfirmation(parserResult.canonical);
    console.log(`[Orchestrator] Experience recommendation: ${pending.recommendedExperienceLevel}`);

    // Step 4: Store the original, then persist the resume and its sections in one transaction.
    const resumeId = randomUUID();
    const uploadId = randomUUID();
    const mapped = mapCanonicalResumeToDatabaseRows(parserResult.canonical, resumeId);
    await commitAfterObjectUpload({
      userId,
      resumeId,
      uploadId,
      body: fileBuffer,
      commit: ({ bucket, key }) =>
        db.transaction(async (tx) => {
          const [created] = await tx
            .insert(resumes)
            .values({
              id: resumeId,
              userId,
              name: finalResumeName,
              targetRole: selectResumeTargetRole(parserResult.canonical),
              template: "classic",
              atsScore: null,
              experienceLevel: null,
              recommendedExperienceLevel: pending.recommendedExperienceLevel,
              recommendedExperienceYears: pending.recommendedExperienceYears,
              atsAnalysis: pending as any,
              canonicalResume: parserResult.canonical as any,
              professionalSummary: mapped.resumeUpdate.professionalSummary,
              customSections: mapped.resumeUpdate.customSections || [],
              unmatchedText: mapped.resumeUpdate.unmatchedText || [],
              detectedOrder: mapped.resumeUpdate.detectedOrder || [],
            })
            .returning();

          await tx.insert(resumeUploads).values({
            id: uploadId,
            resumeId,
            originalName,
            storedPath: key,
            mimeType,
            fileSize,
            status: extractorResult.extractionStatus === "empty" ? "failed" : "processed",
            extractedText: extractorResult.text,
            fileData: null,
            storageProvider: "s3",
            s3Bucket: bucket,
            s3Key: key,
          });

          await insertMappedResumeChildren(tx, mapped);

          return created;
        }),
    });

    await db
      .insert(resumeVersions)
      .values({
        resumeId,
        label: "Initial Upload (Version 1)",
        snapshot: JSON.stringify(parserResult.canonical),
      })
      .catch(() => {
        console.warn("[Orchestrator] Could not create initial snapshot.");
      });

    console.log(`[Orchestrator] Pipeline finished successfully for resume: ${resumeId}`);

    return {
      resumeId,
      name: finalResumeName,
      extractor: extractorResult,
      parser: parserResult,
      ats: pending,
      overallScore: null,
      scoreStatus: pending.scoreStatus,
      recommendedExperienceLevel: pending.recommendedExperienceLevel,
      recommendedExperienceYears: pending.recommendedExperienceYears,
      warnings: [...extractorResult.warnings, ...parserResult.warnings],
    };
  }

  /**
   * 2. EDIT & IMPROVEMENT PIPELINE WITH BOUNDED GUARDRAIL LOOP
   * Editor Agent -> Guardrail Agent (up to 2 revisions) -> Return for user approval
   */
  public static async executeImprovementPipeline(
    input: SuggestionWorkflowInput
  ): Promise<SuggestionWorkflowOutput> {
    const { resumeId, userId, selectedText, instruction, sectionContext, jobDescription, userNote } =
      input;

    // Fetch canonical resume from DB
    const [resume] = await db
      .select()
      .from(resumes)
      .where(and(eq(resumes.id, resumeId), eq(resumes.userId, userId)))
      .limit(1);

    if (!resume) {
      throw new Error(`Resume ${resumeId} not found or access denied.`);
    }

    const canonical: CanonicalResume = (resume.canonicalResume as CanonicalResume) || {
      parser_metadata: {
        parser: "grok",
        version: "1.0",
        extraction_status: "complete",
        source_text_length: 0,
        page_count: 1,
        warnings: [],
      },
      candidate: { candidate_type: "experienced" as const, candidate_type_evidence: null },
      contact_information: {},
      professional_summary: {
        raw_text: resume.professionalSummary || null,
        technical_skills_mentioned: [],
        generic_statements: [],
      },
      education: [],
      professional_experience: [],
      internship_experience: [],
      projects: [],
      skills: { normalized: [], categorized: {}, evidence: [] },
      certifications: [],
      achievements: [],
      cross_section_evidence: [],
      missing_information: [],
    };

    let revisionAttempts = 0;
    const maxRevisions = 2;
    let currentUserNote = userNote;
    let editorResult: EditorAgentOutput;
    let guardrailResult: GuardrailOutput;

    while (true) {
      // Step A: Generate suggestion with Editor Agent
      editorResult = await runEditorAgent({
        selectedText,
        instruction,
        sectionContext,
        canonical,
        jobDescription,
        userNote: currentUserNote,
      });

      // Step B: Inspect primary suggestion with Guardrail Agent
      guardrailResult = await runGuardrailAgent({
        suggestedText: editorResult.primary.suggested,
        originalText: selectedText,
        canonical,
        jobDescription,
        sectionContext,
      });

      // Step C: Check if revision is required and bounded limit not exceeded
      if (guardrailResult.recommendation === "revise_needed" && revisionAttempts < maxRevisions) {
        revisionAttempts++;
        const feedbackMsg = guardrailResult.issues.map((i) => i.message).join("; ");
        currentUserNote = `Revision note: ${feedbackMsg}. Do NOT invent metrics or unverified tools.`;
        console.log(
          `[Orchestrator] Guardrail rejected suggestion. Initiating revision #${revisionAttempts}: ${feedbackMsg}`
        );
        continue;
      }

      break;
    }

    return {
      editorOutput: editorResult!,
      guardrailOutput: guardrailResult!,
      revisionAttempts,
      finalSuggestedText: editorResult!.primary.suggested,
      status: guardrailResult!.passed ? "ready_for_review" : "warning_needs_attention",
    };
  }

  /**
   * 3. APPLY APPROVED EDIT PIPELINE (Parser Pass 2)
   * User Approves -> Parser Pass 2 -> DB Sync + Snapshot -> ATS live re-score
   */
  public static async executeApplyEditPipeline(
    input: ParserPass2Input
  ): Promise<ParserPass2Output> {
    return await runParserPass2Agent(input);
  }
}
