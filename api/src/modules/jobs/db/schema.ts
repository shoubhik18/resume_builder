import { createId } from "@paralleldrive/cuid2";
import { relations } from "drizzle-orm";
import {
  foreignKey,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

// Relative import (not "@/db/schema") so drizzle-kit can load this file
// without the tsconfig path alias.
import { resumes as gethiredResumes } from "../../../db/schema.js";

/**
 * Job suggestion tables live in their own Postgres schema so names like
 * jobs / resume_embeddings never collide with GetHired's tables in `public`.
 * Migrations: drizzle/job_suggestor (see drizzle.jobs.config.ts).
 */
export const jobSuggestorSchema = pgSchema("job_suggestor");

/**
 * Vector size of every embedding column. It is fixed by the migration: a
 * provider with another size needs a new migration and a re-embed.
 */
export const EMBEDDING_DIMENSIONS = 768;

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const chunkType = jobSuggestorSchema.enum("ChunkType", [
  "SUMMARY",
  "SKILLS",
  "EXPERIENCE",
  "PROJECT",
  "EDUCATION",
  "CERTIFICATION",
  "ACHIEVEMENT",
  "LANGUAGE",
]);

export const jobChunkType = jobSuggestorSchema.enum("JobChunkType", [
  "JOB_SUMMARY",
  "REQUIREMENTS",
  "SKILLS",
  "RESPONSIBILITIES",
]);

export const rawJobStatus = jobSuggestorSchema.enum("RawJobStatus", [
  "PENDING",
  "QUEUED",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
]);

// ---------------------------------------------------------------------------
// Shared column helpers
// ---------------------------------------------------------------------------

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => createId());

const timestamps = {
  createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdate(() => new Date()),
};

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

/**
 * Per-section embeddings of GetHired resumes (public.resumes). Every row of a
 * resume carries the same contentHash and model, so a refresh can be skipped
 * when neither changed.
 */
export const resumeEmbeddings = jobSuggestorSchema.table(
  "resume_embeddings",
  {
    id: id(),
    resumeId: uuid("resumeId").notNull(),

    chunkType: chunkType("chunkType").notNull(),
    chunkIndex: integer("chunkIndex").notNull(),
    chunkContent: text("chunkContent").notNull(),

    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }).notNull(),

    model: text("model").notNull(),
    contentHash: text("contentHash").notNull(),

    metadata: jsonb("metadata"),

    ...timestamps,
  },
  (table) => [
    uniqueIndex("resume_embeddings_resumeId_chunkIndex_key").on(
      table.resumeId,
      table.chunkIndex,
    ),
    index("resume_embeddings_resumeId_idx").on(table.resumeId),
    index("resume_embeddings_chunkType_idx").on(table.chunkType),
    foreignKey({
      columns: [table.resumeId],
      foreignColumns: [gethiredResumes.id],
      name: "resume_embeddings_resumeId_fkey",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const rawJobs = jobSuggestorSchema.table(
  "raw_jobs",
  {
    id: id(),

    jobUrl: text("jobUrl").notNull(),

    platform: text("platform"),
    platformJobId: text("platformJobId"),

    companyName: text("companyName").notNull(),
    companyWebsite: text("companyWebsite"),
    companyLogoUrl: text("companyLogoUrl"),

    jobTitle: text("jobTitle").notNull(),

    rawHtml: text("rawHtml"),
    rawText: text("rawText").notNull(),
    rawJson: jsonb("rawJson"),

    location: text("location"),

    status: rawJobStatus("status").default("PENDING").notNull(),

    parserVersion: text("parserVersion"),

    processedAt: timestamp("processedAt", { precision: 3, mode: "date" }),

    failureReason: text("failureReason"),

    contentHash: text("contentHash").notNull(),

    metadata: jsonb("metadata"),

    scrapedAt: timestamp("scrapedAt", {
      precision: 3,
      mode: "date",
    }).notNull(),

    ...timestamps,
  },
  (table) => [
    uniqueIndex("raw_jobs_jobUrl_key").on(table.jobUrl),
    uniqueIndex("raw_jobs_contentHash_key").on(table.contentHash),
    index("raw_jobs_companyName_idx").on(table.companyName),
    index("raw_jobs_jobTitle_idx").on(table.jobTitle),
    index("raw_jobs_status_idx").on(table.status),
    index("raw_jobs_scrapedAt_idx").on(table.scrapedAt),
  ],
);

export const jobs = jobSuggestorSchema.table(
  "jobs",
  {
    id: id(),
    rawJobId: text("rawJobId").notNull(),

    canonicalData: jsonb("canonicalData").notNull(),
    schemaVersion: text("schemaVersion").notNull(),

    ...timestamps,
  },
  (table) => [
    uniqueIndex("jobs_rawJobId_key").on(table.rawJobId),
    index("jobs_schemaVersion_idx").on(table.schemaVersion),
    foreignKey({
      columns: [table.rawJobId],
      foreignColumns: [rawJobs.id],
      name: "jobs_rawJobId_fkey",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

/**
 * Jobs fetched on-demand from India aggregators (Adzuna, JSearch, Apify sync, etc.).
 * Served by GET /jobs/:id when ids match ingested listings.
 */
export const ingestedJobs = jobSuggestorSchema.table(
  "ingested_jobs",
  {
    id: id(),
    source: text("source").notNull(),
    externalId: text("externalId").notNull(),
    fingerprint: text("fingerprint").notNull(),
    title: text("title").notNull(),
    company: text("company").notNull(),
    location: text("location"),
    description: text("description").notNull(),
    applyUrl: text("applyUrl").notNull(),
    publisher: text("publisher").notNull(),
    skills: jsonb("skills").$type<string[]>().default([]).notNull(),
    employmentType: text("employmentType"),
    workMode: text("workMode"),
    compensationText: text("compensationText"),
    salaryMinInr: integer("salaryMinInr"),
    salaryMaxInr: integer("salaryMaxInr"),
    postedAt: timestamp("postedAt", { precision: 3, mode: "date" }),
    rawPayload: jsonb("rawPayload"),
    expiresAt: timestamp("expiresAt", { precision: 3, mode: "date" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("ingested_jobs_fingerprint_key").on(table.fingerprint),
    uniqueIndex("ingested_jobs_source_externalId_key").on(table.source, table.externalId),
    index("ingested_jobs_source_idx").on(table.source),
    index("ingested_jobs_postedAt_idx").on(table.postedAt),
  ],
);

/** Cached recommendation fetches per resume + query plan (TTL enforced in application code). */
export const recommendationFetchCache = jobSuggestorSchema.table(
  "recommendation_fetch_cache",
  {
    id: id(),
    resumeId: uuid("resumeId").notNull(),
    userId: uuid("userId").notNull(),
    queryHash: text("queryHash").notNull(),
    listingIds: jsonb("listingIds").$type<string[]>().notNull(),
    fetchedAt: timestamp("fetchedAt", { precision: 3, mode: "date" }).notNull(),
    expiresAt: timestamp("expiresAt", { precision: 3, mode: "date" }).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("recommendation_fetch_cache_resume_query_key").on(table.resumeId, table.queryHash),
    index("recommendation_fetch_cache_expiresAt_idx").on(table.expiresAt),
    foreignKey({
      columns: [table.resumeId],
      foreignColumns: [gethiredResumes.id],
      name: "recommendation_fetch_cache_resumeId_fkey",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const jobEmbeddings = jobSuggestorSchema.table(
  "job_embeddings",
  {
    id: id(),
    jobId: text("jobId").notNull(),

    chunkType: jobChunkType("chunkType").notNull(),
    chunkIndex: integer("chunkIndex").notNull(),
    chunkContent: text("chunkContent").notNull(),

    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }).notNull(),

    metadata: jsonb("metadata"),

    ...timestamps,
  },
  (table) => [
    uniqueIndex("job_embeddings_jobId_chunkIndex_key").on(
      table.jobId,
      table.chunkIndex,
    ),
    index("job_embeddings_jobId_idx").on(table.jobId),
    index("job_embeddings_chunkType_idx").on(table.chunkType),
    // Approximate nearest-neighbour search for recommendations.
    index("job_embeddings_embedding_hnsw").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops"),
    ),
    foreignKey({
      columns: [table.jobId],
      foreignColumns: [jobs.id],
      name: "job_embeddings_jobId_fkey",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

// ---------------------------------------------------------------------------
// Relations (job.repository.ts findById loads the raw job with the job)
// ---------------------------------------------------------------------------

export const rawJobsRelations = relations(rawJobs, ({ one }) => ({
  job: one(jobs, {
    fields: [rawJobs.id],
    references: [jobs.rawJobId],
  }),
}));

export const jobsRelations = relations(jobs, ({ one, many }) => ({
  rawJob: one(rawJobs, {
    fields: [jobs.rawJobId],
    references: [rawJobs.id],
  }),
  embeddings: many(jobEmbeddings),
}));

export const jobEmbeddingsRelations = relations(jobEmbeddings, ({ one }) => ({
  job: one(jobs, {
    fields: [jobEmbeddings.jobId],
    references: [jobs.id],
  }),
}));

// ---------------------------------------------------------------------------
// Inferred types
// ---------------------------------------------------------------------------

export type ResumeEmbedding = typeof resumeEmbeddings.$inferSelect;
export type NewResumeEmbedding = typeof resumeEmbeddings.$inferInsert;

export type RawJob = typeof rawJobs.$inferSelect;
export type NewRawJob = typeof rawJobs.$inferInsert;

export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;

export type JobEmbedding = typeof jobEmbeddings.$inferSelect;
export type NewJobEmbedding = typeof jobEmbeddings.$inferInsert;

export type IngestedJobRow = typeof ingestedJobs.$inferSelect;
export type NewIngestedJobRow = typeof ingestedJobs.$inferInsert;

export type RecommendationFetchCacheRow = typeof recommendationFetchCache.$inferSelect;
