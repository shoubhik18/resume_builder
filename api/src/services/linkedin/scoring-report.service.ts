import { randomUUID } from 'crypto';
import { eq, desc } from 'drizzle-orm';
import { db } from '@/db';
import { linkedinProfiles, linkedinProfileScoreReports } from '@/db/schema';
import { normalizeProfileData } from './profile-data-normalizer.service';
import { getValidatedRoleWeights } from './config/role-scoring-config';
import { SCORING_VERSION, PROMPT_VERSION, getScoreCategory } from './config/scoring-constants';
import {
  evaluateHeadlineRules,
  evaluateAboutRules,
  evaluateExperienceRules,
  evaluateSkillsRules,
  evaluateProjectsRules,
  evaluateEducationRules,
  evaluateCertificationsRules,
  evaluateAdditionalRules,
} from './rule-based-scoring.service';
import { calculateSectionScore, calculateOverallScore } from './weighted-score-calculator.service';
import { prioritizeRecommendations } from './recommendation-prioritizer.service';
import { recommendationsFromRuleCriteria } from './rule-based-recommendations.service';
import { normalizeTargetJobRoleForScoring } from './scoring-role.utils';
import {
  fetchLinkedInCoachingTips,
  isLinkedInCoachingEnabled,
  mergeSectionCoaching,
} from './linkedin-coaching-llm.service';
import { ScoreReport, SectionEvaluationResult, RecommendationItem } from './types/linkedin-scoring.types';

export interface GenerateScoreReportParams {
  linkedinProfileId: number;
  userId?: string;
  targetJobRole: string;
  careerLevel?: string;
  scoringProfile?: string;
  resumeId?: string;
}

function ruleStrengthsWeaknesses(
  sectionId: string,
  profile: ReturnType<typeof normalizeProfileData>,
  criteria: { score: number; criterionName: string }[]
): { strengths: string[]; weaknesses: string[]; missing: string[] } {
  const low = criteria.filter((c) => c.score < 55).map((c) => c.criterionName);
  const high = criteria.filter((c) => c.score >= 75).map((c) => c.criterionName);

  const strengths: string[] =
    high.length > 0
      ? high.slice(0, 2).map((n) => `Strong ${n.toLowerCase()}.`)
      : sectionId === 'headline' && profile.headline
        ? ['Headline is present and communicates professional identity.']
        : [];

  const weaknesses: string[] =
    low.length > 0
      ? low.slice(0, 2).map((n) => `${n} could be improved for the target role.`)
      : sectionId === 'about' && !profile.about
        ? ['About section is missing.']
        : [];

  const missing: string[] =
    sectionId === 'about' && !profile.about ? ['Professional summary and technical background.'] : [];

  return { strengths, weaknesses, missing };
}

async function shouldReuseCoachingPriorities(
  linkedinProfileId: number,
  targetJobRole: string,
  scoringProfile: string,
  profileUpdatedAt: Date
): Promise<RecommendationItem[] | null> {
  const [latest] = await db
    .select()
    .from(linkedinProfileScoreReports)
    .where(eq(linkedinProfileScoreReports.linkedinProfileId, linkedinProfileId))
    .orderBy(desc(linkedinProfileScoreReports.createdAt))
    .limit(1);

  if (!latest) return null;
  if (latest.targetJobRole !== targetJobRole || latest.scoringProfile !== scoringProfile) return null;
  if (latest.scoringVersion !== SCORING_VERSION || latest.promptVersion !== PROMPT_VERSION) return null;
  if (profileUpdatedAt.getTime() > latest.createdAt.getTime()) return null;

  const priorities = latest.topPriorities as RecommendationItem[] | null;
  return priorities?.length ? priorities : null;
}

export async function generateProfileScoreReport(params: GenerateScoreReportParams): Promise<ScoreReport> {
  const startedAt = Date.now();
  const { linkedinProfileId, targetJobRole, careerLevel = 'Mid-Level', scoringProfile = 'general', resumeId } = params;
  const scoringRole = normalizeTargetJobRoleForScoring(targetJobRole);

  const [dbProfile] = await db
    .select()
    .from(linkedinProfiles)
    .where(eq(linkedinProfiles.id, linkedinProfileId))
    .limit(1);

  if (!dbProfile) {
    throw new Error(`LinkedIn Profile with ID ${linkedinProfileId} not found.`);
  }

  const rawData = (dbProfile.rawProfileData || {}) as Record<string, any>;
  const profile = normalizeProfileData(rawData, dbProfile.profileUrl);
  const weights = getValidatedRoleWeights(scoringProfile);

  const headlineCriteria = evaluateHeadlineRules(profile, scoringRole);
  const hlNarrative = ruleStrengthsWeaknesses('headline', profile, headlineCriteria);
  const headlineRecs = recommendationsFromRuleCriteria('headline', headlineCriteria, scoringRole, profile);
  const headlineSection = calculateSectionScore(
    'headline',
    'Headline',
    weights.headline,
    headlineCriteria,
    hlNarrative.strengths,
    hlNarrative.weaknesses,
    hlNarrative.missing,
    headlineRecs
  );

  const aboutCriteria = evaluateAboutRules(profile, scoringRole);
  const abNarrative = ruleStrengthsWeaknesses('about', profile, aboutCriteria);
  const aboutRecs = recommendationsFromRuleCriteria('about', aboutCriteria, scoringRole, profile);
  const aboutSection = calculateSectionScore(
    'about',
    'About',
    weights.about,
    aboutCriteria,
    abNarrative.strengths.length ? abNarrative.strengths : profile.about ? ['About section is present.'] : [],
    abNarrative.weaknesses,
    abNarrative.missing,
    aboutRecs
  );

  const expCriteria = evaluateExperienceRules(profile, scoringRole);
  const expNarrative = ruleStrengthsWeaknesses('experience', profile, expCriteria);
  const expRecs = recommendationsFromRuleCriteria('experience', expCriteria, scoringRole, profile);
  const expSection = calculateSectionScore(
    'experience',
    'Experience',
    weights.experience,
    expCriteria,
    expNarrative.strengths.length
      ? expNarrative.strengths
      : profile.experiences.length
        ? [`Documents ${profile.experiences.length} position(s).`]
        : [],
    expNarrative.weaknesses.length
      ? expNarrative.weaknesses
      : profile.experiences.length
        ? ['Some roles may lack quantified impact metrics.']
        : ['No experience recorded.'],
    expNarrative.missing,
    expRecs
  );

  const skillsCriteria = evaluateSkillsRules(profile, scoringRole);
  const skillsRecs = recommendationsFromRuleCriteria('skills', skillsCriteria, scoringRole, profile);
  const skillsSection = calculateSectionScore(
    'skills',
    'Skills',
    weights.skills,
    skillsCriteria,
  profile.skills.length ? [`${profile.skills.length} skills listed on profile.`] : [],
    profile.skills.length ? ['Align pinned skills with target role keywords.'] : ['Add relevant skills for the target role.'],
    [],
    skillsRecs.length
      ? skillsRecs
      : [
          {
            recommendationId: 'REC-SK-1',
            section: 'skills',
            priority: 'MEDIUM',
            issue: 'Skill verification and clustering.',
            reason: 'Grouping core technical skills by domain enhances recruiter scanability.',
            suggestedAction: `Ensure top skills reflect: ${scoringRole}`,
            evidence: profile.skills.slice(0, 3).map((s: string) => ({ sourcePath: 'skills', quote: s })),
            requiresUserConfirmation: true,
          },
        ]
  );

  const projectsCriteria = evaluateProjectsRules(profile, scoringRole);
  const projectsRecs = recommendationsFromRuleCriteria('projects', projectsCriteria, scoringRole, profile);
  const projectsSection = calculateSectionScore(
    'projects',
    'Projects',
    weights.projects,
    projectsCriteria,
    profile.projects.length ? [`${profile.projects.length} project(s) on profile.`] : [],
    profile.projects.length ? ['Add demo or repository links where possible.'] : ['No projects listed or scrape did not return projects.'],
    profile.projects.length ? [] : ['Technical projects showcasing target role skills.'],
    projectsRecs
  );

  const eduCriteria = evaluateEducationRules(profile, scoringRole);
  const eduSection = calculateSectionScore(
    'education',
    'Education',
    weights.education,
    eduCriteria,
    profile.educations.length ? [`${profile.educations[0]?.degree || 'Degree'} at ${profile.educations[0]?.schoolName || 'Institution'}.`] : [],
    [],
    [],
    recommendationsFromRuleCriteria('education', eduCriteria, scoringRole, profile)
  );

  const certCriteria = evaluateCertificationsRules(profile, scoringRole);
  const certSection = calculateSectionScore(
    'certifications',
    'Certifications',
    weights.certifications,
    certCriteria,
    profile.certifications.length ? [`${profile.certifications.length} certification(s) listed.`] : [],
    [],
    [],
    [
      ...recommendationsFromRuleCriteria('certifications', certCriteria, scoringRole, profile),
      ...(profile.certifications.length
        ? [
            {
              recommendationId: 'REC-CRT-1',
              section: 'certifications',
              priority: 'LOW' as const,
              issue: 'Include direct verification URLs.',
              reason: 'Enables one-click credential validation by recruiters.',
              suggestedAction: 'Add certificate IDs and verification URLs where available.',
              evidence: profile.certifications.slice(0, 2).map((c) => ({ sourcePath: 'certification', quote: c.name })),
              requiresUserConfirmation: true,
            },
          ]
        : []),
    ]
  );

  const addCriteria = evaluateAdditionalRules(profile, scoringRole);
  const addStrengths: string[] = [];
  const addWeaknesses: string[] = [];
  const addMissing: string[] = [];
  const addRecommendations: RecommendationItem[] = [];

  const hasPhoto = Boolean(profile.profilePictureUrl?.trim());
  const hasBanner = Boolean(profile.backgroundPicture?.trim());

  if (hasPhoto) {
    addStrengths.push('Professional profile photo is present.');
  } else {
    addWeaknesses.push('Profile photo is missing.');
    addMissing.push('Profile photo.');
    addRecommendations.push({
      recommendationId: 'REC-PHOTO',
      section: 'additional',
      priority: 'HIGH',
      issue: 'Profile photo is missing.',
      reason: 'Profiles with a professional photo receive more views and connection requests.',
      suggestedAction: 'Upload a clear professional headshot.',
      evidence: [],
      requiresUserConfirmation: false,
    });
  }

  if (hasBanner) {
    addStrengths.push('Custom cover banner is active.');
  } else {
    addWeaknesses.push('Cover banner is missing.');
    addMissing.push('Custom cover banner.');
    addRecommendations.push({
      recommendationId: 'REC-BANNER',
      section: 'additional',
      priority: 'MEDIUM',
      issue: 'Cover banner is missing.',
      reason: 'A custom banner reinforces your professional niche.',
      suggestedAction: `Upload a 1584×396 banner aligned with ${scoringRole}.`,
      evidence: [],
      requiresUserConfirmation: false,
    });
  }

  if (profile.location && profile.industry) {
    addStrengths.push(`Location (${profile.location}) and industry (${profile.industry}) are set.`);
  }

  const additionalSection = calculateSectionScore(
    'additional',
    'Additional Information',
    weights.additional,
    addCriteria,
    addStrengths,
    addWeaknesses,
    addMissing,
    [...addRecommendations, ...recommendationsFromRuleCriteria('additional', addCriteria, scoringRole, profile)]
  );

  const sections: SectionEvaluationResult[] = [
    headlineSection,
    aboutSection,
    expSection,
    skillsSection,
    projectsSection,
    eduSection,
    certSection,
    additionalSection,
  ];

  const { overallScore, dataCoverageScore } = calculateOverallScore(sections, weights);
  const scoreCategory = getScoreCategory(overallScore, dataCoverageScore);

  let topPriorities = prioritizeRecommendations(sections);

  if (isLinkedInCoachingEnabled()) {
    const reused = await shouldReuseCoachingPriorities(
      linkedinProfileId,
      targetJobRole,
      scoringProfile,
      dbProfile.updatedAt
    );

    if (reused) {
      topPriorities = reused;
    } else {
      try {
        const coaching = await fetchLinkedInCoachingTips(profile, targetJobRole, careerLevel);
        if (coaching?.topPriorities?.length) {
          topPriorities = coaching.topPriorities;
          mergeSectionCoaching(
            sections.map((s) => ({ sectionId: s.sectionId, strengths: s.strengths, weaknesses: s.weaknesses })),
            coaching.sectionCoaching
          );
        }
      } catch (err) {
        console.warn('[Scoring Engine] Optional coaching LLM failed:', err);
      }
    }
  }

  const reportUuid = `rep_${randomUUID().replace(/-/g, '').slice(0, 16)}`;

  const report: ScoreReport = {
    reportId: reportUuid,
    targetJobRole,
    careerLevel,
    scoringProfile,
    scoringVersion: SCORING_VERSION,
    promptVersion: PROMPT_VERSION,
    overallScore,
    dataCoverageScore,
    scoreCategory,
    reportStatus: 'COMPLETED',
    sections,
    topPriorities,
    crossValidation: {
      status: resumeId ? 'COMPLETED' : 'SKIPPED',
      discrepancies: [],
    },
    createdAt: new Date().toISOString(),
  };

  const coachingRan = isLinkedInCoachingEnabled();
  console.log(
    `[LinkedIn Score] Profile ${linkedinProfileId} report in ${Date.now() - startedAt}ms ` +
      `(rules-only score=${overallScore}; coaching=${coachingRan ? 'enabled' : 'off'})`
  );

  await db.insert(linkedinProfileScoreReports).values({
    reportUuid,
    userId: params.userId || null,
    linkedinProfileId,
    resumeId: resumeId || null,
    targetJobRole,
    careerLevel,
    scoringProfile,
    scoringVersion: SCORING_VERSION,
    promptVersion: PROMPT_VERSION,
    overallScore,
    dataCoverageScore,
    scoreCategory,
    reportStatus: 'COMPLETED',
    sectionResults: sections,
    topPriorities,
    crossValidationResults: report.crossValidation || {},
  });

  return report;
}

export async function getReportsByProfileId(profileId: number): Promise<ScoreReport[]> {
  const records = await db
    .select()
    .from(linkedinProfileScoreReports)
    .where(eq(linkedinProfileScoreReports.linkedinProfileId, profileId))
    .orderBy(desc(linkedinProfileScoreReports.createdAt))
    .limit(10);

  return records.map((r) => ({
    reportId: r.reportUuid,
    targetJobRole: r.targetJobRole,
    careerLevel: r.careerLevel || undefined,
    scoringProfile: r.scoringProfile,
    scoringVersion: r.scoringVersion,
    promptVersion: r.promptVersion,
    overallScore: r.overallScore,
    dataCoverageScore: r.dataCoverageScore,
    scoreCategory: r.scoreCategory as any,
    reportStatus: r.reportStatus as any,
    sections: r.sectionResults as any,
    topPriorities: r.topPriorities as any,
    crossValidation: r.crossValidationResults as any,
    optimizationMakeover: (r.crossValidationResults as any)?.optimizationMakeover,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getReportsByUserId(userId: string): Promise<ScoreReport[]> {
  const records = await db
    .select()
    .from(linkedinProfileScoreReports)
    .where(eq(linkedinProfileScoreReports.userId, userId))
    .orderBy(desc(linkedinProfileScoreReports.createdAt))
    .limit(10);

  return records.map((r) => ({
    reportId: r.reportUuid,
    targetJobRole: r.targetJobRole,
    careerLevel: r.careerLevel || undefined,
    scoringProfile: r.scoringProfile,
    scoringVersion: r.scoringVersion,
    promptVersion: r.promptVersion,
    overallScore: r.overallScore,
    dataCoverageScore: r.dataCoverageScore,
    scoreCategory: r.scoreCategory as any,
    reportStatus: r.reportStatus as any,
    sections: r.sectionResults as any,
    topPriorities: r.topPriorities as any,
    crossValidation: r.crossValidationResults as any,
    optimizationMakeover: (r.crossValidationResults as any)?.optimizationMakeover,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getReportByUuid(reportUuid: string): Promise<ScoreReport | null> {
  const [record] = await db
    .select()
    .from(linkedinProfileScoreReports)
    .where(eq(linkedinProfileScoreReports.reportUuid, reportUuid))
    .limit(1);

  if (!record) return null;

  return {
    reportId: record.reportUuid,
    targetJobRole: record.targetJobRole,
    careerLevel: record.careerLevel || undefined,
    scoringProfile: record.scoringProfile,
    scoringVersion: record.scoringVersion,
    promptVersion: record.promptVersion,
    overallScore: record.overallScore,
    dataCoverageScore: record.dataCoverageScore,
    scoreCategory: record.scoreCategory as any,
    reportStatus: record.reportStatus as any,
    sections: record.sectionResults as any,
    topPriorities: record.topPriorities as any,
    crossValidation: record.crossValidationResults as any,
    optimizationMakeover: (record.crossValidationResults as any)?.optimizationMakeover,
    createdAt: record.createdAt.toISOString(),
  };
}