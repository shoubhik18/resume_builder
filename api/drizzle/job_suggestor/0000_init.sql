CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "job_suggestor";
--> statement-breakpoint
CREATE TYPE "job_suggestor"."ChunkType" AS ENUM('SUMMARY', 'SKILLS', 'EXPERIENCE', 'PROJECT', 'EDUCATION', 'CERTIFICATION', 'ACHIEVEMENT', 'LANGUAGE');--> statement-breakpoint
CREATE TYPE "job_suggestor"."JobChunkType" AS ENUM('JOB_SUMMARY', 'REQUIREMENTS', 'SKILLS', 'RESPONSIBILITIES');--> statement-breakpoint
CREATE TYPE "job_suggestor"."RawJobStatus" AS ENUM('PENDING', 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED');--> statement-breakpoint
CREATE TABLE "job_suggestor"."job_embeddings" (
	"id" text PRIMARY KEY NOT NULL,
	"jobId" text NOT NULL,
	"chunkType" "job_suggestor"."JobChunkType" NOT NULL,
	"chunkIndex" integer NOT NULL,
	"chunkContent" text NOT NULL,
	"embedding" vector(768) NOT NULL,
	"metadata" jsonb,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_suggestor"."jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"rawJobId" text NOT NULL,
	"canonicalData" jsonb NOT NULL,
	"schemaVersion" text NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_suggestor"."raw_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"jobUrl" text NOT NULL,
	"platform" text,
	"platformJobId" text,
	"companyName" text NOT NULL,
	"companyWebsite" text,
	"companyLogoUrl" text,
	"jobTitle" text NOT NULL,
	"rawHtml" text,
	"rawText" text NOT NULL,
	"rawJson" jsonb,
	"location" text,
	"status" "job_suggestor"."RawJobStatus" DEFAULT 'PENDING' NOT NULL,
	"parserVersion" text,
	"processedAt" timestamp (3),
	"failureReason" text,
	"contentHash" text NOT NULL,
	"metadata" jsonb,
	"scrapedAt" timestamp (3) NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_suggestor"."resume_embeddings" (
	"id" text PRIMARY KEY NOT NULL,
	"resumeId" uuid NOT NULL,
	"chunkType" "job_suggestor"."ChunkType" NOT NULL,
	"chunkIndex" integer NOT NULL,
	"chunkContent" text NOT NULL,
	"embedding" vector(768) NOT NULL,
	"model" text NOT NULL,
	"contentHash" text NOT NULL,
	"metadata" jsonb,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_suggestor"."job_embeddings" ADD CONSTRAINT "job_embeddings_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "job_suggestor"."jobs"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "job_suggestor"."jobs" ADD CONSTRAINT "jobs_rawJobId_fkey" FOREIGN KEY ("rawJobId") REFERENCES "job_suggestor"."raw_jobs"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "job_suggestor"."resume_embeddings" ADD CONSTRAINT "resume_embeddings_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "public"."resumes"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "job_embeddings_jobId_chunkIndex_key" ON "job_suggestor"."job_embeddings" USING btree ("jobId","chunkIndex");--> statement-breakpoint
CREATE INDEX "job_embeddings_jobId_idx" ON "job_suggestor"."job_embeddings" USING btree ("jobId");--> statement-breakpoint
CREATE INDEX "job_embeddings_chunkType_idx" ON "job_suggestor"."job_embeddings" USING btree ("chunkType");--> statement-breakpoint
CREATE INDEX "job_embeddings_embedding_hnsw" ON "job_suggestor"."job_embeddings" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "jobs_rawJobId_key" ON "job_suggestor"."jobs" USING btree ("rawJobId");--> statement-breakpoint
CREATE INDEX "jobs_schemaVersion_idx" ON "job_suggestor"."jobs" USING btree ("schemaVersion");--> statement-breakpoint
CREATE UNIQUE INDEX "raw_jobs_jobUrl_key" ON "job_suggestor"."raw_jobs" USING btree ("jobUrl");--> statement-breakpoint
CREATE UNIQUE INDEX "raw_jobs_contentHash_key" ON "job_suggestor"."raw_jobs" USING btree ("contentHash");--> statement-breakpoint
CREATE INDEX "raw_jobs_companyName_idx" ON "job_suggestor"."raw_jobs" USING btree ("companyName");--> statement-breakpoint
CREATE INDEX "raw_jobs_jobTitle_idx" ON "job_suggestor"."raw_jobs" USING btree ("jobTitle");--> statement-breakpoint
CREATE INDEX "raw_jobs_status_idx" ON "job_suggestor"."raw_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "raw_jobs_scrapedAt_idx" ON "job_suggestor"."raw_jobs" USING btree ("scrapedAt");--> statement-breakpoint
CREATE UNIQUE INDEX "resume_embeddings_resumeId_chunkIndex_key" ON "job_suggestor"."resume_embeddings" USING btree ("resumeId","chunkIndex");--> statement-breakpoint
CREATE INDEX "resume_embeddings_resumeId_idx" ON "job_suggestor"."resume_embeddings" USING btree ("resumeId");--> statement-breakpoint
CREATE INDEX "resume_embeddings_chunkType_idx" ON "job_suggestor"."resume_embeddings" USING btree ("chunkType");