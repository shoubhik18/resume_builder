CREATE TABLE IF NOT EXISTS "job_suggestor"."ingested_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"externalId" text NOT NULL,
	"fingerprint" text NOT NULL,
	"title" text NOT NULL,
	"company" text NOT NULL,
	"location" text,
	"description" text NOT NULL,
	"applyUrl" text NOT NULL,
	"publisher" text NOT NULL,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"employmentType" text,
	"workMode" text,
	"compensationText" text,
	"salaryMinInr" integer,
	"salaryMaxInr" integer,
	"postedAt" timestamp (3),
	"rawPayload" jsonb,
	"expiresAt" timestamp (3),
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ingested_jobs_fingerprint_key" ON "job_suggestor"."ingested_jobs" USING btree ("fingerprint");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ingested_jobs_source_externalId_key" ON "job_suggestor"."ingested_jobs" USING btree ("source","externalId");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ingested_jobs_source_idx" ON "job_suggestor"."ingested_jobs" USING btree ("source");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ingested_jobs_postedAt_idx" ON "job_suggestor"."ingested_jobs" USING btree ("postedAt");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "job_suggestor"."recommendation_fetch_cache" (
	"id" text PRIMARY KEY NOT NULL,
	"resumeId" uuid NOT NULL,
	"userId" uuid NOT NULL,
	"queryHash" text NOT NULL,
	"listingIds" jsonb NOT NULL,
	"fetchedAt" timestamp (3) NOT NULL,
	"expiresAt" timestamp (3) NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "recommendation_fetch_cache_resume_query_key" ON "job_suggestor"."recommendation_fetch_cache" USING btree ("resumeId","queryHash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recommendation_fetch_cache_expiresAt_idx" ON "job_suggestor"."recommendation_fetch_cache" USING btree ("expiresAt");
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "job_suggestor"."recommendation_fetch_cache" ADD CONSTRAINT "recommendation_fetch_cache_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "public"."resumes"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;