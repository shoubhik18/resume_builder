import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  boolean,
  text,
  jsonb,
  doublePrecision,
  vector,
  serial,
  real,
} from "drizzle-orm/pg-core";

export const EMBEDDING_DIMENSIONS = 1536;

// ==============================
// USERS
// ==============================

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),

  fullName: varchar("full_name", {
    length: 255,
  }).notNull(),

  email: varchar("email", {
    length: 255,
  }).notNull().unique(),

  password: varchar("password", {
    length: 255,
  }).notNull(),

  imageUrl: text("image_url"),

  resetPasswordToken: text("reset_password_token"),
  resetPasswordExpires: timestamp("reset_password_expires"),

  role: varchar("role", {
    length: 50,
  }).default("USER"),

  createdAt: timestamp("created_at")
    .defaultNow()
    .notNull(),
});

// ==============================
// SESSIONS
// ==============================

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),

  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, {
      onDelete: "cascade",
    }),

  // Access JWT id (jti). The signed access token is returned to the client (localStorage / Bearer).
  token: varchar("token", {
    length: 255,
  }).notNull().unique(),

  // SHA-256 hex of the opaque refresh token (never store raw refresh).
  refreshTokenHash: varchar("refresh_token_hash", {
    length: 64,
  }).unique(),

  // Previous refresh hash for reuse detection (theft → revoke session).
  previousRefreshTokenHash: varchar("previous_refresh_token_hash", {
    length: 64,
  }),

  // Absolute refresh lifetime (up to 3 days). Session row is valid until this time.
  refreshExpiresAt: timestamp("refresh_expires_at"),

  // Kept for cleanup compatibility; set equal to refreshExpiresAt.
  expiresAt: timestamp("expires_at").notNull(),

  createdAt: timestamp("created_at")
    .defaultNow()
    .notNull(),
});

// ==============================
// RESUMES
// ==============================

export const resumes = pgTable("resumes", {
  id: uuid("id").defaultRandom().primaryKey(),

  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, {
      onDelete: "cascade",
    }),

  name: varchar("name", {
    length: 255,
  }).notNull(),

  targetRole: varchar("target_role", {
    length: 255,
  }),

  template: varchar("template", {
    length: 100,
  })
    .notNull()
    .default("classic"),

   accentColor: varchar("accent_color", { length: 20 }).default("#1e40af"),
  headingFont: varchar("heading_font", { length: 50 }).default("sans"),
  bodyFont: varchar("body_font", { length: 50 }).default("sans"),
  photoUrl: text("photo_url"),

  professionalSummary: text("professional_summary"),

  atsScore: doublePrecision("ats_score"),
  experienceLevel: varchar("experience_level", { length: 20 }),
  experienceLevelConfirmedAt: timestamp("experience_level_confirmed_at"),
  recommendedExperienceLevel: varchar("recommended_experience_level", { length: 20 }),
  recommendedExperienceYears: doublePrecision("recommended_experience_years"),
  atsAnalysis: jsonb("ats_analysis"),
  canonicalResume: jsonb("canonical_resume"),
  customSections: jsonb("custom_sections").$type<any[]>(),
  unmatchedText: jsonb("unmatched_text").$type<any[]>(),
  detectedOrder: jsonb("detected_order").$type<string[]>(),
  lastGeneratedPdf: text("last_generated_pdf"),

  completionPercentage: integer("completion_percentage")
    .notNull()
    .default(0),

  createdAt: timestamp("created_at")
    .defaultNow()
    .notNull(),

  updatedAt: timestamp("updated_at")
    .defaultNow()
    .notNull(),

  deletedAt: timestamp("deleted_at"),
});

// ==============================
// PERSONAL INFORMATION
// ==============================

export const personalInformation = pgTable(
  "personal_information",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    resumeId: uuid("resume_id")
      .notNull()
      .unique()
      .references(() => resumes.id, {
        onDelete: "cascade",
      }),

    fullName: varchar("full_name", {
      length: 255,
    }),

    professionalTitle: varchar("professional_title", {
      length: 255,
    }),

    email: varchar("email", {
      length: 255,
    }),

    phone: varchar("phone", {
      length: 50,
    }),

    location: varchar("location", {
      length: 255,
    }),

    linkedin: varchar("linkedin", {
      length: 500,
    }),

    github: varchar("github", {
      length: 500,
    }),

    portfolio: varchar("portfolio", {
      length: 500,
    }),

    createdAt: timestamp("created_at")
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull(),
  }
);

// ==============================
// EXPERIENCE
// ==============================

export const experiences = pgTable("experiences", {
  id: uuid("id").defaultRandom().primaryKey(),

  resumeId: uuid("resume_id")
    .notNull()
    .references(() => resumes.id, {
      onDelete: "cascade",
    }),

  jobTitle: varchar("job_title", {
    length: 255,
  }).notNull(),

  company: varchar("company", {
    length: 255,
  }).notNull(),

  location: varchar("location", {
    length: 255,
  }),

  startDate: timestamp("start_date"),

  endDate: timestamp("end_date"),

  currentlyWorking: boolean("currently_working")
    .notNull()
    .default(false),

  description: text("description"),
  bulletPoints: jsonb("bullet_points").$type<string[]>(),
  employmentType: varchar("employment_type", { length: 50 }),

  displayOrder: integer("display_order")
    .notNull()
    .default(0),

  createdAt: timestamp("created_at")
    .defaultNow()
    .notNull(),

  updatedAt: timestamp("updated_at")
    .defaultNow()
    .notNull(),
});

export const education = pgTable("education", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  degree: varchar("degree", { length: 255 }).notNull(),
  fieldOfStudy: varchar("field_of_study", { length: 255 }),
  institution: varchar("institution", { length: 255 }).notNull(),
  location: varchar("location", { length: 255 }),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  gpa: varchar("gpa", { length: 50 }),
  relevantCoursework: text("relevant_coursework"),
  honors: text("honors"),
  displayOrder: integer("display_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const skills = pgTable("skills", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  category: varchar("category", { length: 100 }).notNull().default("other"),
  displayOrder: integer("display_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const projects = pgTable("projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  organization: varchar("organization", { length: 255 }),
  description: text("description"),
  technologies: text("technologies"),
  bulletPoints: jsonb("bullet_points").$type<string[]>(),
  projectUrl: varchar("project_url", { length: 500 }),
  githubUrl: varchar("github_url", { length: 500 }),
  projectDate: timestamp("project_date"),
  displayOrder: integer("display_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const certifications = pgTable("certifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  issuer: varchar("issuer", { length: 255 }),
  issueDate: timestamp("issue_date"),
  expirationDate: timestamp("expiration_date"),
  credentialId: varchar("credential_id", { length: 255 }),
  credentialUrl: varchar("credential_url", { length: 500 }),
  displayOrder: integer("display_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const achievements = pgTable("achievements", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 100 }).notNull().default("other"),
  title: varchar("title", { length: 255 }).notNull(),
  organization: varchar("organization", { length: 255 }),
  achievementDate: timestamp("achievement_date"),
  description: text("description"),
  displayOrder: integer("display_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const resumeSectionSettings = pgTable("resume_section_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().unique().references(() => resumes.id, { onDelete: "cascade" }),
  languagesEnabled: boolean("languages_enabled").notNull().default(false),
  volunteerExperienceEnabled: boolean("volunteer_experience_enabled").notNull().default(false),
  internshipsEnabled: boolean("internships_enabled").notNull().default(false),
  publicationsEnabled: boolean("publications_enabled").notNull().default(false),
  interestsEnabled: boolean("interests_enabled").notNull().default(false),
  extracurricularActivitiesEnabled: boolean("extracurricular_activities_enabled").notNull().default(false),
  referencesEnabled: boolean("references_enabled").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const resumeUploads = pgTable("resume_uploads", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  originalName: varchar("original_name", { length: 255 }).notNull(),
  storedPath: varchar("stored_path", { length: 1000 }).notNull(),
  mimeType: varchar("mime_type", { length: 100 }).notNull(),
  fileSize: integer("file_size").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("uploaded"),
  extractedText: text("extracted_text"),
  extractedLines: jsonb("extracted_lines"),
  parseResult: jsonb("parse_result"),
  parserVersion: text("parser_version"),
  fileData: text("file_data"),
  storageProvider: varchar("storage_provider", { length: 20 }),
  s3Bucket: varchar("s3_bucket", { length: 255 }),
  s3Key: varchar("s3_key", { length: 1000 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const resumeParseIssues = pgTable("resume_parse_issues", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  issueType: text("issue_type").notNull(),
  severity: text("severity").notNull(),
  message: text("message").notNull(),
  lineIds: jsonb("line_ids").notNull().default([]),
  resolved: boolean("resolved").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const resumeAnalyses = pgTable("resume_analyses", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  overallScore: doublePrecision("overall_score").notNull(),
  contactScore: integer("contact_score").notNull(),
  sectionCompletenessScore: integer("section_completeness_score").notNull(),
  experienceQualityScore: integer("experience_quality_score").notNull(),
  skillsScore: integer("skills_score").notNull(),
  keywordScore: integer("keyword_score").notNull(),
  formattingScore: integer("formatting_score").notNull(),
  readabilityScore: integer("readability_score").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const analysisIssues = pgTable("analysis_issues", {
  id: uuid("id").defaultRandom().primaryKey(),
  analysisId: uuid("analysis_id").notNull().references(() => resumeAnalyses.id, { onDelete: "cascade" }),
  severity: varchar("severity", { length: 30 }).notNull(),
  code: varchar("code", { length: 100 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description").notNull(),
  recommendation: text("recommendation").notNull(),
  section: varchar("section", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const jobDescriptions = pgTable("job_descriptions", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  title: text("title"),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const jobMatches = pgTable("job_matches", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  jobDescriptionId: uuid("job_description_id").notNull().references(() => jobDescriptions.id, { onDelete: "cascade" }),
  
  // Overall scores
  overallMatchScore: doublePrecision("overall_match_score").notNull(),
  basicAtsScore: doublePrecision("basic_ats_score").notNull(),
  
  // Category scores
  technicalSkillsScore: integer("technical_skills_score").notNull().default(0),
  softSkillsScore: integer("soft_skills_score").notNull().default(0),
  toolsScore: integer("tools_score").notNull().default(0),
  certificationsScore: integer("certifications_score").notNull().default(0),
  experienceScore: integer("experience_score").notNull().default(0),
  titleMatchScore: integer("title_match_score").notNull().default(0),
  
  // Matching details (stored as JSON strings)
  matchingTechnicalSkills: text("matching_technical_skills").notNull().default("[]"),
  missingTechnicalSkills: text("missing_technical_skills").notNull().default("[]"),
  matchingSoftSkills: text("matching_soft_skills").notNull().default("[]"),
  missingSoftSkills: text("missing_soft_skills").notNull().default("[]"),
  matchingTools: text("matching_tools").notNull().default("[]"),
  missingTools: text("missing_tools").notNull().default("[]"),
  matchingCertifications: text("matching_certifications").notNull().default("[]"),
  missingCertifications: text("missing_certifications").notNull().default("[]"),
  
  // Experience analysis
  requiredExperience: text("required_experience"),
  actualExperience: text("actual_experience"),
  experienceGap: text("experience_gap"),
  
  // Suggestions
  suggestions: text("suggestions").notNull().default("[]"),
  
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const resumeVersions = pgTable("resume_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 255 }).notNull(),
  snapshot: text("snapshot").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const chatConversations = pgTable("chat_conversations", {
  id: uuid("id").defaultRandom().primaryKey(),
  // resumeId is optional — standalone AI Assistant conversations are not tied to a resume
  resumeId: uuid("resume_id").references(() => resumes.id, { onDelete: "cascade" }),
  // userId is set for standalone assistant conversations
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 255 }).notNull().default("New Conversation"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const resumeEmbeddings = pgTable("resume_embeddings", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id")
    .notNull()
    .unique()
    .references(() => resumes.id, { onDelete: "cascade" }),
  contentHash: varchar("content_hash", { length: 64 }).notNull(),
  content: text("content").notNull(),
  embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }).notNull(),
  model: varchar("model", { length: 120 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const chatMessages = pgTable("chat_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  conversationId: uuid("conversation_id").notNull().references(() => chatConversations.id, { onDelete: "cascade" }),
  role: varchar("role", { length: 20 }).notNull(),
  content: text("content").notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const aiResumeProposals = pgTable("ai_resume_proposals", {
  id: uuid("id").defaultRandom().primaryKey(),
  resumeId: uuid("resume_id").notNull().references(() => resumes.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  conversationId: uuid("conversation_id").references(() => chatConversations.id, { onDelete: "set null" }),
  section: varchar("section", { length: 80 }).notNull(),
  operation: varchar("operation", { length: 30 }).notNull(),
  targetId: varchar("target_id", { length: 120 }),
  beforeData: jsonb("before_data"),
  proposedChanges: jsonb("proposed_changes").notNull(),
  explanation: text("explanation").notNull(),
  status: varchar("status", { length: 30 }).notNull().default("pending"),
  baseVersion: varchar("base_version", { length: 64 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ==============================
// LINKEDIN
// ==============================

export const linkedinProfiles = pgTable("linkedin_profiles", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  profileUrl: varchar("profile_url", { length: 500 }).notNull(),
  fullName: varchar("full_name", { length: 255 }),
  firstName: varchar("first_name", { length: 100 }),
  lastName: varchar("last_name", { length: 100 }),
  headline: text("headline"),
  summary: text("summary"),
  profilePictureUrl: text("profile_picture_url"),
  backgroundPicture: text("background_picture"),
  location: varchar("location", { length: 255 }),
  country: varchar("country", { length: 100 }),
  industry: varchar("industry", { length: 150 }),
  followersCount: integer("followers_count"),
  connectionsCount: integer("connections_count"),
  currentCompany: jsonb("current_company"),
  positionHistory: jsonb("position_history"),
  educationHistory: jsonb("education_history"),
  skills: jsonb("skills"),
  rawProfileData: jsonb("raw_profile_data").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const scrapeJobs = pgTable("scrape_jobs", {
  id: serial("id").primaryKey(),
  targetUrl: varchar("target_url", { length: 500 }).notNull(),
  status: varchar("status", { length: 50 }).default("PENDING").notNull(),
  apifyRunId: varchar("apify_run_id", { length: 100 }),
  profileId: integer("profile_id"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
});

export const linkedinProfileScoreReports = pgTable("linkedin_profile_score_reports", {
  id: serial("id").primaryKey(),
  reportUuid: varchar("report_uuid", { length: 100 }).notNull().unique(),
  userId: uuid("user_id"),
  linkedinProfileId: integer("linkedin_profile_id")
    .references(() => linkedinProfiles.id, { onDelete: "cascade" })
    .notNull(),
  resumeId: varchar("resume_id", { length: 100 }),
  targetJobRole: varchar("target_job_role", { length: 255 }).notNull(),
  careerLevel: varchar("career_level", { length: 100 }),
  scoringProfile: varchar("scoring_profile", { length: 100 }).notNull(),
  scoringVersion: varchar("scoring_version", { length: 50 }).notNull(),
  promptVersion: varchar("prompt_version", { length: 50 }).notNull(),
  overallScore: real("overall_score").notNull(),
  dataCoverageScore: real("data_coverage_score").notNull(),
  scoreCategory: varchar("score_category", { length: 50 }).notNull(),
  reportStatus: varchar("report_status", { length: 50 }).default("COMPLETED").notNull(),
  sectionResults: jsonb("section_results").notNull(),
  topPriorities: jsonb("top_priorities").notNull(),
  crossValidationResults: jsonb("cross_validation_results"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const linkedinResumeOptimizations = pgTable("linkedin_resume_optimizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  resumeId: uuid("resume_id")
    .notNull()
    .references(() => resumes.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  targetRole: text("target_role"),
  headline: jsonb("headline").notNull(),
  about: jsonb("about").notNull(),
  skills: jsonb("skills").notNull(),
  experience: jsonb("experience").notNull(),
  projects: jsonb("projects").notNull(),
  certifications: jsonb("certifications").notNull(),
  education: jsonb("education").notNull(),
  overallScore: integer("overall_score").default(85).notNull(),
  model: text("model").default("google/gemini-2.0-flash-001").notNull(),
  status: text("status").default("COMPLETED").notNull(),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type LinkedinProfile = typeof linkedinProfiles.$inferSelect;
export type ScrapeJob = typeof scrapeJobs.$inferSelect;
export type LinkedinProfileScoreReport = typeof linkedinProfileScoreReports.$inferSelect;
export type LinkedinResumeOptimization = typeof linkedinResumeOptimizations.$inferSelect;

/** Dependency order. Startup schema sync creates tables in this sequence. */
export const schemaTables = [
  users,
  sessions,
  resumes,
  personalInformation,
  experiences,
  education,
  skills,
  projects,
  certifications,
  achievements,
  resumeSectionSettings,
  resumeUploads,
  resumeParseIssues,
  resumeAnalyses,
  analysisIssues,
  jobDescriptions,
  jobMatches,
  resumeVersions,
  chatConversations,
  resumeEmbeddings,
  chatMessages,
  aiResumeProposals,
  linkedinProfiles,
  scrapeJobs,
  linkedinProfileScoreReports,
  linkedinResumeOptimizations,
];