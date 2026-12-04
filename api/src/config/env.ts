import { existsSync } from "fs";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

function findBackendRoot(): string {
  const starts = [process.cwd(), path.dirname(fileURLToPath(import.meta.url))];
  for (const start of starts) {
    let dir = start;
    for (let depth = 0; depth < 4; depth += 1) {
      if (existsSync(path.join(dir, "package.json")) && existsSync(path.join(dir, "src"))) {
        return dir;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return process.cwd();
}

const backendRoot = findBackendRoot();
dotenv.config({ path: path.join(backendRoot, ".env") });

const nodeEnv = process.env.NODE_ENV ?? "development";

function requireInProd(name: string, value: string | undefined): string {
  const val = value?.trim();
  if (val) return val;
  if (nodeEnv === "production") {
    throw new Error(`${name} is required in production. Set it in the environment.`);
  }
  return "";
}

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;
  if (nodeEnv === "production") {
    throw new Error("JWT_SECRET is required in production. Set it in backend/.env.");
  }
  if (nodeEnv !== "test") {
    console.warn("JWT_SECRET is not set. Using a development-only secret. Set JWT_SECRET in backend/.env.");
  }
  return "dev-only-change-me";
}

export const env = {
  nodeEnv,
  port: Number(process.env.API_PORT ?? 4000),
  databaseUrl: requireInProd("DATABASE_URL", process.env.DATABASE_URL) || "postgres://127.0.0.1:5432/resume_builder",
  jwtSecret: jwtSecret(),
  frontendUrl: requireInProd("FRONTEND_URL", process.env.FRONTEND_URL) || "http://localhost:3000",
  uploadDir: process.env.UPLOAD_DIR ?? "uploads",
  embeddingApiKey: process.env.EMBEDDING_API_KEY?.trim() || "",
  embeddingBaseUrl: (process.env.EMBEDDING_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/+$/, ""),
  embeddingModel: process.env.EMBEDDING_MODEL?.trim() || "text-embedding-3-small",
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || process.env.AI_PROVIDER_API_KEY?.trim() || "",
  groqApiKey: process.env.GROQ_API_KEY?.trim() || "",
  groqModel: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
  geminiModel: process.env.GEMINI_MODEL?.trim() || "",
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() || "",
  openaiModel: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
  aiProvider: process.env.AI_PROVIDER?.trim() || "auto",
  aiMaxToolSteps: Number(process.env.AI_MAX_TOOL_STEPS ?? 6),
  // Job-processing queue. The API server does not use Redis; the worker and job scripts do.
  redisUrl: process.env.REDIS_URL?.trim() || "redis://localhost:6379",
  adzunaAppId: process.env.ADZUNA_APP_ID?.trim() || "",
  adzunaAppKey: process.env.ADZUNA_APP_KEY?.trim() || "",
  jsearchApiKey: process.env.JSEARCH_API_KEY?.trim() || "",
  serpapiApiKey: process.env.SERPAPI_API_KEY?.trim() || "",
  jobIngestionEnabled: process.env.JOB_INGESTION_ENABLED !== "false",
  jobCacheTtlMinutes: Number(process.env.JOB_CACHE_TTL_MINUTES ?? 60),
  jobIngestionMaxPerHour: Number(process.env.JOB_INGESTION_MAX_PER_HOUR ?? 4),
  jobMinMatchedSkills: Math.max(0, Number(process.env.JOB_MIN_MATCHED_SKILLS ?? 0)),
  s3Bucket: process.env.S3_BUCKET?.trim() || "",
  s3Region: process.env.S3_REGION?.trim() || "",
  awsAccessKeyId: process.env.AWS_ACCESS_KEY_ID?.trim() || "",
  awsSecretAccessKey: process.env.AWS_SECRET_ACCESS_KEY?.trim() || "",
  apifyApiToken: process.env.APIFY_API_TOKEN?.trim() || "",
  openrouterApiKey: process.env.OPENROUTER_API_KEY?.trim() || "",
  openrouterModel: process.env.OPENROUTER_MODEL?.trim() || "google/gemini-2.0-flash-001",
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000),
  rateLimitGeneralMax: Number(process.env.RATE_LIMIT_GENERAL_MAX ?? 100),
  rateLimitAuthWindowMs: Number(process.env.RATE_LIMIT_AUTH_WINDOW_MS ?? 15 * 60_000),
  rateLimitAuthMax: Number(process.env.RATE_LIMIT_AUTH_MAX ?? 10),
  resumeParserV2: resumeParserV2Mode(process.env.RESUME_PARSER_V2),
  resumeLocalConfidence: Number(process.env.RESUME_LOCAL_CONFIDENCE ?? 0.8),
  resumeParserAiReview: !/^(false|off|0)$/i.test(process.env.RESUME_PARSER_AI_REVIEW?.trim() ?? "true"),
  resumeDataGuard: resumeDataGuardMode(process.env.RESUME_DATA_GUARD),
  atsScoringVersion: atsScoringVersionNumber(process.env.ATS_SCORING_VERSION),
};

function resumeDataGuardMode(value: string | undefined): "off" | "log" | "enforce" {
  const mode = value?.trim().toLowerCase();
  if (mode === "enforce") return "enforce";
  if (mode === "off") return "off";
  return nodeEnv === "test" ? "off" : "log";
}

function atsScoringVersionNumber(value: string | undefined): 1 | 2 {
  const n = Number(value?.trim() || "2");
  return n >= 2 ? 2 : 1;
}

function resumeParserV2Mode(value: string | undefined): "off" | "shadow" | "on" {
  const mode = value?.trim().toLowerCase();
  if (mode === "true" || mode === "on" || mode === "1") return "on";
  if (mode === "shadow") return "shadow";
  return "off";
}
