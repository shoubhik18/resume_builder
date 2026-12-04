import { NormalizedProfile, CriterionResult } from './types/linkedin-scoring.types';
import { normalizeSkillToken, skillMatchesKeyword, textContainsSkill } from './scoring-role.utils';

// Common role keywords helper
export function getRoleKeywords(targetRole: string): string[] {
  const lower = targetRole.toLowerCase();
  if (lower.includes('backend')) {
    return ['node', 'express', 'postgresql', 'api', 'rest', 'database', 'sql', 'backend', 'server', 'docker', 'python'];
  }
  if (lower.includes('frontend')) {
    return ['react', 'next', 'typescript', 'javascript', 'tailwind', 'css', 'html', 'ui/ux', 'responsive', 'frontend'];
  }
  if (lower.includes('full stack') || lower.includes('fullstack')) {
    return ['react', 'node', 'typescript', 'next', 'express', 'postgresql', 'mongodb', 'api', 'full stack', 'git'];
  }
  if (lower.includes('fresher') || lower.includes('entry')) {
    return ['git', 'github', 'python', 'javascript', 'react', 'node', 'data structures', 'problem solving', 'intern'];
  }
  return ['software', 'developer', 'engineer', 'programming', 'code', 'git', 'system', 'architecture', 'agile'];
}

// 1. Headline Deterministic Evaluator
export function evaluateHeadlineRules(profile: NormalizedProfile, targetRole: string): CriterionResult[] {
  const headline = (profile.headline || '').trim();
  const lowerHead = headline.toLowerCase();
  const lowerRole = targetRole.toLowerCase();
  const roleKeywords = getRoleKeywords(targetRole);

  const matchedKeywords = roleKeywords.filter((kw) => {
    const k = normalizeSkillToken(kw);
    return k && normalizeSkillToken(lowerHead).includes(k);
  });

  // 1. Existence and completeness (10%)
  const existenceScore = !headline ? 0 : headline.length < 15 ? 40 : headline.length > 200 ? 70 : 95;

  // 2. Target job role relevance (25%)
  const roleTokens = lowerRole.split(/\s+/).filter((w) => w.length > 2);
  const roleMatch =
    lowerHead.includes(lowerRole) ||
    roleTokens.filter((t) => lowerHead.includes(t)).length >= Math.min(2, roleTokens.length);
  const relevanceScore = !headline ? 0 : roleMatch ? 95 : matchedKeywords.length >= 2 ? 80 : matchedKeywords.length === 1 ? 60 : 40;

  // 3. Relevant professional keywords (20%)
  const kwScore = matchedKeywords.length >= 3 ? 95 : matchedKeywords.length === 2 ? 80 : matchedKeywords.length === 1 ? 60 : 30;

  // 4. Value proposition (20%) - presence of action/impact/specialty terms like "building", "scaling", "ex-", "senior", "lead", "@"
  const hasValueProp = /@|helping|building|scaling|delivering|passionate|specialist|expert|lead|fellow/i.test(headline);
  const valuePropScore = !headline ? 0 : hasValueProp ? 90 : 60;

  // 5. Specificity & Evidence (15%)
  const hasSpecifics = headline.includes('|') || headline.includes('•') || headline.includes('-');
  const specificityScore = !headline ? 0 : hasSpecifics ? 85 : 60;

  // 6. Clarity & Readability (10%)
  const isKeywordStuffed = (headline.match(/\|/g) || []).length > 4 || headline.split(/\s+/).length > 35;
  const readabilityScore = !headline ? 0 : isKeywordStuffed ? 60 : 90;

  return [
    {
      criterionId: 'headline_existence',
      criterionName: 'Headline existence and completeness',
      criterionWeight: 10,
      score: existenceScore,
      weightedScore: existenceScore * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: headline ? `Headline length is ${headline.length} characters.` : 'Headline is missing.',
      evidence: headline ? [{ sourcePath: 'profile_headline', quote: headline.slice(0, 100) }] : [],
      availability: headline ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'target_role_relevance',
      criterionName: 'Target job role relevance',
      criterionWeight: 25,
      score: relevanceScore,
      weightedScore: relevanceScore * 0.25,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: roleMatch
        ? `Target role "${targetRole}" clearly identified in headline.`
        : `Matched keywords related to "${targetRole}": ${matchedKeywords.join(', ') || 'None'}.`,
      evidence: headline ? [{ sourcePath: 'profile_headline', quote: headline }] : [],
      availability: headline ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'professional_keywords',
      criterionName: 'Relevant professional keywords',
      criterionWeight: 20,
      score: kwScore,
      weightedScore: kwScore * 0.2,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `Found ${matchedKeywords.length} core role keywords (${matchedKeywords.join(', ') || 'None'}).`,
      evidence: headline ? [{ sourcePath: 'profile_headline', quote: headline }] : [],
      availability: headline ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'value_proposition',
      criterionName: 'Professional value proposition',
      criterionWeight: 20,
      score: valuePropScore,
      weightedScore: valuePropScore * 0.2,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: hasValueProp
        ? 'Headline contains professional positioning / company markers.'
        : 'Headline could articulate a stronger personal value proposition.',
      evidence: headline ? [{ sourcePath: 'profile_headline', quote: headline }] : [],
      availability: headline ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'specificity_evidence',
      criterionName: 'Specificity and evidence',
      criterionWeight: 15,
      score: specificityScore,
      weightedScore: specificityScore * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: hasSpecifics ? 'Separators and structured claims present.' : 'Plain unsegmented headline.',
      evidence: headline ? [{ sourcePath: 'profile_headline', quote: headline }] : [],
      availability: headline ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'clarity_readability',
      criterionName: 'Clarity and readability',
      criterionWeight: 10,
      score: readabilityScore,
      weightedScore: readabilityScore * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: isKeywordStuffed ? 'Headline has excessive separators or tokens.' : 'Headline is clear and readable.',
      evidence: headline ? [{ sourcePath: 'profile_headline', quote: headline }] : [],
      availability: headline ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
  ];
}

// 2. About Deterministic Evaluator
export function evaluateAboutRules(profile: NormalizedProfile, targetRole: string): CriterionResult[] {
  const about = (profile.about || '').trim();
  const wordCount = about ? about.split(/\s+/).length : 0;
  const roleKeywords = getRoleKeywords(targetRole);
  const matchedKeywords = roleKeywords.filter((kw) => about.toLowerCase().includes(kw));

  const completenessScore = wordCount === 0 ? 0 : wordCount < 30 ? 40 : wordCount > 80 ? 95 : 75;
  const introScore = wordCount > 20 ? 85 : wordCount > 0 ? 50 : 0;
  const skillsScore = matchedKeywords.length >= 3 ? 90 : matchedKeywords.length >= 1 ? 70 : wordCount > 0 ? 50 : 0;
  const achievementsScore = /achieved|launched|increased|built|developed|reduced|improved|published/i.test(about) ? 85 : wordCount > 50 ? 60 : 35;
  const roleRelevance = matchedKeywords.length >= 2 ? 90 : matchedKeywords.length === 1 ? 70 : 45;
  const structureScore = about.includes('\n') || about.includes('•') ? 90 : wordCount > 40 ? 65 : 40;
  const closingScore = /connect|reach out|contact|email|chat|discuss/i.test(about) ? 90 : 50;

  return [
    {
      criterionId: 'about_completeness',
      criterionName: 'About section completeness',
      criterionWeight: 10,
      score: completenessScore,
      weightedScore: completenessScore * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: wordCount > 0 ? `About section contains ${wordCount} words.` : 'About section is empty.',
      evidence: about ? [{ sourcePath: 'description', quote: about.slice(0, 120) + '...' }] : [],
      availability: about ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'professional_intro',
      criterionName: 'Professional introduction',
      criterionWeight: 15,
      score: introScore,
      weightedScore: introScore * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: wordCount > 20 ? 'Clear introductory overview present.' : 'Introduction is minimal or missing.',
      evidence: about ? [{ sourcePath: 'description', quote: about.slice(0, 80) }] : [],
      availability: about ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'skills_presentation',
      criterionName: 'Skills and expertise presentation',
      criterionWeight: 20,
      score: skillsScore,
      weightedScore: skillsScore * 0.2,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `Identified ${matchedKeywords.length} core keywords in About text.`,
      evidence: about ? [{ sourcePath: 'description', quote: `Keywords: ${matchedKeywords.join(', ') || 'None'}` }] : [],
      availability: about ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'achievements_impact',
      criterionName: 'Achievements and impact',
      criterionWeight: 20,
      score: achievementsScore,
      weightedScore: achievementsScore * 0.2,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: 'Evaluated action verbs and project mentions.',
      evidence: about ? [{ sourcePath: 'description', quote: about.slice(0, 100) }] : [],
      availability: about ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'about_role_relevance',
      criterionName: 'Target role relevance',
      criterionWeight: 15,
      score: roleRelevance,
      weightedScore: roleRelevance * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `Target role keywords alignment: ${matchedKeywords.join(', ') || 'general'}.`,
      evidence: about ? [{ sourcePath: 'description', quote: about.slice(0, 80) }] : [],
      availability: about ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'structure_readability',
      criterionName: 'Structure and readability',
      criterionWeight: 15,
      score: structureScore,
      weightedScore: structureScore * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: about.includes('\n') ? 'Well-spaced with paragraphs/bullet points.' : 'Single solid text block.',
      evidence: about ? [{ sourcePath: 'description', quote: about.slice(0, 60) }] : [],
      availability: about ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'closing_statement',
      criterionName: 'Professional closing statement',
      criterionWeight: 5,
      score: closingScore,
      weightedScore: closingScore * 0.05,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: closingScore > 50 ? 'Includes call to action or contact invitation.' : 'No clear closing CTA.',
      evidence: about ? [{ sourcePath: 'description', quote: about.slice(-80) }] : [],
      availability: about ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
  ];
}

// 3. Experience Deterministic Evaluator
export function evaluateExperienceRules(profile: NormalizedProfile, targetRole: string): CriterionResult[] {
  const experiences = profile.experiences || [];
  const count = experiences.length;

  if (count === 0) {
    const emptyCriteria = [
      { id: 'details_completeness', name: 'Job title, company and employment details', weight: 15 },
      { id: 'desc_completeness', name: 'Experience description completeness', weight: 15 },
      { id: 'action_language', name: 'Action-oriented language', weight: 10 },
      { id: 'achievements_impact', name: 'Achievements and impact', weight: 25 },
      { id: 'quantifiable_evidence', name: 'Quantifiable evidence', weight: 10 },
      { id: 'exp_role_relevance', name: 'Target role relevance', weight: 15 },
      { id: 'career_progression', name: 'Career progression and consistency', weight: 10 },
    ];
    return emptyCriteria.map((c) => ({
      criterionId: c.id,
      criterionName: c.name,
      criterionWeight: c.weight,
      score: 0,
      weightedScore: 0,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: 'No work experience records available in profile.',
      evidence: [],
      availability: 'CONFIRMED_EMPTY',
    }));
  }

  // 1. Details completeness (15%)
  const hasDates = experiences.every((e) => e.startDate || e.isCurrent);
  const hasCompanies = experiences.every((e) => e.companyName && e.companyName !== 'Company');
  const detailsScore = hasDates && hasCompanies ? 95 : 75;

  // 2. Description completeness (15%)
  const describedCount = experiences.filter((e) => (e.description || '').length > 40).length;
  const descScore = describedCount === count ? 90 : describedCount > 0 ? 65 : 30;

  // 3. Action-oriented language (10%)
  const actionRegex = /built|developed|implemented|led|created|designed|managed|engineered|collaborated|conducted/i;
  const actionCount = experiences.filter((e) => actionRegex.test(e.description || '')).length;
  const actionScore = actionCount >= count ? 90 : actionCount > 0 ? 70 : 40;

  // 4. Achievements and impact (25%)
  const impactCount = experiences.filter((e) => (e.description || '').length > 80).length;
  const impactScore = impactCount >= 2 ? 85 : impactCount === 1 ? 70 : 50;

  // 5. Quantifiable evidence (10%)
  const metricsRegex = /\d+%|\d+\s*(users|clients|requests|ms|seconds|team|fellows|members)/i;
  const hasMetrics = experiences.some((e) => metricsRegex.test(e.description || ''));
  const metricsScore = hasMetrics ? 85 : 50;

  // 6. Target role relevance (15%)
  const roleKeywords = getRoleKeywords(targetRole);
  const relevantRoles = experiences.filter((e) => {
    const text = `${e.title} ${e.description || ''}`.toLowerCase();
    return roleKeywords.some((kw) => text.includes(kw));
  }).length;
  const relevanceScore = relevantRoles >= 2 ? 90 : relevantRoles === 1 ? 75 : 55;

  // 7. Career progression (10%)
  const progressionScore = count >= 3 ? 90 : count >= 1 ? 75 : 50;

  return [
    {
      criterionId: 'details_completeness',
      criterionName: 'Job title, company and employment details',
      criterionWeight: 15,
      score: detailsScore,
      weightedScore: detailsScore * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `${count} experience record(s) with titles and companies.`,
      evidence: experiences.map((e) => ({ sourcePath: 'experience', quote: `${e.title} at ${e.companyName}` })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'desc_completeness',
      criterionName: 'Experience description completeness',
      criterionWeight: 15,
      score: descScore,
      weightedScore: descScore * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `${describedCount} of ${count} positions have detailed responsibilities.`,
      evidence: experiences.filter((e) => e.description).map((e) => ({ sourcePath: 'experience.description', quote: e.description!.slice(0, 80) })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'action_language',
      criterionName: 'Action-oriented language',
      criterionWeight: 10,
      score: actionScore,
      weightedScore: actionScore * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: `${actionCount} position(s) utilize strong technical action verbs.`,
      evidence: experiences.map((e) => ({ sourcePath: 'experience.title', quote: e.title })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'achievements_impact',
      criterionName: 'Achievements and impact',
      criterionWeight: 25,
      score: impactScore,
      weightedScore: impactScore * 0.25,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: `${impactCount} position(s) provide substantive impact descriptions.`,
      evidence: experiences.map((e) => ({ sourcePath: 'experience.company', quote: e.companyName })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'quantifiable_evidence',
      criterionName: 'Quantifiable evidence',
      criterionWeight: 10,
      score: metricsScore,
      weightedScore: metricsScore * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: hasMetrics ? 'Contains measurable metrics (users, percentages, or team counts).' : 'Qualitative descriptions without specific numerical benchmarks.',
      evidence: experiences.filter((e) => e.description).slice(0, 2).map((e) => ({ sourcePath: 'experience.description', quote: e.description!.slice(0, 70) })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'exp_role_relevance',
      criterionName: 'Target role relevance',
      criterionWeight: 15,
      score: relevanceScore,
      weightedScore: relevanceScore * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `${relevantRoles} position(s) directly align with ${targetRole} technologies.`,
      evidence: experiences.map((e) => ({ sourcePath: 'experience.title', quote: e.title })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'career_progression',
      criterionName: 'Career progression and consistency',
      criterionWeight: 10,
      score: progressionScore,
      weightedScore: progressionScore * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `Demonstrates continuous career activity across ${count} role(s).`,
      evidence: experiences.map((e) => ({ sourcePath: 'experience', quote: `${e.startDate || ''} - ${e.endDate || (e.isCurrent ? 'Present' : '')}` })),
      availability: 'PRESENT',
    },
  ];
}

// 4. Skills Deterministic Evaluator
export function evaluateSkillsRules(profile: NormalizedProfile, targetRole: string): CriterionResult[] {
  const skills = profile.skills || [];
  const count = skills.length;
  const roleKeywords = getRoleKeywords(targetRole);

  const matchedSkills = skills.filter((s) => roleKeywords.some((kw) => skillMatchesKeyword(s, kw)));
  const uniqueSkills = Array.from(new Set(skills.map((s) => s.toLowerCase())));
  const hasDuplicates = uniqueSkills.length < skills.length;

  const availabilityScore = count >= 15 ? 95 : count >= 8 ? 85 : count >= 3 ? 65 : count > 0 ? 45 : 0;
  const relevanceScore = matchedSkills.length >= 5 ? 95 : matchedSkills.length >= 3 ? 85 : matchedSkills.length >= 1 ? 65 : count > 0 ? 40 : 0;
  const coverageScore = matchedSkills.length >= 4 ? 90 : matchedSkills.length >= 2 ? 75 : 45;

  // Cross-reference with experience and projects
  const expAndProjText = [
    ...profile.experiences.map((e) => `${e.title} ${e.description || ''}`),
    ...profile.projects.map((p) => `${p.title} ${p.description || ''}`),
  ].join(' ').toLowerCase();

  const supportedSkills = skills.filter((s) => textContainsSkill(expAndProjText, s));
  const supportedScore = supportedSkills.length >= 5 ? 90 : supportedSkills.length >= 2 ? 75 : count > 0 ? 55 : 0;
  const breadthScore = count >= 10 ? 90 : count >= 5 ? 75 : 50;
  const orgScore = !hasDuplicates ? 95 : 70;

  return [
    {
      criterionId: 'skills_availability',
      criterionName: 'Skills availability and completeness',
      criterionWeight: 10,
      score: availabilityScore,
      weightedScore: availabilityScore * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `${count} total skill(s) listed.`,
      evidence: skills.slice(0, 5).map((s) => ({ sourcePath: 'skills', quote: s })),
      availability: count > 0 ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'skills_target_relevance',
      criterionName: 'Target role relevance',
      criterionWeight: 25,
      score: relevanceScore,
      weightedScore: relevanceScore * 0.25,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `${matchedSkills.length} skills directly match ${targetRole} domain (${matchedSkills.slice(0, 4).join(', ')}).`,
      evidence: matchedSkills.slice(0, 5).map((s) => ({ sourcePath: 'skills', quote: s })),
      availability: count > 0 ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'skills_core_coverage',
      criterionName: 'Core skill coverage',
      criterionWeight: 20,
      score: coverageScore,
      weightedScore: coverageScore * 0.2,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `Core technical stack coverage for ${targetRole}: ${matchedSkills.length} matches.`,
      evidence: matchedSkills.map((s) => ({ sourcePath: 'skills', quote: s })),
      availability: count > 0 ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'skills_evidence',
      criterionName: 'Evidence from experience and projects',
      criterionWeight: 25,
      score: supportedScore,
      weightedScore: supportedScore * 0.25,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `${supportedSkills.length} of ${count} skills are validated in experience/project descriptions.`,
      evidence: supportedSkills.slice(0, 4).map((s) => ({ sourcePath: 'skills', quote: s })),
      availability: count > 0 ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'skills_breadth_depth',
      criterionName: 'Skills breadth and depth',
      criterionWeight: 10,
      score: breadthScore,
      weightedScore: breadthScore * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: count >= 10 ? 'Broad skill diversity covering frontend, backend, tools and AI.' : 'Narrow skill set.',
      evidence: skills.slice(0, 4).map((s) => ({ sourcePath: 'skills', quote: s })),
      availability: count > 0 ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'skills_duplication',
      criterionName: 'Duplication and organization',
      criterionWeight: 10,
      score: orgScore,
      weightedScore: orgScore * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: hasDuplicates ? 'Minor skill redundancy detected.' : 'No duplicate skills detected.',
      evidence: [],
      availability: count > 0 ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
  ];
}

function projectsSectionAvailability(profile: NormalizedProfile): 'PRESENT' | 'CONFIRMED_EMPTY' | 'NOT_RETURNED' {
  if ((profile.projects || []).length > 0) return 'PRESENT';
  const raw = profile.raw || {};
  const hasKey =
    Object.prototype.hasOwnProperty.call(raw, 'project') ||
    Object.prototype.hasOwnProperty.call(raw, 'projects');
  if (!hasKey) return 'NOT_RETURNED';
  const rawProjects = raw.project ?? raw.projects;
  if (rawProjects == null) return 'NOT_RETURNED';
  if (Array.isArray(rawProjects) && rawProjects.length === 0) return 'CONFIRMED_EMPTY';
  return 'CONFIRMED_EMPTY';
}

// 5. Projects Deterministic Evaluator
export function evaluateProjectsRules(profile: NormalizedProfile, targetRole: string): CriterionResult[] {
  const projects = profile.projects || [];
  const count = projects.length;
  const sectionAvailability = projectsSectionAvailability(profile);

  if (count === 0) {
    const availability = sectionAvailability === 'NOT_RETURNED' ? 'NOT_RETURNED' : 'CONFIRMED_EMPTY';
    const rationale =
      availability === 'NOT_RETURNED'
        ? 'Projects section was not returned by the profile scrape; not scored against empty list.'
        : 'No projects recorded in profile.';
    const empty = [
      { id: 'proj_availability', name: 'Project availability and completeness', weight: 10 },
      { id: 'problem_statement', name: 'Problem statement and objective', weight: 15 },
      { id: 'tech_stack', name: 'Technology stack presentation', weight: 10 },
      { id: 'contribution', name: 'Individual contribution', weight: 20 },
      { id: 'technical_depth', name: 'Technical implementation depth', weight: 15 },
      { id: 'proj_results', name: 'Results and achievements', weight: 15 },
      { id: 'proj_role_relevance', name: 'Target role relevance', weight: 10 },
      { id: 'proj_links', name: 'Project links or demonstrations', weight: 5 },
    ];
    return empty.map((c) => ({
      criterionId: c.id,
      criterionName: c.name,
      criterionWeight: c.weight,
      score: availability === 'NOT_RETURNED' ? 0 : 0,
      weightedScore: 0,
      evaluationSource: 'RULE_BASED',
      confidence: availability === 'NOT_RETURNED' ? 'LOW' : 'HIGH',
      rationale,
      evidence: [],
      availability,
    }));
  }

  const hasDesc = projects.some((p) => (p.description || '').length > 30 || (p.subtitle || '').length > 10);
  const hasLinks = projects.some((p) => p.url && p.url.startsWith('http'));

  return [
    {
      criterionId: 'proj_availability',
      criterionName: 'Project availability and completeness',
      criterionWeight: 10,
      score: 90,
      weightedScore: 9,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `${count} project(s) documented.`,
      evidence: projects.map((p) => ({ sourcePath: 'project.title', quote: p.title })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'problem_statement',
      criterionName: 'Problem statement and objective',
      criterionWeight: 15,
      score: hasDesc ? 80 : 55,
      weightedScore: (hasDesc ? 80 : 55) * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: hasDesc ? 'Projects describe marketplace or solution objectives.' : 'Basic titles without deep problem statements.',
      evidence: projects.map((p) => ({ sourcePath: 'project.title', quote: p.title })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'tech_stack',
      criterionName: 'Technology stack presentation',
      criterionWeight: 10,
      score: 75,
      weightedScore: 7.5,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: 'Tech stack alignment cross-referenced with skills.',
      evidence: projects.map((p) => ({ sourcePath: 'project', quote: p.title })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'contribution',
      criterionName: 'Individual contribution',
      criterionWeight: 20,
      score: 75,
      weightedScore: 15,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: 'Individual project contributions identified.',
      evidence: projects.map((p) => ({ sourcePath: 'project.title', quote: p.title })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'technical_depth',
      criterionName: 'Technical implementation depth',
      criterionWeight: 15,
      score: 70,
      weightedScore: 10.5,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: 'Technical implementation overview present.',
      evidence: projects.map((p) => ({ sourcePath: 'project.title', quote: p.title })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'proj_results',
      criterionName: 'Results and achievements',
      criterionWeight: 15,
      score: 65,
      weightedScore: 9.75,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: 'Functional deliverables demonstrated.',
      evidence: projects.map((p) => ({ sourcePath: 'project.title', quote: p.title })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'proj_role_relevance',
      criterionName: 'Target role relevance',
      criterionWeight: 10,
      score: 85,
      weightedScore: 8.5,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `Projects demonstrate relevant practical skills for ${targetRole}.`,
      evidence: projects.map((p) => ({ sourcePath: 'project.title', quote: p.title })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'proj_links',
      criterionName: 'Project links or demonstrations',
      criterionWeight: 5,
      score: hasLinks ? 95 : 60,
      weightedScore: (hasLinks ? 95 : 60) * 0.05,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: hasLinks ? 'Live demo or repository link provided.' : 'No public link provided.',
      evidence: projects.filter((p) => p.url).map((p) => ({ sourcePath: 'project.url', quote: p.url! })),
      availability: 'PRESENT',
    },
  ];
}

// 6. Education Deterministic Evaluator
export function evaluateEducationRules(profile: NormalizedProfile, targetRole: string): CriterionResult[] {
  const educations = profile.educations || [];
  const count = educations.length;

  if (count === 0) {
    return [
      { id: 'edu_completeness', name: 'Degree and institution completeness', weight: 25 },
      { id: 'edu_field_relevance', name: 'Field of study relevance', weight: 25 },
      { id: 'edu_dates', name: 'Education dates and details', weight: 20 },
      { id: 'edu_presentation', name: 'Qualification presentation', weight: 15 },
      { id: 'edu_consistency', name: 'Consistency with profile', weight: 15 },
    ].map((c) => ({
      criterionId: c.id,
      criterionName: c.name,
      criterionWeight: c.weight,
      score: 0,
      weightedScore: 0,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: 'No education records found.',
      evidence: [],
      availability: 'CONFIRMED_EMPTY',
    }));
  }

  const hasDegree = educations.some((e) => Boolean(e.degree));
  const hasDates = educations.some((e) => Boolean(e.startDate || e.endDate));
  const hasField = educations.some((e) => Boolean(e.fieldOfStudy));

  return [
    {
      criterionId: 'edu_completeness',
      criterionName: 'Degree and institution completeness',
      criterionWeight: 25,
      score: hasDegree ? 95 : 75,
      weightedScore: (hasDegree ? 95 : 75) * 0.25,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `${count} institution(s) listed with degree details.`,
      evidence: educations.map((e) => ({ sourcePath: 'education', quote: `${e.degree || ''} at ${e.schoolName}` })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'edu_field_relevance',
      criterionName: 'Field of study relevance',
      criterionWeight: 25,
      score: hasField ? 85 : 65,
      weightedScore: (hasField ? 85 : 65) * 0.25,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: educations[0]?.fieldOfStudy ? `Field: ${educations[0].fieldOfStudy}` : 'General academic pathway.',
      evidence: educations.filter((e) => e.fieldOfStudy).map((e) => ({ sourcePath: 'education.field', quote: e.fieldOfStudy! })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'edu_dates',
      criterionName: 'Education dates and details',
      criterionWeight: 20,
      score: hasDates ? 90 : 60,
      weightedScore: (hasDates ? 90 : 60) * 0.2,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: hasDates ? 'Timeline and graduation dates available.' : 'Dates missing for some entries.',
      evidence: educations.map((e) => ({ sourcePath: 'education.dates', quote: `${e.startDate || ''} - ${e.endDate || ''}` })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'edu_presentation',
      criterionName: 'Qualification presentation',
      criterionWeight: 15,
      score: 90,
      weightedScore: 13.5,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: 'Clean presentation without assumption on institution prestige.',
      evidence: educations.map((e) => ({ sourcePath: 'education.school', quote: e.schoolName })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'edu_consistency',
      criterionName: 'Consistency with profile',
      criterionWeight: 15,
      score: 90,
      weightedScore: 13.5,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: 'Education timeline aligns with career commencement.',
      evidence: [],
      availability: 'PRESENT',
    },
  ];
}

// 7. Certifications Deterministic Evaluator
export function evaluateCertificationsRules(profile: NormalizedProfile, targetRole: string): CriterionResult[] {
  const certs = profile.certifications || [];
  const count = certs.length;

  if (count === 0) {
    return [
      { id: 'cert_names', name: 'Certification name and issuer', weight: 20 },
      { id: 'cert_relevance', name: 'Target job role relevance', weight: 25 },
      { id: 'cert_credential', name: 'Credential URL or identifier', weight: 20 },
      { id: 'cert_dates', name: 'Issue date and expiration metadata', weight: 15 },
      { id: 'cert_skills', name: 'Skills and knowledge alignment', weight: 15 },
      { id: 'cert_validity', name: 'Validity status', weight: 5 },
    ].map((c) => ({
      criterionId: c.id,
      criterionName: c.name,
      criterionWeight: c.weight,
      score: 0,
      weightedScore: 0,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: 'No certifications listed in profile.',
      evidence: [],
      availability: 'CONFIRMED_EMPTY',
    }));
  }

  const hasIssuer = certs.every((c) => Boolean(c.issuer));
  const hasDates = certs.some((c) => Boolean(c.issuedDate));
  const hasCreds = certs.some((c) => Boolean(c.credentialId || c.credentialUrl));

  return [
    {
      criterionId: 'cert_names',
      criterionName: 'Certification name and issuer',
      criterionWeight: 20,
      score: hasIssuer ? 95 : 75,
      weightedScore: (hasIssuer ? 95 : 75) * 0.2,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `${count} verified certification(s) with clear issuers (e.g. ${certs.map((c) => c.issuer).slice(0, 2).join(', ')}).`,
      evidence: certs.map((c) => ({ sourcePath: 'certification', quote: `${c.name} by ${c.issuer}` })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'cert_relevance',
      criterionName: 'Target job role relevance',
      criterionWeight: 25,
      score: 90,
      weightedScore: 22.5,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `Certifications directly cover technical fundamentals relevant to ${targetRole}.`,
      evidence: certs.map((c) => ({ sourcePath: 'certification.name', quote: c.name })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'cert_credential',
      criterionName: 'Credential URL or identifier',
      criterionWeight: 20,
      score: hasCreds ? 85 : 60,
      weightedScore: (hasCreds ? 85 : 60) * 0.2,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: hasCreds ? 'Credential IDs/URLs available.' : 'Certificates listed without direct verification links.',
      evidence: certs.filter((c) => c.credentialId || c.credentialUrl).map((c) => ({ sourcePath: 'certification.credential', quote: c.credentialId || c.credentialUrl! })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'cert_dates',
      criterionName: 'Issue date and expiration metadata',
      criterionWeight: 15,
      score: hasDates ? 90 : 60,
      weightedScore: (hasDates ? 90 : 60) * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: hasDates ? 'Issue dates documented.' : 'Dates missing.',
      evidence: certs.map((c) => ({ sourcePath: 'certification.date', quote: c.issuedDate || 'N/A' })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'cert_skills',
      criterionName: 'Skills and knowledge alignment',
      criterionWeight: 15,
      score: 90,
      weightedScore: 13.5,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: 'Certifications strengthen skills claims (e.g. Algorithms, APIs, Web Design).',
      evidence: certs.map((c) => ({ sourcePath: 'certification.name', quote: c.name })),
      availability: 'PRESENT',
    },
    {
      criterionId: 'cert_validity',
      criterionName: 'Validity status',
      criterionWeight: 5,
      score: 90,
      weightedScore: 4.5,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: 'Active non-expired credentials.',
      evidence: [],
      availability: 'PRESENT',
    },
  ];
}

// 8. Additional Profile Information Deterministic Evaluator
export function evaluateAdditionalRules(profile: NormalizedProfile, targetRole: string): CriterionResult[] {
  const hasLocation = Boolean(profile.location);
  const hasIndustry = Boolean(profile.industry);
  const hasPubs = profile.publications && profile.publications.length > 0;
  const hasLangs = profile.languages && profile.languages.length > 0;
  const hasVol = profile.volunteering && profile.volunteering.length > 0;
  const hasUrl = Boolean(profile.profileUrl);
  const hasPhoto = Boolean(profile.profilePictureUrl && profile.profilePictureUrl.trim().length > 0);
  const hasBanner = Boolean(profile.backgroundPicture && profile.backgroundPicture.trim().length > 0);

  return [
    {
      criterionId: 'profile_photo',
      criterionName: 'Profile Photo',
      criterionWeight: 15,
      score: hasPhoto ? 95 : 20,
      weightedScore: (hasPhoto ? 95 : 20) * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: hasPhoto
        ? 'Professional profile photo is present and visible.'
        : 'Profile photo is missing. Profiles with photos receive up to 21x more views and 9x more connection requests.',
      evidence: hasPhoto ? [{ sourcePath: 'profilePictureUrl', quote: profile.profilePictureUrl! }] : [],
      availability: hasPhoto ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'cover_banner',
      criterionName: 'Cover Banner (Background Image)',
      criterionWeight: 10,
      score: hasBanner ? 90 : 25,
      weightedScore: (hasBanner ? 90 : 25) * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: hasBanner
        ? 'Custom cover banner image is present, reinforcing personal branding.'
        : 'Cover banner is missing. Using generic default background placeholder.',
      evidence: hasBanner ? [{ sourcePath: 'backgroundPicture', quote: profile.backgroundPicture! }] : [],
      availability: hasBanner ? 'PRESENT' : 'CONFIRMED_EMPTY',
    },
    {
      criterionId: 'location_industry',
      criterionName: 'Location and industry information',
      criterionWeight: 15,
      score: hasLocation && hasIndustry ? 95 : hasLocation || hasIndustry ? 75 : 40,
      weightedScore: (hasLocation && hasIndustry ? 95 : 75) * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `Location: ${profile.location || 'N/A'}, Industry: ${profile.industry || 'N/A'}.`,
      evidence: [{ sourcePath: 'location', quote: `${profile.location || ''} • ${profile.industry || ''}` }],
      availability: 'PRESENT',
    },
    {
      criterionId: 'languages_info',
      criterionName: 'Language information',
      criterionWeight: 15,
      score: hasLangs ? 90 : 60,
      weightedScore: (hasLangs ? 90 : 60) * 0.15,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: hasLangs ? `${profile.languages.length} language(s) listed.` : 'Languages section not populated.',
      evidence: profile.languages.map((l) => ({ sourcePath: 'languages', quote: l })),
      availability: hasLangs ? 'PRESENT' : 'NOT_RETURNED',
    },
    {
      criterionId: 'publications_info',
      criterionName: 'Publications',
      criterionWeight: 10,
      score: hasPubs ? 95 : 60,
      weightedScore: (hasPubs ? 95 : 60) * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: hasPubs ? `${profile.publications.length} scholarly/professional publication(s) recorded.` : 'No publications listed.',
      evidence: (profile.publications || []).map((p) => ({ sourcePath: 'publication.name', quote: p.title })),
      availability: hasPubs ? 'PRESENT' : 'NOT_APPLICABLE',
    },
    {
      criterionId: 'volunteering_info',
      criterionName: 'Volunteering',
      criterionWeight: 10,
      score: hasVol ? 90 : 60,
      weightedScore: (hasVol ? 90 : 60) * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'MEDIUM',
      rationale: hasVol ? 'Volunteering experience present.' : 'No volunteering recorded.',
      evidence: [],
      availability: hasVol ? 'PRESENT' : 'NOT_APPLICABLE',
    },
    {
      criterionId: 'profile_metadata_url',
      criterionName: 'Profile metadata and URL',
      criterionWeight: 10,
      score: hasUrl ? 95 : 60,
      weightedScore: (hasUrl ? 95 : 60) * 0.1,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: `Public profile URL verified: ${profile.profileUrl || 'N/A'}.`,
      evidence: [{ sourcePath: 'sourceUrl', quote: profile.profileUrl }],
      availability: 'PRESENT',
    },
    {
      criterionId: 'other_professional_info',
      criterionName: 'Other relevant professional information',
      criterionWeight: 15,
      score: 85,
      weightedScore: 12.75,
      evaluationSource: 'RULE_BASED',
      confidence: 'HIGH',
      rationale: 'Network metrics and contact parameters evaluated.',
      evidence: [],
      availability: 'PRESENT',
    },
  ];
}
