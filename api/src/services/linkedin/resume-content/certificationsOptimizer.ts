import { CertificationOptimizationResult, OptimizedCertificationItem } from "./types";
import { StructuredResumeData } from "./structured-resume-types";
import { callGeminiJson } from "./geminiClient";

export type CandidateDomain =
  | "SOFTWARE_DEV"
  | "DATA_AI"
  | "DEVOPS_CLOUD_CYBER"
  | "OPERATIONS_LOGISTICS"
  | "CUSTOMER_SUPPORT"
  | "PROJECT_PRODUCT"
  | "MARKETING_SALES"
  | "HR_TALENT"
  | "FINANCE_ACCOUNTING"
  | "GENERAL_BUSINESS";

export interface DomainDetectionResult {
  domain: CandidateDomain;
  description: string;
  isTechnical: boolean;
}

/**
 * Detects whether the candidate's background is technical or non-technical,
 * and identifies their specific industry domain (Operations, Customer Support,
 * HR, Finance, Marketing, Software Engineering, Cloud/DevOps, Data/AI, etc.).
 */
export const detectCandidateDomain = (
  role: string,
  skills: string[] = [],
  experienceRoles: string[] = []
): DomainDetectionResult => {
  const roleLower = role.toLowerCase();
  const textCorpus = [role, ...skills, ...experienceRoles].join(" ").toLowerCase();

  const domainConfigs: Array<{
    domain: CandidateDomain;
    description: string;
    isTechnical: boolean;
    patterns: RegExp[];
  }> = [
    {
      domain: "CUSTOMER_SUPPORT",
      description: "Customer Service, BPO & Client Support Operations",
      isTechnical: false,
      patterns: [
        /\bcustomer\s*(support|service|success|care|experience)\b/,
        /\b(call\s*center|bpo|helpdesk|service\s*desk|inbound|outbound|telecaller|ticket\s*resolution|client\s*support)\b/,
        /\b(zendesk|freshdesk|chat\s*support|voice\s*process|non-voice|telephony)\b/,
      ],
    },
    {
      domain: "OPERATIONS_LOGISTICS",
      description: "Operations, Supply Chain, Logistics & Quality Management",
      isTechnical: false,
      patterns: [
        /\b(operations|supply\s*chain|logistics|warehouse|procurement|inventory|dispatch|fleet|fulfillment)\b/,
        /\b(process\s*improvement|six\s*sigma|lean|dmaic|kaizen|operational\s*excellence|vendor\s*management)\b/,
        /\b(plant\s*manager|store\s*manager|operations\s*executive|operations\s*associate|facility\s*manager)\b/,
      ],
    },
    {
      domain: "HR_TALENT",
      description: "Human Resources, Recruitment & People Operations",
      isTechnical: false,
      patterns: [
        /\b(human\s*resources|hr\b|talent\s*acquisition|recruiter|recruitment|sourcing|staffing)\b/,
        /\b(employee\s*engagement|onboarding|payroll|performance\s*management|people\s*operations)\b/,
      ],
    },
    {
      domain: "FINANCE_ACCOUNTING",
      description: "Finance, Accounting, Audit & Banking",
      isTechnical: false,
      patterns: [
        /\b(finance|financial|accounting|accountant|accounts\s*payable|accounts\s*receivable|general\s*ledger)\b/,
        /\b(audit|auditing|taxation|tax|bookkeeping|bookkeeper|cpa|cfa|quickbooks|tally|payroll\s*accounting)\b/,
        /\b(investment\s*banking|wealth\s*management|equity\s*research|financial\s*analysis)\b/,
      ],
    },
    {
      domain: "MARKETING_SALES",
      description: "Marketing, Growth, Sales & Business Development",
      isTechnical: false,
      patterns: [
        /\b(marketing|digital\s*marketing|seo|sem|social\s*media|content\s*marketing|growth\s*hacker)\b/,
        /\b(sales|business\s*development|inside\s*sales|bdr|sdr|lead\s*generation|account\s*executive)\b/,
        /\b(google\s*ads|facebook\s*ads|email\s*marketing|brand\s*management)\b/,
      ],
    },
    {
      domain: "PROJECT_PRODUCT",
      description: "Project Management, Product Ownership & Agile Delivery",
      isTechnical: false,
      patterns: [
        /\b(project\s*manager|program\s*manager|scrum\s*master|agile\s*coach|pmo|product\s*manager)\b/,
        /\b(agile|scrum|sprint|jira|kanban|waterfall|product\s*owner|backlog|sdlc)\b/,
      ],
    },
    {
      domain: "DEVOPS_CLOUD_CYBER",
      description: "Cloud Architecture, DevOps & Cybersecurity",
      isTechnical: true,
      patterns: [
        /\b(devops|sre|site\s*reliability|cloud\s*engineer|cloud\s*architect|infrastructure)\b/,
        /\b(kubernetes|docker|terraform|ansible|ci\/cd|jenkins|aws|azure|gcp|helm)\b/,
        /\b(cybersecurity|security\s*engineer|soc\s*analyst|penetration\s*testing|infosec|network\s*security)\b/,
      ],
    },
    {
      domain: "DATA_AI",
      description: "Data Science, Machine Learning & Business Intelligence",
      isTechnical: true,
      patterns: [
        /\b(data\s*scientist|data\s*analyst|machine\s*learning|deep\s*learning|ai\s*engineer)\b/,
        /\b(bi\s*analyst|business\s*intelligence|data\s*engineer|data\s*pipeline|etl)\b/,
        /\b(tableau|power\s*bi|pandas|numpy|tensorflow|pytorch|scikit|computer\s*vision|nlp|llm)\b/,
      ],
    },
    {
      domain: "SOFTWARE_DEV",
      description: "Software Engineering, Web & Mobile Development",
      isTechnical: true,
      patterns: [
        /\b(software\s*engineer|full\s*stack|frontend|backend|web\s*developer|mobile\s*developer)\b/,
        /\b(react|angular|vue|node\.?js|javascript|typescript|python|java\b|c\+\+|golang|php|django|spring\s*boot)\b/,
        /\b(rest\s*api|graphql|sql|postgresql|mongodb|software\s*development)\b/,
      ],
    },
  ];

  // 1. Direct role match takes priority
  for (const cfg of domainConfigs) {
    for (const pat of cfg.patterns) {
      if (pat.test(roleLower)) {
        return { domain: cfg.domain, description: cfg.description, isTechnical: cfg.isTechnical };
      }
    }
  }

  // 2. Score across the candidate's complete profile text
  let bestConfig = domainConfigs[domainConfigs.length - 1]; // default software dev
  let maxScore = 0;

  for (const cfg of domainConfigs) {
    let score = 0;
    for (const pat of cfg.patterns) {
      const matches = textCorpus.match(new RegExp(pat.source, "gi"));
      if (matches) score += matches.length;
    }
    if (score > maxScore) {
      maxScore = score;
      bestConfig = cfg;
    }
  }

  if (maxScore > 0) {
    return { domain: bestConfig.domain, description: bestConfig.description, isTechnical: bestConfig.isTechnical };
  }

  // 3. Fallback heuristic for common non-technical titles
  const isLikelyNonTech = /\b(executive|associate|officer|assistant|clerk|coordinator|representative|agent|specialist)\b/i.test(roleLower);
  if (isLikelyNonTech) {
    return {
      domain: "OPERATIONS_LOGISTICS",
      description: "Operations & Business Administration",
      isTechnical: false,
    };
  }

  return {
    domain: "SOFTWARE_DEV",
    description: "Software Development & Technology",
    isTechnical: true,
  };
};

/**
 * Highly prestigious domain-specific fallback certifications
 */
const DOMAIN_FALLBACK_CERTIFICATIONS: Record<CandidateDomain, Array<{ name: string; reason: string }>> = {
  SOFTWARE_DEV: [
    {
      name: "AWS Certified Developer – Associate",
      reason: "Validates cloud-native application development, serverless deployment, and backend service integration.",
    },
    {
      name: "Meta Certified Front-End or Back-End Developer",
      reason: "Demonstrates production-ready software engineering principles, framework expertise, and coding standards.",
    },
    {
      name: "Oracle Certified Professional: Java SE / PostgreSQL Certified Associate",
      reason: "Validates deep language proficiency, system design, and database query optimization for scalable backends.",
    },
  ],
  DATA_AI: [
    {
      name: "Google Data Analytics Professional Certificate / Microsoft PL-300 (Power BI)",
      reason: "Validates exploratory data analysis, SQL querying, and high-impact business intelligence dashboarding.",
    },
    {
      name: "AWS Certified Data Analytics – Specialty / Databricks Certified Associate",
      reason: "Proves enterprise data engineering, distributed pipeline processing, and cloud warehouse architecture.",
    },
    {
      name: "DeepLearning.AI TensorFlow Developer / Azure AI Engineer Associate",
      reason: "Demonstrates applied machine learning model building, neural network training, and AI deployment.",
    },
  ],
  DEVOPS_CLOUD_CYBER: [
    {
      name: "AWS Certified Solutions Architect – Associate",
      reason: "Demonstrates cloud architectural design, high availability, security controls, and cost-effective scaling.",
    },
    {
      name: "Certified Kubernetes Administrator (CKA)",
      reason: "Validates hands-on container orchestration, microservice networking, and production cluster troubleshooting.",
    },
    {
      name: "CompTIA Security+ / Certified Ethical Hacker (CEH)",
      reason: "Proves network security fundamentals, threat analysis, access management, and organizational compliance.",
    },
  ],
  OPERATIONS_LOGISTICS: [
    {
      name: "Lean Six Sigma Green Belt (IASSC / ASQ)",
      reason: "Validates DMAIC process optimization, defect reduction, operational quality control, and data-driven workflow improvements.",
    },
    {
      name: "APICS Certified Supply Chain Professional (CSCP)",
      reason: "Demonstrates end-to-end supply chain mastery, logistics coordination, and operational vendor risk management.",
    },
    {
      name: "ITIL 4 Foundation in IT Service Management",
      reason: "Proves structured operational service delivery, incident triage, and cross-functional process alignment.",
    },
  ],
  CUSTOMER_SUPPORT: [
    {
      name: "Zendesk Support Certified Professional",
      reason: "Validates omni-channel customer service management, ticket routing workflows, SLA monitoring, and CSAT excellence.",
    },
    {
      name: "Salesforce Certified Administrator / Service Cloud Consultant",
      reason: "Industry benchmark for configuring CRM cases, automated response escalations, and customer success management.",
    },
    {
      name: "HubSpot Service Hub Certification",
      reason: "Demonstrates customer onboarding excellence, knowledge base optimization, and retention strategies.",
    },
  ],
  PROJECT_PRODUCT: [
    {
      name: "Project Management Professional (PMP) or PMI-CAPM",
      reason: "Globally recognized accreditation proving project planning, stakeholder communication, budget governance, and risk mitigation.",
    },
    {
      name: "Certified ScrumMaster (CSM - Scrum Alliance)",
      reason: "Demonstrates Agile and Scrum mastery, sprint ceremony facilitation, and cross-functional team delivery.",
    },
    {
      name: "Google Project Management Professional Certificate",
      reason: "Validates industry-standard project documentation, work breakdown structures, and change management methodologies.",
    },
  ],
  MARKETING_SALES: [
    {
      name: "Google Digital Marketing & E-commerce Professional Certificate",
      reason: "Validates search marketing, Google Ads campaign management, analytics tracking, and customer acquisition funnels.",
    },
    {
      name: "HubSpot Inbound Marketing & Content Strategy Certification",
      reason: "Recognized industry standard for inbound lead generation, content distribution, and pipeline conversion optimization.",
    },
    {
      name: "Meta Certified Digital Marketing Associate",
      reason: "Demonstrates paid social advertising expertise, audience targeting, ROAS optimization, and campaign analytics.",
    },
  ],
  HR_TALENT: [
    {
      name: "SHRM Certified Professional (SHRM-CP)",
      reason: "The gold standard credential demonstrating employee relations, talent acquisition strategy, and labor compliance.",
    },
    {
      name: "Professional in Human Resources (PHR - HRCI)",
      reason: "Validates technical and operational HR management, workforce planning, and organizational risk management.",
    },
    {
      name: "LinkedIn Certified Professional Recruiter",
      reason: "Proves mastery of talent sourcing workflows, recruiter pipeline management, and candidate outreach.",
    },
  ],
  FINANCE_ACCOUNTING: [
    {
      name: "Financial Modeling & Valuation Analyst (FMVA - CFI)",
      reason: "Validates practical financial modeling, DCF valuation, scenario planning, and corporate financial analysis.",
    },
    {
      name: "Certified Management Accountant (CMA) or CFA Level 1",
      reason: "Demonstrates strategic financial management, accounting controls, and investment decision-making rigor.",
    },
    {
      name: "Intuit QuickBooks / Xero Certified ProAdvisor",
      reason: "Proves practical bookkeeping, general ledger reconciliation, and automated financial reporting proficiency.",
    },
  ],
  GENERAL_BUSINESS: [
    {
      name: "Certified Business Analysis Professional (ECBA / CBAP - IIBA)",
      reason: "Validates requirements gathering, stakeholder analysis, and business process modeling.",
    },
    {
      name: "Lean Six Sigma Yellow / Green Belt",
      reason: "Demonstrates continuous improvement, root cause analysis, and organizational workflow efficiency.",
    },
    {
      name: "Microsoft Power BI Data Analyst (PL-300)",
      reason: "Validates executive reporting, business data visualization, and operational dashboard creation.",
    },
  ],
};

/**
 * Organizes earned certifications and suggests optional future certifications for career advancement.
 * Strictly tailors recommendations according to the candidate's domain (Technical vs Non-Technical).
 */
export const optimizeCertifications = async (
  structuredData: StructuredResumeData,
  targetRole?: string
): Promise<CertificationOptimizationResult> => {
  const role =
    targetRole ||
    structuredData.experience[0]?.role ||
    (structuredData.education[0]?.degree?.toLowerCase().includes("computer") ? "Software Engineer" : null) ||
    "Professional";

  const hasCertifications = structuredData.certifications && structuredData.certifications.length > 0;
  const topSkills = structuredData.skills.all.slice(0, 10).join(", ");
  const experienceRoles = structuredData.experience.map((e) => e.role);

  // Detect exact domain (Technical vs Non-Technical)
  const domainInfo = detectCandidateDomain(role, structuredData.skills.all, experienceRoles);

  const prompt = `
Verified candidate profile:
- Target Role / Career Goal: ${role}
- Candidate Domain: ${domainInfo.description} (${domainInfo.isTechnical ? "TECHNICAL BACKGROUND" : "NON-TECHNICAL BACKGROUND"})
- Verified Skills: ${topSkills || "Domain Specific Skills"}
- Earned Certifications Listed:
${hasCertifications ? JSON.stringify(structuredData.certifications, null, 2) : "None detected on resume"}

SITUATION:
${
  hasCertifications
    ? "Candidate has earned certifications on resume."
    : "Candidate does not currently have formal certifications listed on their resume."
}

TASK:
1. If candidate has earned certifications, normalize them (Name, Issuer, Date) and flag any missing credential IDs or URLs.
2. Based on their target role ("${role}"), specific industry domain ("${domainInfo.description}"), and verified skills (${topSkills || "industry capabilities"}), suggest 3 to 4 high-value FUTURE industry certifications that give their LinkedIn profile maximum recruiter search visibility.

CRITICAL DOMAIN RULES:
- Candidate Background Type: ${domainInfo.isTechnical ? "TECHNICAL" : "NON-TECHNICAL"}.
${
  domainInfo.isTechnical
    ? `- Since candidate is in a TECHNICAL domain (${domainInfo.description}), suggest premier technical credentials (e.g., AWS, GCP, Azure, Certified Kubernetes Administrator (CKA), Meta Certified Developer, Oracle Java SE, Docker).`
    : `- MANDATORY RULE: Since candidate is in a NON-TECHNICAL domain (${domainInfo.description}), you MUST ONLY suggest industry-recognized accreditations tailored specifically for this non-technical field (e.g., Lean Six Sigma Green Belt, PMP/CAPM, ITIL 4, Zendesk Support Certified, Salesforce Administrator, HubSpot Inbound/Service, SHRM-CP, or FMVA/CFA).
- STRICT NEGATIVE CONSTRAINT: NEVER suggest software engineering, coding, or cloud developer certifications (e.g. AWS Developer, Oracle Java, Meta Frontend Developer, Docker, CKA) to non-technical candidates!`
}
- All recommended certifications must strictly elevate the candidate for their target role ("${role}").
3. Clearly mark suggested certifications as FUTURE recommendations, NEVER as earned.
Strictly DO NOT invent fake credential IDs or URLs.

Return JSON in this schema:
{
  "earnedCertifications": [
    { "name": string, "issuer": string | null, "date": string | null, "credentialUrlPlaceholder": string }
  ],
  "missingFieldAlerts": string[],
  "suggestedFutureCertifications": [
    { "name": string, "reason": string }
  ]
}
`;

  const aiResult = await callGeminiJson<CertificationOptimizationResult>(prompt, {
    systemInstruction:
      "You are an executive career and certification advisor. Strictly separate earned credentials from recommended future credentials. Tailor certifications strictly to the candidate's exact domain: suggest technical certifications for technical roles, and domain-relevant professional certifications for non-technical roles.",
  });

  if (aiResult && aiResult.suggestedFutureCertifications && aiResult.suggestedFutureCertifications.length > 0) {
    return aiResult;
  }

  // Domain-Aware Fallback
  const earned: OptimizedCertificationItem[] = hasCertifications
    ? structuredData.certifications.map((c) => ({
        name: c.name,
        issuer: c.issuer,
        date: c.date,
        credentialUrlPlaceholder: "https://www.linkedin.com/help/linkedin/answer/a511270",
      }))
    : [];

  const missingAlerts: string[] = [];
  if (hasCertifications) {
    structuredData.certifications.forEach((c) => {
      if (!c.issuer) missingAlerts.push(`Missing issuing organization for "${c.name}".`);
      if (!c.date) missingAlerts.push(`Missing issue date for "${c.name}".`);
    });
  } else {
    missingAlerts.push("No certifications listed on resume. Adding 1-2 verified credentials significantly increases recruiter response rates on LinkedIn.");
  }

  const fallbackCerts = DOMAIN_FALLBACK_CERTIFICATIONS[domainInfo.domain] || DOMAIN_FALLBACK_CERTIFICATIONS.SOFTWARE_DEV;

  return {
    earnedCertifications: earned,
    missingFieldAlerts: missingAlerts,
    suggestedFutureCertifications: fallbackCerts,
  };
};
