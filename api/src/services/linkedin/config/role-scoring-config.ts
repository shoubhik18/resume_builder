import { SectionWeights, DEFAULT_SCORING_WEIGHTS, SectionWeightsSchema } from './scoring-weights';

export const ROLE_SCORING_CONFIGS: Record<string, SectionWeights> = {
  general: DEFAULT_SCORING_WEIGHTS,
  backendDeveloper: {
    headline: 12,
    about: 10,
    experience: 25,
    skills: 18,
    projects: 20,
    education: 5,
    certifications: 5,
    additional: 5,
  },
  frontendDeveloper: {
    headline: 12,
    about: 10,
    experience: 25,
    skills: 18,
    projects: 20,
    education: 5,
    certifications: 5,
    additional: 5,
  },
  fullStackDeveloper: {
    headline: 12,
    about: 10,
    experience: 25,
    skills: 18,
    projects: 20,
    education: 5,
    certifications: 5,
    additional: 5,
  },
  softwareEngineer: {
    headline: 12,
    about: 11,
    experience: 26,
    skills: 16,
    projects: 18,
    education: 6,
    certifications: 5,
    additional: 6,
  },
  fresher: {
    headline: 12,
    about: 12,
    experience: 10,
    skills: 18,
    projects: 25,
    education: 10,
    certifications: 8,
    additional: 5,
  },
};

export function getValidatedRoleWeights(roleKey?: string): SectionWeights {
  const selected = roleKey && ROLE_SCORING_CONFIGS[roleKey]
    ? ROLE_SCORING_CONFIGS[roleKey]
    : DEFAULT_SCORING_WEIGHTS;

  return SectionWeightsSchema.parse(selected);
}
