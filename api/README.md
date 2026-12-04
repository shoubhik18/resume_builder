# Resume Builder API

Express API for accounts, resumes, ATS scoring, resume embeddings, and LinkedIn optimization.

## Stack

Node.js, Express, Drizzle ORM, Zod, JWT, Postgres with pgvector.

## Run

```bash
cp .env.example .env
npm install
npm run dev
```

`npm run build` writes `dist/server.js`. `npm run start` runs that file. `npm run dev` runs TypeScript directly and reloads on save.

The API listens on port 4000. On startup it connects to `DATABASE_URL` and creates any missing tables and columns from `src/db/schema.ts` when not in production. If Postgres has pgvector, the API also enables it and applies job-suggestion migrations (`job_suggestor` schema). Without pgvector, job suggestions and resume similarity stay off and the rest of the API still starts.

Set `JWT_SECRET` before deploying. Authentication uses Bearer tokens in `Authorization` headers.

## LinkedIn module

All routes live under `/api/linkedin` and require authentication.

| Endpoint | Purpose |
|----------|---------|
| `POST /api/linkedin/resumes/:resumeId/optimization` | Generate copy-ready LinkedIn sections from a Get Hired resume |
| `GET /api/linkedin/resumes/:resumeId/optimization` | Read cached optimization |
| `POST /api/linkedin/scrape` | Scrape a profile URL (Apify) and score |
| `POST /api/linkedin/profiles/:id/score` | Re-score a stored profile |

Set `APIFY_API_TOKEN`, and `OPENROUTER_API_KEY` or `GEMINI_API_KEY` for AI features.

## Matched Jobs (India-first)

**Primary path (production):** After a resume's experience level is confirmed, `GET /api/jobs/recommendations/:resumeId` builds India search queries from the resume, fetches listings from **JSearch** (`country=in`) and/or **Adzuna India**, caches them in `job_suggestor.ingested_jobs`, and ranks by **skill overlap** (no Ollama required).

| Env var | Purpose |
| --- | --- |
| `JSEARCH_API_KEY` | RapidAPI JSearch (Google for Jobs index: LinkedIn, Indeed IN, etc.) |
| `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` | Official Adzuna India search ([commercial licence](https://developer.adzuna.com/docs/terms_of_service) required for a paid product) |
| `JOB_INGESTION_ENABLED` | `true` (default); set `false` to fall back to legacy scraped jobs only |
| `JOB_CACHE_TTL_MINUTES` | Cache window per resume query plan (default 60) |
| `JOB_INGESTION_MAX_PER_HOUR` | Live fetches per user per hour (default 4) |
| `APIFY_API_TOKEN` | Optional: `npm run jobs:sync-india` for Foundit / Shine / Instahyre / Internshala |

**Legal / attribution:** Apply links open the employer or job board site (not Get Hired). When displaying Adzuna-sourced rows in production, follow [Adzuna attribution rules](https://developer.adzuna.com/docs/terms_of_service). JSearch data may only be used inside your application, not resold as a standalone API.

**Optional legacy pipeline:** Google Careers scraper + Ollama embeddings (`npm run jobs:scraper`, `jobs:worker`) still exists for non-India inventory; Matched Jobs uses it only when `JOB_INGESTION_ENABLED=false` or no aggregator keys are set.

## Local setup

```bash
docker run -d --name gethired-pg -e POSTGRES_PASSWORD=postgres -p 5433:5432 pgvector/pgvector:pg16
docker exec gethired-pg psql -U postgres -c "CREATE DATABASE gethired"
```

Optional: Redis (`docker run -d -p 6379:6379 redis:7`) for the job worker.

Set `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/gethired`, `API_PORT=4000`, `FRONTEND_URL=http://localhost:3000`, `GEMINI_API_KEY`, and `REDIS_URL` in `.env`. Resume and job embeddings use Gemini. The web app (`gethired-web`) proxies `/api/*` to this server.

## Production migrations

In production, run `npm run db:migrate` before `npm start`. Generate migrations with `npm run db:generate`.

## MockMate

MockMate validates users via `GET /api/auth/session` with this API's access token. See the MockMate README for local multi-service setup.