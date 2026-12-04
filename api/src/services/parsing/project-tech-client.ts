const BULLET_PREFIX = /^(?:[•●▪▫\-*]\s*)+/;

const STACK_LINE =
  /^(?:tech(?:nology)?\s+stack|technology\s+stack|tools(?:\s+used)?|built\s+with|stack)\s*[:\-–—]\s*(.+)$/i;

const TECHNOLOGIES_LINE = /^(?:technologies|technology)\s*[:\-–—]\s*(.+)$/i;

const TECH_TOKEN =
  /\b(?:javascript|typescript|postgresql|postgres(?:sql)?|mongodb|mysql|next\.?js|node\.?js|react(?:\.js)?|ag\s*grid|supabase|redis|bullmq|graphql|express(?:\.js)?|django|flask|fastapi|spring(?:\s*boot)?|aws|gcp|azure|docker|kubernetes|github|gitlab|vue(?:\.js)?|angular|nestjs|nest\.js|prisma|firebase|tailwind(?:\s*css)?|html5?|css3?|golang|php|laravel|rails|pandas|numpy|c\+\+|c#|java|kotlin|swift|scala|rust|sql|kafka|rabbitmq|elasticsearch|terraform|jenkins|nginx|linux|figma|redux|webpack|vite|sass|scss|jquery|bootstrap|socket\.?io|jwt|oauth|microservices|graphql|git|go)\b/i;

export type SeparatedProjectTech = {
  bullets: string[];
  technologies: string[];
  organization: string | null;
};

export function splitTechList(value: string): string[] {
  return value
    .split(/\s*(?:,|;|\+|\||\/)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function looksLikeTechList(value: string): boolean {
  const parts = splitTechList(value);
  if (parts.length === 0) return false;
  return parts.some((part) => TECH_TOKEN.test(part) || /\.js$/i.test(part));
}

function cleanLine(value: string): string {
  return String(value || "").replace(BULLET_PREFIX, "").trim();
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

/**
 * A Tech Stack line is the technology list. A Technologies line is the client
 * when a stack line is also present, or when the value itself is not a list of tools.
 */
export function separateProjectTechAndClient(input: {
  bullets?: string[];
  technologies?: string[];
  organization?: string | null;
}): SeparatedProjectTech {
  const kept: string[] = [];
  let stackRaw: string | null = null;
  let labeledTechnologies: string | null = null;

  for (const raw of input.bullets || []) {
    const text = cleanLine(raw);
    if (!text) continue;
    const stack = text.match(STACK_LINE);
    if (stack?.[1]) {
      stackRaw = stack[1].trim();
      continue;
    }
    const labeled = text.match(TECHNOLOGIES_LINE);
    if (labeled?.[1]) {
      labeledTechnologies = labeled[1].trim();
      continue;
    }
    const commaCount = (text.match(/,/g) || []).length;
    const unlabeledStack =
      !stackRaw &&
      commaCount >= 2 &&
      text.length < 220 &&
      !/[.!?]$/.test(text) &&
      looksLikeTechList(text) &&
      !/\b(platform|application|system|project|engine|detector|generator|manager|assistant)\b/i.test(text);
    if (unlabeledStack) {
      stackRaw = text;
      continue;
    }
    kept.push(text);
  }

  let technologies = (input.technologies || [])
    .map((item) => String(item || "").trim())
    .filter(Boolean);
  if (technologies.length === 1 && /[,;+|\/]/.test(technologies[0])) {
    technologies = splitTechList(technologies[0]);
  }

  let organization = input.organization?.trim() || null;
  const storedTechnologies = technologies;

  if (stackRaw) {
    technologies = splitTechList(stackRaw);
    if (!organization && storedTechnologies.length > 0 && !looksLikeTechList(storedTechnologies.join(", "))) {
      organization = storedTechnologies.join(", ");
    }
  }

  if (labeledTechnologies) {
    const labeledIsTools = looksLikeTechList(labeledTechnologies);
    if (stackRaw || !labeledIsTools) {
      organization = labeledTechnologies;
    } else if (!stackRaw) {
      technologies = splitTechList(labeledTechnologies);
    }
  }

  if (organization) {
    const clientKey = organization.toLowerCase();
    technologies = technologies.filter((item) => item.toLowerCase() !== clientKey);
  }

  return {
    bullets: kept,
    technologies: unique(technologies),
    organization,
  };
}

export function projectNarrativeLines(project: {
  responsibilities?: unknown;
  implementation_details?: unknown;
  original_description?: unknown;
  candidate_contribution?: unknown;
  description?: unknown;
  bulletPoints?: unknown;
  bullets?: unknown;
}): string[] {
  const lines: string[] = [];
  const push = (value: unknown) => {
    if (Array.isArray(value)) {
      for (const item of value) push(item);
      return;
    }
    if (typeof value !== "string" || !value.trim()) return;
    for (const line of value.split(/\n+|;\s+(?=[A-Z•])/)) {
      const text = line.trim();
      if (text) lines.push(text);
    }
  };
  push(project.responsibilities);
  push(project.bulletPoints);
  push(project.bullets);
  push(project.implementation_details);
  push(project.original_description);
  push(project.candidate_contribution);
  push(project.description);
  return lines;
}
