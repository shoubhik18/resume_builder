/**
 * Smart Keyword Extraction and Normalization Service
 * Handles synonyms, abbreviations, and categorization of skills
 */

// Synonym mappings for common technical terms
const TECHNICAL_SYNONYMS: Record<string, string[]> = {
  javascript: ["js", "javascript", "ecmascript"],
  typescript: ["ts", "typescript"],
  python: ["python", "py", "python3"],
  "rest api": ["rest", "restful", "rest api", "restful api", "rest apis", "restful apis"],
  postgresql: ["postgres", "postgresql", "postgresql database", "psql"],
  mysql: ["mysql", "my sql"],
  mongodb: ["mongo", "mongodb", "mongo db"],
  "machine learning": ["ml", "machine learning"],
  "natural language processing": ["nlp", "natural language processing"],
  "artificial intelligence": ["ai", "artificial intelligence"],
  react: ["react", "reactjs", "react.js"],
  angular: ["angular", "angularjs", "angular.js"],
  vue: ["vue", "vuejs", "vue.js"],
  node: ["node", "nodejs", "node.js"],
  express: ["express", "expressjs", "express.js"],
  docker: ["docker", "containerization"],
  kubernetes: ["k8s", "kubernetes"],
  aws: ["aws", "amazon web services"],
  azure: ["azure", "microsoft azure"],
  gcp: ["gcp", "google cloud", "google cloud platform"],
  github: ["github", "git hub"],
  gitlab: ["gitlab", "git lab"],
  sql: ["sql", "structured query language"],
  nosql: ["nosql", "no sql", "no-sql"],
  html: ["html", "html5"],
  css: ["css", "css3"],
  "c++": ["c++", "cpp"],
  "c#": ["c#", "csharp", "c sharp"],
  ".net": [".net", "dotnet", "dot net"],
  java: ["java"],
  spring: ["spring", "spring boot", "springboot"],
  django: ["django"],
  flask: ["flask"],
  fastapi: ["fastapi", "fast api"],
  graphql: ["graphql", "graph ql"],
  redis: ["redis"],
  elasticsearch: ["elasticsearch", "elastic search"],
  jenkins: ["jenkins"],
  ci: ["ci", "continuous integration", "ci/cd"],
  cd: ["cd", "continuous deployment", "continuous delivery"],
  agile: ["agile", "scrum"],
  tdd: ["tdd", "test driven development", "test-driven development"],
  oop: ["oop", "object oriented programming", "object-oriented programming"],
  "api design": ["api design", "rest api design", "api architecture", "api development"],
  "database management": ["database management", "database design", "database administration", "rdbms", "database systems"],
  "software engineering": ["software engineering", "software development lifecycle", "sdlc", "system architecture"],
  "testing frameworks": ["testing frameworks", "unit testing", "integration testing", "e2e testing", "automated testing", "jest", "cypress"],
};

// Common soft skills
const SOFT_SKILLS = [
  "communication",
  "leadership",
  "teamwork",
  "problem solving",
  "critical thinking",
  "adaptability",
  "time management",
  "collaboration",
  "creativity",
  "work ethic",
  "attention to detail",
  "interpersonal",
  "analytical",
  "decision making",
  "conflict resolution",
  "emotional intelligence",
  "presentation",
  "negotiation",
  "mentoring",
  "coaching",
];

// Common tools and platforms
const TOOLS = [
  "git",
  "github",
  "gitlab",
  "bitbucket",
  "jira",
  "confluence",
  "slack",
  "teams",
  "trello",
  "asana",
  "postman",
  "insomnia",
  "vs code",
  "visual studio",
  "intellij",
  "eclipse",
  "figma",
  "sketch",
  "adobe xd",
  "photoshop",
  "illustrator",
];

export type SkillCategory = "technical" | "soft" | "tools" | "certifications" | "other";

export type CategorizedSkill = {
  original: string;
  normalized: string;
  category: SkillCategory;
  aliases: string[];
};

const SENTENCE_STOP_PATTERNS = [
  /\bwe are looking for\b/i,
  /\bjoin our\b/i,
  /\bideal candidate\b/i,
  /\bresponsible for\b/i,
  /\bresponsibilities\b/i,
  /\bminimum requirements\b/i,
  /\byears of experience\b/i,
  /\bequal opportunity\b/i,
  /\bcompetitive salary\b/i,
  /\bwho can\b/i,
  /\bmust be able to\b/i,
  /\bwork closely with\b/i,
];

/**
 * Clean a skill string from punctuation and stop words
 */
export function cleanSkillTerm(raw: string): string {
  let term = raw.toLowerCase().trim();
  // Strip bullet markers or leading numbering like 1., a), -, *, •
  term = term.replace(/^[\d\.\-\*•·\(\)\[\]]+\s*/, "");
  // Strip trailing punctuation
  term = term.replace(/[.,:;!?]+$/g, "").trim();
  // Strip leading punctuation
  term = term.replace(/^[.,:;!?\-_#@]+/g, "").trim();
  // Strip common leading prepositions, conjunctions, filler words
  term = term.replace(/^(and|or|with|in|for|the|to|a|an|as|by|at|of|such as|including|experience in|experience with|knowledge of|proficiency in|proficient in|familiarity with|familiar with|expertise in|skills in|understanding of|ability to|hands-on with|strong|solid|basic|advanced|good)\s+/gi, "").trim();
  // Clean trailing punctuation again
  term = term.replace(/[.,:;!?]+$/g, "").trim();
  return term;
}

/**
 * Normalize a skill term to its canonical form
 */
export function normalizeSkill(skill: string): string {
  const cleaned = cleanSkillTerm(skill);
  
  // Check technical synonyms
  for (const [canonical, synonyms] of Object.entries(TECHNICAL_SYNONYMS)) {
    if (synonyms.some(syn => cleaned === syn || cleaned === syn.toLowerCase())) {
      return canonical;
    }
  }

  // Secondary check: partial match if term contains a canonical synonym word
  for (const [canonical, synonyms] of Object.entries(TECHNICAL_SYNONYMS)) {
    if (synonyms.some(syn => cleaned === syn || (cleaned.length < 30 && cleaned.split(/\s+/).length <= 3 && cleaned.includes(syn)))) {
      return canonical;
    }
  }
  
  return cleaned;
}

/**
 * Categorize a skill into technical, soft, tools, or other
 */
export function categorizeSkill(skill: string): SkillCategory {
  const normalized = normalizeSkill(skill);
  const wordCount = normalized.split(/\s+/).length;
  
  // Reject long sentence fragments
  if (wordCount > 4) {
    return "other";
  }

  // Check if it's a soft skill
  if (SOFT_SKILLS.some(soft => normalized === soft.toLowerCase() || (wordCount <= 3 && normalized.includes(soft.toLowerCase())))) {
    return "soft";
  }
  
  // Check if it's a tool
  if (TOOLS.some(tool => normalized === tool.toLowerCase() || (wordCount <= 3 && normalized.includes(tool.toLowerCase())))) {
    return "tools";
  }
  
  // Check if it's an explicit technical skill
  if (Object.keys(TECHNICAL_SYNONYMS).includes(normalized)) {
    return "technical";
  }
  
  // Check for certification keywords
  if (
    normalized.includes("certified") ||
    normalized.includes("certification") ||
    normalized.includes("certificate")
  ) {
    return "certifications";
  }
  
  // Default to technical only if it's concise (<= 3 words) and matches known tech tokens
  // Do NOT match generic words like "engineer" or "developer" which are roles, not skills
  if (wordCount <= 3) {
    if (
      normalized.includes("programming") ||
      normalized.includes("framework") ||
      normalized.includes("library") ||
      normalized.includes("database") ||
      normalized.includes("api") ||
      normalized.includes("language") ||
      normalized.includes("frontend") ||
      normalized.includes("backend") ||
      normalized.includes("fullstack") ||
      normalized.includes("architecture")
    ) {
      return "technical";
    }
  }
  
  return "other";
}

/**
 * Extract and categorize keywords from text
 */
export function extractKeywords(text: string): CategorizedSkill[] {
  const results: CategorizedSkill[] = [];
  const seen = new Set<string>();
  
  // Split by common delimiters (commas, semicolons, pipes, newlines, bullets)
  const segments = text
    .split(/[,;|\n•·]/g)
    .map(w => cleanSkillTerm(w))
    .filter(w => w.length >= 2);
  
  for (const rawSegment of segments) {
    // If segment is a full sentence or too long, check if it contains any known technical/soft/tool skills instead of taking the whole sentence
    const wordCount = rawSegment.split(/\s+/).length;
    const isStopSentence = SENTENCE_STOP_PATTERNS.some(pat => pat.test(rawSegment));

    if (wordCount > 4 || isStopSentence) {
      // Scan for known canonical technical skills or tools inside the sentence
      for (const [canonical, synonyms] of Object.entries(TECHNICAL_SYNONYMS)) {
        for (const syn of synonyms) {
          const re = new RegExp(`\\b${syn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
          if (re.test(rawSegment)) {
            if (!seen.has(canonical)) {
              seen.add(canonical);
              results.push({
                original: syn,
                normalized: canonical,
                category: "technical",
                aliases: synonyms,
              });
            }
          }
        }
      }

      for (const tool of TOOLS) {
        const re = new RegExp(`\\b${tool}\\b`, "i");
        if (re.test(rawSegment)) {
          if (!seen.has(tool)) {
            seen.add(tool);
            results.push({
              original: tool,
              normalized: tool,
              category: "tools",
              aliases: [tool],
            });
          }
        }
      }

      for (const soft of SOFT_SKILLS) {
        const re = new RegExp(`\\b${soft}\\b`, "i");
        if (re.test(rawSegment)) {
          if (!seen.has(soft)) {
            seen.add(soft);
            results.push({
              original: soft,
              normalized: soft,
              category: "soft",
              aliases: [soft],
            });
          }
        }
      }

      continue;
    }

    const normalized = normalizeSkill(rawSegment);
    if (!normalized || normalized.length < 2) continue;
    if (seen.has(normalized)) continue;
    
    const category = categorizeSkill(rawSegment);
    if (category === "other" && wordCount > 3) continue;

    seen.add(normalized);
    
    // Get all aliases for this skill
    const aliases: string[] = [];
    for (const [canonical, synonyms] of Object.entries(TECHNICAL_SYNONYMS)) {
      if (canonical === normalized) {
        aliases.push(...synonyms);
        break;
      }
    }
    
    results.push({
      original: rawSegment,
      normalized,
      category,
      aliases: aliases.length > 0 ? aliases : [normalized],
    });
  }
  
  return results;
}

// SQL & Database dialect constants for subsumption matching
const SQL_DIALECTS = new Set([
  "sql", "mysql", "postgresql", "postgres", "psql", "sqlite", "sqlite3", "mariadb",
  "oracle", "oracle db", "oracle database", "mssql", "ms sql", "ms sql server", "sql server",
  "microsoft sql server", "plsql", "pl/sql", "pl sql", "tsql", "t-sql", "t sql",
  "cockroachdb", "rdbms", "relational database", "relational databases", "structured query language"
]);

const NOSQL_DIALECTS = new Set([
  "nosql", "no sql", "no-sql", "mongodb", "mongo", "cassandra", "dynamodb",
  "couchdb", "redis", "neo4j", "document database", "non-relational database"
]);

const DBMS_SYNONYMS = new Set([
  "dbms", "rdbms", "database", "databases", "database management", "database management systems"
]);

function isSqlRequirement(skill: string): boolean {
  const norm = (skill || "").trim().toLowerCase();
  return (
    norm === "sql" || norm === "rdbms" || norm === "relational database" ||
    norm === "relational databases" || norm === "structured query language" ||
    norm === "database" || norm === "databases" || norm === "dbms"
  );
}

/**
 * Match two skills considering synonyms and technological subsumption
 */
export function skillsMatch(skill1: string, skill2: string): boolean {
  if (!skill1 || !skill2) return false;

  const norm1 = normalizeSkill(skill1).toLowerCase().trim();
  const norm2 = normalizeSkill(skill2).toLowerCase().trim();
  
  // Direct match
  if (norm1 === norm2) return true;

  // Strict disallowals for distinct technologies
  if ((norm1 === "java" && norm2.includes("javascript")) || (norm2 === "java" && norm1.includes("javascript"))) return false;
  if ((norm1 === "react" && norm2 === "react-native") || (norm2 === "react" && norm1 === "react-native")) return false;
  if ((norm1.includes("aws") && norm2.includes("azure")) || (norm2.includes("aws") && norm1.includes("azure"))) return false;
  if ((norm1.includes("mysql") && norm2.includes("mongodb")) || (norm2.includes("mysql") && norm1.includes("mongodb"))) return false;
  if ((norm1 === "c" && (norm2 === "c++" || norm2 === "c#")) || (norm2 === "c" && (norm1 === "c++" || norm1 === "c#"))) return false;
  if ((norm1 === "c++" && norm2 === "c#") || (norm2 === "c++" && norm1 === "c#")) return false;
  if (((norm1 === "sql" || SQL_DIALECTS.has(norm1)) && (norm2 === "nosql" || norm2 === "no sql" || norm2 === "mongodb")) ||
      ((norm2 === "sql" || SQL_DIALECTS.has(norm2)) && (norm1 === "nosql" || norm1 === "no sql" || norm1 === "mongodb"))) return false;

  // SQL Subsumption (e.g. MySQL matches SQL requirement)
  if (isSqlRequirement(norm1) && (SQL_DIALECTS.has(norm2) || norm2.includes("sql") || norm2.includes("mysql") || norm2.includes("postgres"))) return true;
  if (isSqlRequirement(norm2) && (SQL_DIALECTS.has(norm1) || norm1.includes("sql") || norm1.includes("mysql") || norm1.includes("postgres"))) return true;

  // NoSQL Subsumption
  if ((norm1 === "nosql" || norm1 === "no sql" || norm1 === "no-sql") && NOSQL_DIALECTS.has(norm2)) return true;
  if ((norm2 === "nosql" || norm2 === "no sql" || norm2 === "no-sql") && NOSQL_DIALECTS.has(norm1)) return true;

  // Database General
  if (DBMS_SYNONYMS.has(norm1) && (SQL_DIALECTS.has(norm2) || NOSQL_DIALECTS.has(norm2))) return true;
  if (DBMS_SYNONYMS.has(norm2) && (SQL_DIALECTS.has(norm1) || NOSQL_DIALECTS.has(norm1))) return true;
  
  // Check if they share the same canonical form
  for (const synonyms of Object.values(TECHNICAL_SYNONYMS)) {
    const hasSkill1 = synonyms.some(syn => norm1 === syn || norm1.includes(syn) || syn.includes(norm1));
    const hasSkill2 = synonyms.some(syn => norm2 === syn || norm2.includes(syn) || syn.includes(norm2));
    
    if (hasSkill1 && hasSkill2) return true;
  }
  
  // Fuzzy match: check if one contains the other (for multi-word terms)
  if (norm1.length > 4 && norm2.length > 4) {
    if (norm1.includes(norm2) || norm2.includes(norm1)) return true;
  }
  
  return false;
}

/**
 * Calculate similarity score between two skill sets (0-100)
 */
export function calculateSkillSimilarity(
  resumeSkills: string[],
  requiredSkills: string[]
): number {
  if (requiredSkills.length === 0) return 100;
  
  let matches = 0;
  
  for (const required of requiredSkills) {
    for (const resume of resumeSkills) {
      if (skillsMatch(required, resume)) {
        matches++;
        break;
      }
    }
  }
  
  return Math.round((matches / requiredSkills.length) * 100);
}

/**
 * Find matching and missing skills between resume and JD
 */
export function matchSkills(
  resumeSkills: string[],
  requiredSkills: string[]
): { matching: string[]; missing: string[] } {
  const matching: string[] = [];
  const missing: string[] = [];
  
  for (const required of requiredSkills) {
    let found = false;
    
    for (const resume of resumeSkills) {
      if (skillsMatch(required, resume)) {
        matching.push(required);
        found = true;
        break;
      }
    }
    
    if (!found) {
      missing.push(required);
    }
  }
  
  return { matching, missing };
}

/**
 * Extract skills from resume data
 */
export function extractResumeSkills(resumeData: {
  skills: Array<{ name: string }>;
  experiences: Array<{ description?: string | null }>;
  projects: Array<{ description?: string | null; technologies?: string | null }>;
  summary?: string | null;
}): CategorizedSkill[] {
  const allText: string[] = [];
  
  // Add explicit skills
  allText.push(...resumeData.skills.map(s => s.name));
  
  // Extract from experience descriptions
  for (const exp of resumeData.experiences) {
    if (exp.description) {
      allText.push(exp.description);
    }
  }
  
  // Extract from project descriptions and technologies
  for (const proj of resumeData.projects) {
    if (proj.description) allText.push(proj.description);
    if (proj.technologies) allText.push(proj.technologies);
  }
  
  // Extract from summary
  if (resumeData.summary) {
    allText.push(resumeData.summary);
  }
  
  return extractKeywords(allText.join(" "));
}
