# ResumeEnhance Frontend Studio

Enterprise Resume Builder and ATS Tailoring Studio built with Next.js 16 (App Router), React 19, TypeScript and Tailwind CSS 4.

## Features
- **Interactive Resume Studio**: 11 structured sections with live A4 preview.
- **ATS Readiness Analysis**: Heuristic scoring formula evaluating metrics, structure, and keyword density.
- **JD Tailoring**: Paste or upload a Job Description (`.pdf`, `.txt`) to perform real-time keyword gap analysis.
- **9 Verified Templates**: Classic, Modern, Minimal, Executive, and ATS-optimized designs.
- **PDF Export**: Generate high-resolution, vector-accurate printable resumes.
- **MockMate AI**: AI mock interviews (technical, HR, STAR and coding) with a call-style room, live captions, a coding room, reports and a dashboard, under `/mockmate-ai`. The interview service is a separate backend (see below).

## Getting Started

You need Node 20.9 or newer (tested on 24). This app only shows screens; it talks to two backends through its own server:

| Path | Goes to | Default address | Override (read when `next dev` / `next build` starts) |
|------|---------|-----------------|---------|
| `/api/mockmate/*` | MockMate API (FastAPI, `AI_Mock-mate` repo) | `http://127.0.0.1:8000` | `MOCKMATE_API_URL` |
| `/api/*` | Parent API (`gethired-api` repo) | `http://127.0.0.1:4000` | `BACKEND_URL` |

The rules are in `next.config.mjs`; the MockMate rule is listed first so the general `/api` rule does not swallow it.

### 1. Install Dependencies
```bash
npm install
```

### 2. Start the backends
The pages load without them, but nothing works until both are running. Follow **"Run all three servers locally"** in the
`AI_Mock-mate` repo's README: it covers Postgres, the parent API, the MockMate API and the order to start them in.

### 3. Run the Development Server
```bash
npm run dev
```
Runs at `http://localhost:3000`. No `.env` is needed locally. `.env.example` lists optional keys only.

Register an account, then open `http://localhost:3000/mockmate-ai`. The interview room needs a camera and microphone, which
browsers allow on `http://localhost` or HTTPS.

### 4. Tests and Production Build
```bash
npm test          # vitest
npm run typecheck
npm run build     # output in .next/; start it with: npm run start
```
Set `NEXT_PUBLIC_MOCKMATE_ENABLED=false` to hide MockMate in deploys without the Python service.

Set `BACKEND_URL` and `MOCKMATE_API_URL` before `npm run build` if the backends are not on `127.0.0.1`, because the
proxy addresses are fixed at build time.

## MockMate code layout
- `src/app/mockmate-ai/` routes and screens (`_components/`)
- `src/lib/mockmate/` the interview logic, API client and tests
- Sign-in is this app's own: the client sends the access token as `Authorization: Bearer ...`, and MockMate checks it with the parent API.
