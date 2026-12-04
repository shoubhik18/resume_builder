import type { BuilderResume } from '@/types/resume';
import type { StoredExperienceLevel } from '@/lib/ats/stored-score';

export const DEFAULT_LINKEDIN_CAREER_LEVEL = 'Entry-Level' as const;

export type LinkedInCareerLevel =
  | typeof DEFAULT_LINKEDIN_CAREER_LEVEL
  | 'Mid-Level'
  | 'Senior'
  | 'Lead / Architect';

/** Map resume builder / confirmed experience level to Evaluate career-level dropdown. */
export function mapResumeExperienceToCareerLevel(
  level: BuilderResume['experienceLevel'] | StoredExperienceLevel | string | null | undefined
): LinkedInCareerLevel {
  switch (level) {
    case 'fresher':
    case 'entry':
      return 'Entry-Level';
    case 'experienced':
      return 'Mid-Level';
    case 'senior':
      return 'Senior';
    default:
      return DEFAULT_LINKEDIN_CAREER_LEVEL;
  }
}