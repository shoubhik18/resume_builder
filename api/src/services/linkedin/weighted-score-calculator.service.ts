import { CriterionResult, SectionEvaluationResult } from './types/linkedin-scoring.types';
import { SectionWeights } from './config/scoring-weights';
import { getScoreCategory } from './config/scoring-constants';

export function calculateSectionScore(
  sectionId: string,
  sectionName: string,
  sectionWeight: number,
  criteria: CriterionResult[],
  strengths: string[] = [],
  weaknesses: string[] = [],
  missingInformation: string[] = [],
  recommendations: any[] = []
): SectionEvaluationResult {
  // Exclude NOT_APPLICABLE from assessed criteria denominator
  const applicableCriteria = criteria.filter((c) => c.availability !== 'NOT_APPLICABLE');
  const assessedWeightsSum = applicableCriteria.reduce((sum, c) => sum + c.criterionWeight, 0);

  let rawSectionScore = 0;
  if (assessedWeightsSum > 0) {
    const weightedSum = applicableCriteria.reduce((sum, c) => sum + c.score * c.criterionWeight, 0);
    rawSectionScore = weightedSum / assessedWeightsSum;
  }

  // Bound between 0 and 100
  const sectionScore = Math.min(100, Math.max(0, Math.round(rawSectionScore * 100) / 100));

  // Section Coverage: proportion of assessable internal criterion weights
  const totalCriterionWeight = criteria.reduce((sum, c) => sum + c.criterionWeight, 0) || 100;
  const coverageScore = Math.min(100, Math.max(0, Math.round((assessedWeightsSum / totalCriterionWeight) * 100)));

  // Weighted contribution to the 100-point total profile score
  const weightedContribution = Math.round(((sectionScore * sectionWeight) / 100) * 100) / 100;

  // Status
  const status = getScoreCategory(sectionScore, coverageScore);

  return {
    sectionId,
    sectionName,
    weight: sectionWeight,
    sectionScore,
    weightedContribution,
    availability: sectionScore > 0 ? 'PRESENT' : 'CONFIRMED_EMPTY',
    coverageScore,
    status,
    criteria,
    strengths,
    weaknesses,
    missingInformation,
    recommendations,
  };
}

export function calculateOverallScore(
  sections: SectionEvaluationResult[],
  weights: SectionWeights
): {
  overallScore: number;
  dataCoverageScore: number;
} {
  let numerator = 0;
  let denominator = 0;
  let totalWeightedCoverage = 0;

  for (const s of sections) {
    const sWeight = (weights as any)[s.sectionId] ?? s.weight;
    const coverageFraction = s.coverageScore / 100;

    numerator += s.sectionScore * sWeight * coverageFraction;
    denominator += sWeight * coverageFraction;

    totalWeightedCoverage += sWeight * coverageFraction;
  }

  const overallScore = denominator > 0 ? Math.min(100, Math.max(0, Math.round((numerator / denominator) * 100) / 100)) : 0;
  const dataCoverageScore = Math.min(100, Math.max(0, Math.round(totalWeightedCoverage * 100) / 100));

  return {
    overallScore,
    dataCoverageScore,
  };
}
