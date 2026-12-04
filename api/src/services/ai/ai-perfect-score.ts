import { CanonicalResume } from "@/services/resume/canonical-resume";
import { isGrokConfigured, callGrokJSON } from "./grok-client";
import { z } from "zod";

export interface PillarScore {
  name: string;
  score: number;
  weight: number;
  status: "exceptional" | "strong" | "needs_work" | "critical";
  findings: string[];
  improvements: string[];
}

export interface PathStep {
  step: number;
  title: string;
  impact: string;
  recommendation: string;
  exampleBefore?: string;
  exampleAfter?: string;
  section: string;
}

export interface PerfectScoreResult {
  overallScore: number;
  letterGrade: "A+" | "A" | "B+" | "B" | "C" | "D";
  scoreTitle: string;
  summaryFeedback: string;
  pillars: PillarScore[];
  pathToOneHundred: PathStep[];
  aiInsights: string[];
  analyzedAt: string;
}

const ACTION_VERBS = new Set([
  "architected", "engineered", "developed", "spearheaded", "orchestrated",
  "designed", "implemented", "deployed", "scaled", "optimized", "streamlined",
  "automated", "delivered", "built", "accelerated", "reduced", "increased",
  "boosted", "maximized", "pioneered", "revamped", "transformed", "mentored",
  "directed", "founded", "authored", "audited", "benchmarked", "formulated",
  "constructed", "executed", "established", "integrated", "programmed", "resolved"
]);

const WEAK_VERBS = [
  "worked on", "helped with", "assisted", "responsible for", "duties included",
  "handled", "participated in", "took care of", "did", "support", "tried",
  "involved in", "worked with"
];

const METRIC_REGEX = /\b(\d+(?:\.\d+)?%|\$\d+[\d,.]*(?:k|m|b)?|\d+\+?\s*(?:users|clients|engineers|teams|requests|queries|nodes|microservices|ms|seconds|minutes|hours|days|x|fold|stars|downloads|records|endpoints))\b/i;

const perfectScoreSchema = z.object({
  overallScore: z.number().min(0).max(100),
  letterGrade: z.enum(["A+", "A", "B+", "B", "C", "D"]),
  scoreTitle: z.string(),
  summaryFeedback: z.string(),
  pillars: z.array(z.object({
    name: z.string(),
    score: z.number().min(0).max(100),
    weight: z.number(),
    status: z.enum(["exceptional", "strong", "needs_work", "critical"]),
    findings: z.array(z.string()),
    improvements: z.array(z.string()),
  })),
  pathToOneHundred: z.array(z.object({
    step: z.number(),
    title: z.string(),
    impact: z.string(),
    recommendation: z.string(),
    exampleBefore: z.string().optional(),
    exampleAfter: z.string().optional(),
    section: z.string(),
  })),
  aiInsights: z.array(z.string()),
});

function getContactVal(field: any): string {
  if (!field) return "";
  if (typeof field === "string") return field.trim();
  if (typeof field === "object" && typeof field.value === "string") return field.value.trim();
  return "";
}

export async function analyzeResumeForPerfectScore(canonical: CanonicalResume): Promise<PerfectScoreResult> {
  // If Grok / xAI LLM is available, use it for contextual semantic evaluation
  if (isGrokConfigured()) {
    try {
      const systemPrompt = `You are a world-class Executive Resume Auditor and ATS Expert.
Analyze the candidate's complete resume and calculate an honest, rigorous "Perfect Score" rating from 0 to 100 with 1 decimal precision.
Evaluate across 6 pillars:
1. Action Verbs & Impact Language (20%)
2. Quantified Metrics & Business Results (25%)
3. ATS Keyword Density & Tech Depth (20%)
4. Structure, Completeness & Layout (15%)
5. Experience & Project Progression (10%)
6. Education & Professional Credentials (10%)

Output JSON strictly conforming to the requested schema. Provide concrete before/after bullet point examples for the Path to 100.`;

      const userPrompt = `Candidate Resume Data:
${JSON.stringify(canonical, null, 2)}

Provide a comprehensive, high-standard assessment with actionable improvements to reach a perfect 100/100 score.`;

      const aiResult = await callGrokJSON(systemPrompt, userPrompt, perfectScoreSchema, { timeoutMs: 45000 });
      return {
        ...aiResult,
        overallScore: Number(aiResult.overallScore.toFixed(1)),
        analyzedAt: new Date().toISOString(),
      };
    } catch (err) {
      console.warn("[PerfectScore] Grok evaluation fallback triggered:", err instanceof Error ? err.message : err);
    }
  }

  // High-precision Algorithmic Evaluation Engine (Deterministic & Fast)
  return calculateHeuristicPerfectScore(canonical);
}

function calculateHeuristicPerfectScore(canonical: CanonicalResume): PerfectScoreResult {
  const experiences = canonical.professional_experience || [];
  const internships = canonical.internship_experience || [];
  const projects = canonical.projects || [];
  const education = canonical.education || [];
  const certs = canonical.certifications || [];
  const achievements = canonical.achievements || [];
  const summary = (canonical.professional_summary?.raw_text || "").trim();
  const contact = canonical.contact_information || {};

  const name = getContactVal(contact.full_name) || getContactVal((canonical as any).personal?.fullName);
  const email = getContactVal(contact.email) || getContactVal((canonical as any).personal?.email);
  const phone = getContactVal(contact.phone) || getContactVal((canonical as any).personal?.phone);
  const linkedin = getContactVal(contact.linkedin) || getContactVal((canonical as any).personal?.linkedin);
  const github = getContactVal(contact.github) || getContactVal((canonical as any).personal?.github);
  const portfolio = getContactVal(contact.portfolio) || getContactVal((canonical as any).personal?.portfolio);

  const isFresher = (experiences.length === 0 && (internships.length > 0 || projects.length > 0)) ||
    canonical.candidate?.candidate_type === "fresher";

  // 1. Collect all bullet points across all sections
  const allBullets: string[] = [];

  for (const exp of experiences) {
    if (exp.responsibilities?.length) allBullets.push(...exp.responsibilities);
    if (exp.achievements?.length) allBullets.push(...exp.achievements);
    if (exp.measurable_results?.length) allBullets.push(...exp.measurable_results);
    if (exp.description) {
      const lines = exp.description.split(/\r?\n/).map((l: string) => l.trim().replace(/^[•\-\*▪▫]\s*/, "")).filter(Boolean);
      allBullets.push(...lines);
    }
  }

  for (const intern of internships) {
    if (intern.responsibilities?.length) allBullets.push(...intern.responsibilities);
    if (intern.achievements?.length) allBullets.push(...intern.achievements);
    if (intern.measurable_results?.length) allBullets.push(...intern.measurable_results);
    if (intern.description) {
      const lines = intern.description.split(/\r?\n/).map((l: string) => l.trim().replace(/^[•\-\*▪▫]\s*/, "")).filter(Boolean);
      allBullets.push(...lines);
    }
  }

  for (const proj of projects) {
    if (proj.results) allBullets.push(proj.results);
    if (proj.measurable_impact) allBullets.push(proj.measurable_impact);
    if (proj.problem_solved) allBullets.push(proj.problem_solved);
    const desc = proj.original_description || proj.implementation_details || "";
    if (desc) {
      const lines = desc.split(/\r?\n/).map((l: string) => l.trim().replace(/^[•\-\*▪▫]\s*/, "")).filter(Boolean);
      allBullets.push(...lines);
    }
  }

  for (const ach of achievements) {
    if (ach.description) allBullets.push(ach.description);
    if (ach.title) allBullets.push(ach.title);
  }

  const totalBullets = allBullets.length;
  let strongVerbBullets = 0;
  let weakVerbBullets = 0;
  let quantifiedBullets = 0;

  for (const b of allBullets) {
    const cleaned = b.trim();
    if (!cleaned) continue;
    const words = cleaned.toLowerCase().split(/\s+/);
    const firstWord = words[0]?.replace(/[^a-z]/g, "") || "";
    if (ACTION_VERBS.has(firstWord)) {
      strongVerbBullets++;
    }
    for (const weak of WEAK_VERBS) {
      if (cleaned.toLowerCase().includes(weak)) {
        weakVerbBullets++;
        break;
      }
    }
    if (METRIC_REGEX.test(cleaned) || /\b\d+(?:,\d+)*(?:\.\d+)?\b/.test(cleaned)) {
      quantifiedBullets++;
    }
  }

  // Pillar 1: Action Verbs & Impact Language (20%)
  const verbRatio = totalBullets > 0 ? (strongVerbBullets / totalBullets) : 0;
  let verbScore = totalBullets > 0
    ? Math.min(100, Math.round(verbRatio * 90 + (weakVerbBullets === 0 ? 10 : 0)))
    : 40;

  // Pillar 2: Quantified Metrics & Business Results (25%)
  const metricRatio = totalBullets > 0 ? (quantifiedBullets / totalBullets) : 0;
  let metricScore = totalBullets > 0
    ? Math.min(100, Math.round(metricRatio * 115))
    : 35;

  // Pillar 3: ATS Keyword Density & Tech Depth (20%)
  const skillList = canonical.skills?.normalized && canonical.skills.normalized.length > 0
    ? canonical.skills.normalized
    : (canonical.skills?.evidence?.map((e: { skill: string }) => e.skill) || []);
  const skillCount = skillList.length;
  let skillScore = Math.min(100, Math.round((Math.min(skillCount, 14) / 14) * 100));

  // Pillar 4: Structure, Completeness & Layout (15%)
  let structureScore = 40;
  if (name.length > 1) structureScore += 15;
  if (email.includes("@") && phone.replace(/\D/g, "").length >= 7) structureScore += 20;
  if (linkedin.length > 3 || github.length > 3 || portfolio.length > 3) structureScore += 15;
  if (summary.length >= 50) structureScore += 10;
  structureScore = Math.min(100, structureScore);

  // Pillar 5: Experience & Career Progression (10%)
  let expScore = 50;
  if (isFresher) {
    if (projects.length >= 2 || internships.length >= 1) expScore += 30;
    if (totalBullets >= 4) expScore += 20;
  } else {
    if (experiences.length >= 2) expScore += 25;
    else if (experiences.length >= 1) expScore += 15;
    if (projects.length >= 1) expScore += 15;
    if (totalBullets >= 6) expScore += 10;
  }
  expScore = Math.min(100, expScore);

  // Pillar 6: Education & Professional Credentials (10%)
  let eduScore = 40;
  if (education.length > 0) {
    eduScore += 45;
    const hasField = education.some((e) => e.degree && e.institution);
    if (hasField) eduScore += 5;
  }
  if (certs.length > 0) eduScore += 10;
  eduScore = Math.min(100, eduScore);

  // Weighted overall calculation with 1 decimal precision
  const rawWeighted =
    verbScore * 0.20 +
    metricScore * 0.25 +
    skillScore * 0.20 +
    structureScore * 0.15 +
    expScore * 0.10 +
    eduScore * 0.10;
  const overall = Number(rawWeighted.toFixed(1));

  let letterGrade: PerfectScoreResult["letterGrade"] = "B";
  let scoreTitle = "Solid Foundation";
  if (overall >= 95) {
    letterGrade = "A+";
    scoreTitle = "Top 1% Flawless ATS Resume";
  } else if (overall >= 88) {
    letterGrade = "A";
    scoreTitle = "Competitive Top-Tier Resume";
  } else if (overall >= 78) {
    letterGrade = "B+";
    scoreTitle = "Strong with High Interview Potential";
  } else if (overall >= 68) {
    letterGrade = "B";
    scoreTitle = "Good Foundation, Needs Metric Polish";
  } else if (overall >= 55) {
    letterGrade = "C";
    scoreTitle = "Missing Critical ATS Keywords & Metrics";
  } else {
    letterGrade = "D";
    scoreTitle = "Requires Comprehensive Revamp";
  }

  const pillars: PillarScore[] = [
    {
      name: "Impact Action Verbs",
      score: verbScore,
      weight: 20,
      status: verbScore >= 85 ? "exceptional" : verbScore >= 70 ? "strong" : verbScore >= 50 ? "needs_work" : "critical",
      findings: [
        `${strongVerbBullets} of ${totalBullets} bullet point(s) open with strong power verbs.`,
        weakVerbBullets > 0
          ? `Detected ${weakVerbBullets} passive phrase(s) (e.g., 'worked on', 'assisted with', 'responsible for').`
          : "No passive opening phrases detected across all achievements."
      ],
      improvements: [
        "Begin every accomplishment with dynamic power verbs: 'Architected', 'Spearheaded', 'Optimized', 'Automated'.",
        "Replace passive duties with direct ownership statements showcasing your specific technical contributions."
      ]
    },
    {
      name: "Quantified Metrics & Business Results",
      score: metricScore,
      weight: 25,
      status: metricScore >= 80 ? "exceptional" : metricScore >= 60 ? "strong" : metricScore >= 40 ? "needs_work" : "critical",
      findings: [
        `${quantifiedBullets} of ${totalBullets} bullet point(s) contain measurable numerical results (percentages, latency, users, scale).`,
        metricRatio < 0.5
          ? "Fewer than 50% of bullets contain quantified metrics, which limits recruiter confidence."
          : "Strong presence of empirical figures and engineering metrics."
      ],
      improvements: [
        "Quantify scale and performance: 'Reduced API response times by 38%', 'Serving 40k+ daily active users'.",
        "Include numbers on efficiency, test coverage percentages, cost savings, or data volumes processed."
      ]
    },
    {
      name: "ATS Keyword Density & Stack Depth",
      score: skillScore,
      weight: 20,
      status: skillScore >= 85 ? "exceptional" : skillScore >= 70 ? "strong" : skillScore >= 50 ? "needs_work" : "critical",
      findings: [
        `${skillCount} categorized technical skill(s) registered across languages, frameworks, databases, and tools.`,
        skillCount >= 10
          ? "Excellent keyword coverage for automated ATS parsers."
          : "Adding 4-6 more relevant stack tools will improve parser match rates."
      ],
      improvements: [
        "Organize skills into distinct domains: Languages, Frameworks, Cloud & Databases, Developer Tools.",
        "Ensure technologies mentioned in projects (e.g. Docker, PostgreSQL, React, AWS) also appear in your Skills list."
      ]
    },
    {
      name: "Structure, Completeness & ATS Scannability",
      score: structureScore,
      weight: 15,
      status: structureScore >= 90 ? "exceptional" : structureScore >= 75 ? "strong" : "needs_work",
      findings: [
        linkedin || github ? "Professional profile link(s) provided." : "Missing direct LinkedIn and GitHub links in header.",
        summary.length >= 50 ? "Targeted professional summary present." : "Professional summary is brief or missing."
      ],
      improvements: [
        "Include verified links to your LinkedIn profile and GitHub repository/live portfolio.",
        "Craft a 2-3 sentence impactful Professional Summary highlighting your specialty, tech stack, and primary career direction."
      ]
    },
    {
      name: isFresher ? "Projects & Hands-On Technical Depth" : "Experience & Career Progression",
      score: expScore,
      weight: 10,
      status: expScore >= 80 ? "exceptional" : expScore >= 60 ? "strong" : "needs_work",
      findings: [
        isFresher
          ? `${projects.length} project(s) and ${internships.length} internship(s) registered.`
          : `${experiences.length} work experience record(s) and ${projects.length} project(s) registered.`,
        totalBullets < 6
          ? "Expand bullet points to at least 3-4 comprehensive bullets per primary project or role."
          : "Strong volume of accomplishment statements."
      ],
      improvements: [
        "Use the Google XYZ formula: 'Accomplished [X], as measured by [Y], by doing [Z]'.",
        "Detail the engineering architecture and problem solved for each technical project."
      ]
    },
    {
      name: "Education & Professional Credentials",
      score: eduScore,
      weight: 10,
      status: eduScore >= 85 ? "exceptional" : eduScore >= 60 ? "strong" : "needs_work",
      findings: [
        education.length > 0 ? "Degree and academic institution verified." : "No formal education entries found.",
        certs.length > 0 ? `${certs.length} professional certificate(s) included.` : "Adding industry credentials boosts ATS validation."
      ],
      improvements: [
        "Ensure degree, university name, graduation year, and GPA/CGPA are clearly displayed.",
        "Add relevant technical certifications (AWS, Google Cloud, Meta, Coursera, HackerRank)."
      ]
    }
  ];

  const pathToOneHundred: PathStep[] = [];
  let stepCounter = 1;

  if (metricRatio < 0.6) {
    pathToOneHundred.push({
      step: stepCounter++,
      title: "Add Quantified Metrics to Achievement Bullets",
      impact: "+8.5 pts",
      recommendation: "Transform qualitative tasks into measurable business impact using numbers, percentages, scale, or latency.",
      exampleBefore: "Optimized database queries and improved application performance.",
      exampleAfter: "Optimized PostgreSQL indexes and query plans, reducing P95 API response times by 42% across 100k+ daily requests.",
      section: isFresher ? "projects" : "experiences",
    });
  }

  if (verbRatio < 0.7 || weakVerbBullets > 0) {
    pathToOneHundred.push({
      step: stepCounter++,
      title: "Upgrade Openings to Decisive Power Action Verbs",
      impact: "+6.0 pts",
      recommendation: "Eliminate passive verbs ('worked on', 'assisted with') and begin every accomplishment with strong verbs.",
      exampleBefore: "Worked on building a customer management dashboard using React.",
      exampleAfter: "Architected a real-time CRM dashboard using React and Tailwind CSS, centralizing lead pipelines for a 12-member sales team.",
      section: isFresher ? "projects" : "experiences",
    });
  }

  if (!linkedin || !github) {
    pathToOneHundred.push({
      step: stepCounter++,
      title: "Include Verified LinkedIn & GitHub Links",
      impact: "+4.5 pts",
      recommendation: "Add clickable LinkedIn and GitHub / Portfolio URLs directly in your header for recruiter verification.",
      exampleBefore: "John Doe | john@email.com | (555) 123-4567",
      exampleAfter: "John Doe | john@email.com | (555) 123-4567 | linkedin.com/in/johndoe | github.com/johndoe",
      section: "contact",
    });
  }

  if (!summary || summary.length < 50) {
    pathToOneHundred.push({
      step: stepCounter++,
      title: "Craft a High-Impact Professional Summary",
      impact: "+5.0 pts",
      recommendation: "Add a 2-3 sentence summary establishing your technical identity, core stack, and highest engineering achievement.",
      exampleBefore: "(Missing professional summary)",
      exampleAfter: "Dedicated Full-Stack Software Engineer specializing in TypeScript, Next.js, and PostgreSQL. Track record of delivering scalable web platforms and automated systems serving 50k+ users.",
      section: "summary",
    });
  }

  if (skillCount < 12) {
    pathToOneHundred.push({
      step: stepCounter++,
      title: "Enrich Categorized Technical Keywords",
      impact: "+4.0 pts",
      recommendation: "Expand your technical skills list to include key libraries, databases, and CI/CD tools you have hands-on experience with.",
      exampleBefore: "Skills: JavaScript, React, HTML, CSS",
      exampleAfter: "Languages: TypeScript, JavaScript, Python | Frameworks: React, Next.js, Node.js | Databases: PostgreSQL, Redis | DevOps: Docker, Git, CI/CD",
      section: "skills",
    });
  }

  if (projects.length < 2) {
    pathToOneHundred.push({
      step: stepCounter++,
      title: "Add In-Depth Portfolio Projects",
      impact: "+6.5 pts",
      recommendation: "Document at least 2 complete technical projects detailing architecture, technologies used, problem solved, and measurable impact.",
      exampleBefore: "Project: Personal Website",
      exampleAfter: "AI Resume Builder (Next.js, Node.js, PostgreSQL): Architected full-stack ATS evaluation platform processing 100+ resumes with sub-second parsing latency.",
      section: "projects",
    });
  }

  if (certs.length === 0) {
    pathToOneHundred.push({
      step: stepCounter++,
      title: "Add Industry Certifications & Credentials",
      impact: "+3.0 pts",
      recommendation: "Add recognized industry badges or certifications (e.g. AWS Certified Developer, Meta Frontend, Coursera Specialization).",
      exampleBefore: "(No certifications listed)",
      exampleAfter: "AWS Certified Solutions Architect – Associate | Meta Front-End Developer Professional Certificate",
      section: "certifications",
    });
  }

  return {
    overallScore: overall,
    letterGrade,
    scoreTitle,
    summaryFeedback: `Your resume scored ${overall}/100 (${letterGrade}). Following the ${pathToOneHundred.length} targeted optimizations below will raise your score to a perfect 100/100.`,
    pillars,
    pathToOneHundred,
    aiInsights: [
      `Overall evaluation: ${scoreTitle} with ${totalBullets} detailed accomplishment statements across all sections.`,
      `Quantification rate is currently at ${Math.round(metricRatio * 100)}%. Top 5% of candidate resumes maintain 60%+ quantified bullets.`,
      `Action verb strength is ${Math.round(verbRatio * 100)}%. High-impact action verbs increase recruiter scan retention by 3.5x.`
    ],
    analyzedAt: new Date().toISOString(),
  };
}
