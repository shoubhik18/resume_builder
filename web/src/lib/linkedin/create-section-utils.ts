export const CANONICAL_SKILL_ALIASES: Record<string, string> = {
  react: 'React.js',
  'react.js': 'React.js',
  reactjs: 'React.js',
  node: 'Node.js',
  'node.js': 'Node.js',
  nodejs: 'Node.js',
  express: 'Express.js',
  'express.js': 'Express.js',
  'next.js': 'Next.js',
  nextjs: 'Next.js',
  vue: 'Vue.js',
  'vue.js': 'Vue.js',
  nuxt: 'Nuxt.js',
  'nuxt.js': 'Nuxt.js',
  tailwind: 'Tailwind CSS',
  'tailwind css': 'Tailwind CSS',
  redux: 'Redux Toolkit',
  'redux toolkit': 'Redux Toolkit',
  html: 'HTML5',
  html5: 'HTML5',
  css: 'CSS3',
  css3: 'CSS3',
  postgres: 'PostgreSQL',
  postgresql: 'PostgreSQL',
  'rest api': 'RESTful APIs',
  'restful api': 'RESTful APIs',
  'restful apis': 'RESTful APIs',
  k8s: 'Kubernetes',
  kubernetes: 'Kubernetes',
  aws: 'AWS',
  'amazon web services': 'AWS',
  gcp: 'GCP',
  'google cloud platform': 'GCP',
};

export function deduplicateSkills(skills?: string[]): string[] {
  if (!skills) return [];
  const seen = new Set<string>();
  const res: string[] = [];
  for (const s of skills) {
    if (!s?.trim()) continue;
    const lower = s.trim().toLowerCase();
    const canonical = CANONICAL_SKILL_ALIASES[lower] || s.trim();
    const key = canonical.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      res.push(canonical);
    }
  }
  return res;
}

export function flattenVerifiedSkills(
  verified: Array<string | { skills?: string[] }> | undefined
): string[] {
  if (!verified?.length) return [];
  const skillsList: string[] = [];
  for (const item of verified) {
    if (typeof item === 'string') {
      skillsList.push(item);
    } else if (item && Array.isArray(item.skills)) {
      skillsList.push(...item.skills);
    }
  }
  return deduplicateSkills(skillsList);
}

export async function copyTextWithFeedback(
  text: string,
  copyId: string | undefined,
  setCopiedId: (id: string | null) => void
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    if (copyId) {
      setCopiedId(copyId);
      setTimeout(() => setCopiedId(null), 1800);
    }
    return true;
  } catch {
    return false;
  }
}

/** Map API Record payload into studio-friendly optimization. */
export function normalizeCreateOptimization(
  raw: Record<string, unknown> | null | undefined
): import('@/types/linkedin-create').LinkedInCreateOptimization | null {
  if (!raw) return null;
  return {
    targetRole: raw.targetRole as string | undefined,
    overallScore: raw.overallScore as number | undefined,
    headline: raw.headline as import('@/types/linkedin-create').HeadlineSection,
    about: raw.about as import('@/types/linkedin-create').AboutSection,
    skills: raw.skills as import('@/types/linkedin-create').SkillsSection,
    experience: raw.experience as import('@/types/linkedin-create').ExperienceSection,
    projects: raw.projects as import('@/types/linkedin-create').ProjectsSection,
    certifications: raw.certifications as import('@/types/linkedin-create').CertificationsSection,
    education: raw.education as import('@/types/linkedin-create').EducationSection,
    model: raw.model as string | undefined,
  };
}