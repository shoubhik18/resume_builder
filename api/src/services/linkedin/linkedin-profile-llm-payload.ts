import { NormalizedProfile } from "./types/linkedin-scoring.types";
import { normalizeTargetJobRoleForScoring } from "./scoring-role.utils";

export interface CompactLinkedInProfilePayload {
  targetJobRole: string;
  scoringRole: string;
  careerLevel: string;
  fullName: string;
  headline?: string;
  about?: string;
  skills: string[];
  experiences: Array<{
    title: string;
    company: string;
    description?: string;
  }>;
  projects: Array<{ title: string; subtitle?: string }>;
  educations: Array<{ school: string; degree?: string }>;
  certifications: Array<{ name: string; issuer?: string }>;
}

export function buildCompactProfileJson(
  profile: NormalizedProfile,
  targetJobRole: string,
  careerLevel: string
): CompactLinkedInProfilePayload {
  const scoringRole = normalizeTargetJobRoleForScoring(targetJobRole);

  return {
    targetJobRole,
    scoringRole,
    careerLevel,
    fullName: profile.fullName,
    headline: profile.headline?.slice(0, 220),
    about: profile.about?.slice(0, 1200),
    skills: (profile.skills || []).slice(0, 30),
    experiences: (profile.experiences || []).slice(0, 4).map((e) => ({
      title: e.title,
      company: e.companyName,
      description: e.description?.slice(0, 500),
    })),
    projects: (profile.projects || []).slice(0, 8).map((p) => ({
      title: p.title,
      subtitle: p.subtitle,
    })),
    educations: (profile.educations || []).slice(0, 3).map((e) => ({
      school: e.schoolName,
      degree: e.degree,
    })),
    certifications: (profile.certifications || []).slice(0, 6).map((c) => ({
      name: c.name,
      issuer: c.issuer,
    })),
  };
}