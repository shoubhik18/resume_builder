import { RecommendationItem, SectionEvaluationResult } from './types/linkedin-scoring.types';

export function prioritizeRecommendations(sections: SectionEvaluationResult[]): RecommendationItem[] {
  const allRecs: RecommendationItem[] = [];

  for (const sec of sections) {
    if (sec.recommendations && sec.recommendations.length > 0) {
      allRecs.push(...sec.recommendations);
    }
  }

  // Priority ranking: HIGH = 3, MEDIUM = 2, LOW = 1
  const priorityWeight = { HIGH: 3, MEDIUM: 2, LOW: 1 };

  // Section importance ranking: experience > projects > skills > headline > about > education > certs > additional
  const sectionWeight: Record<string, number> = {
    experience: 8,
    projects: 7,
    skills: 6,
    headline: 5,
    about: 4,
    education: 3,
    certifications: 2,
    additional: 1,
  };

  allRecs.sort((a, b) => {
    const pDiff = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
    if (pDiff !== 0) return pDiff;

    const sDiff = (sectionWeight[b.section] || 0) - (sectionWeight[a.section] || 0);
    return sDiff;
  });

  return allRecs.slice(0, 5);
}
