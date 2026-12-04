import { BuilderResume, ATSResult, ATSCheck, SectionKey } from '@/types/resume';

/**
 * Calculates local heuristic ATS score based on the documented formula:
 * - Contact: 10
 * - Summary (>=40 chars): 10
 * - Experience: 10
 * - Quantified achievements: 10
 * - Education: 10
 * - Skills (>=4): 10
 * - Projects: 5
 * - Certifications: 5
 * - Length (>=250 words): 10
 * - Format (structured data): 5
 * - Keywords (job description match or high-impact keywords): 30
 *
 * Total possible weight = 115 points
 * Score = Math.round((earned / total) * 100)
 */
export function analyzeResume(resume: BuilderResume, jobDescription: string = ''): ATSResult {
  const checks: ATSCheck[] = [];
  const suggestions: string[] = [];

  // 1. Contact Info (10 pts)
  const hasName = Boolean(resume.personal.fullName?.trim());
  const hasEmail = Boolean(resume.personal.email?.trim() && resume.personal.email.includes('@'));
  const hasPhone = Boolean(resume.personal.phone?.trim());
  const hasLocation = Boolean(resume.personal.location?.trim());
  const contactPassed = hasName && hasEmail && (hasPhone || hasLocation);

  checks.push({
    key: 'contact',
    label: 'Contact Information',
    weight: 10,
    passed: contactPassed,
    detail: contactPassed
      ? 'Full name, email, and contact reachability provided.'
      : 'Missing key contact details (ensure name, email, and phone/city are filled).'
  });
  if (!contactPassed) suggestions.push('Complete your contact header with valid email and phone/city.');

  // 2. Professional Summary >= 40 chars (10 pts)
  const summaryLength = resume.summary?.trim().length || 0;
  const summaryPassed = summaryLength >= 40;
  checks.push({
    key: 'summary',
    label: 'Professional Summary',
    weight: 10,
    passed: summaryPassed,
    detail: summaryPassed
      ? `Summary contains ${summaryLength} characters (requirement: ≥40).`
      : `Summary is too short (${summaryLength}/40 characters minimum).`
  });
  if (!summaryPassed) suggestions.push('Write a concise 2-3 sentence professional summary (≥40 characters).');

  // 3. Experience Entry (10 pts)
  const experienceCount = resume.experience?.length || 0;
  const expPassed = experienceCount > 0;
  checks.push({
    key: 'experience',
    label: 'Work Experience',
    weight: 10,
    passed: expPassed,
    detail: expPassed
      ? `${experienceCount} experience ${experienceCount === 1 ? 'position' : 'positions'} recorded.`
      : 'No work experience listed.'
  });
  if (!expPassed) suggestions.push('Add at least one relevant work or internship experience entry.');

  // 4. Quantified Achievements (10 pts)
  // Check for numbers, percentages, dollar signs, metric terms like 'increased by 30%', '$500k', '2x', etc.
  const metricRegex = /\b(\d+[%kKmMbB]?|\$\d+|\d+\+|\d+x)\b/;
  let hasQuantified = false;
  let metricCount = 0;

  resume.experience.forEach(exp => {
    if (metricRegex.test(exp.description || '')) {
      hasQuantified = true;
      metricCount++;
    }
    exp.bullets?.forEach(bullet => {
      if (metricRegex.test(bullet)) {
        hasQuantified = true;
        metricCount++;
      }
    });
  });

  resume.achievements?.forEach(ach => {
    if (metricRegex.test(ach.description || '')) {
      hasQuantified = true;
      metricCount++;
    }
  });

  const quantifiedPassed = hasQuantified && metricCount >= 2;
  checks.push({
    key: 'quantified_achievements',
    label: 'Measurable Achievements',
    weight: 10,
    passed: quantifiedPassed,
    detail: quantifiedPassed
      ? `Found ${metricCount} quantified metrics (percentages, numbers, or volume indicators).`
      : `Found ${metricCount} quantified metrics. Aim for at least 2 measurable business outcomes.`
  });
  if (!quantifiedPassed) suggestions.push('Add concrete numbers, percentages (%), or metrics to your bullet points.');

  // 5. Education (10 pts)
  const eduCount = resume.education?.length || 0;
  const eduPassed = eduCount > 0;
  checks.push({
    key: 'education',
    label: 'Education Section',
    weight: 10,
    passed: eduPassed,
    detail: eduPassed
      ? `${eduCount} educational degree/credential documented.`
      : 'No education listed.'
  });
  if (!eduPassed) suggestions.push('Include your highest educational degree or academic background.');

  // 6. Skills >= 4 (10 pts)
  const allSkills: string[] = [];
  resume.skills.forEach(group => {
    group.skills.forEach(s => {
      if (s.trim()) allSkills.push(s.trim().toLowerCase());
    });
  });
  const skillCount = allSkills.length;
  const skillsPassed = skillCount >= 4;
  checks.push({
    key: 'skills',
    label: 'Core Skills Inventory',
    weight: 10,
    passed: skillsPassed,
    detail: skillsPassed
      ? `${skillCount} skills organized across categories (requirement: ≥4).`
      : `Only ${skillCount} skills documented. Add at least 4 key skills.`
  });
  if (!skillsPassed) suggestions.push('Document at least 4-8 core domain skills and technical tools.');

  // 7. Projects (5 pts)
  const projCount = resume.projects?.length || 0;
  const projPassed = projCount > 0;
  checks.push({
    key: 'projects',
    label: 'Projects Portfolio',
    weight: 5,
    passed: projPassed,
    detail: projPassed
      ? `${projCount} project ${projCount === 1 ? 'entry' : 'entries'} listed.`
      : 'No projects added.'
  });
  if (!projPassed) suggestions.push('Highlight 1-2 key projects demonstrating hands-on execution.');

  // 8. Certifications (5 pts)
  const certCount = resume.certifications?.length || 0;
  const certPassed = certCount > 0;
  checks.push({
    key: 'certifications',
    label: 'Certifications & Accreditations',
    weight: 5,
    passed: certPassed,
    detail: certPassed
      ? `${certCount} professional certification(s) recorded.`
      : 'No certifications listed.'
  });

  // 9. Length >= 250 words (10 pts)
  // Calculate total words in document
  const rawTextParts: string[] = [
    resume.personal.fullName,
    resume.personal.jobTitle,
    resume.summary,
    ...resume.experience.map(e => `${e.jobTitle} ${e.company} ${e.description} ${(e.bullets || []).join(' ')}`),
    ...resume.education.map(e => `${e.degree} ${e.institution} ${e.details}`),
    ...resume.projects.map(p => `${p.title} ${p.description}`),
    ...allSkills,
    ...resume.achievements.map(a => `${a.title} ${a.description}`)
  ];
  const combinedText = rawTextParts.join(' ').replace(/\s+/g, ' ').trim();
  const wordCount = combinedText ? combinedText.split(/\s+/).length : 0;
  const lengthPassed = wordCount >= 250;
  checks.push({
    key: 'length',
    label: 'Content Density & Depth',
    weight: 10,
    passed: lengthPassed,
    detail: lengthPassed
      ? `${wordCount} total words (requirement: ≥250 for comprehensive ATS parsing).`
      : `${wordCount} words. Resumes with under 250 words often lack substantive detail.`
  });
  if (!lengthPassed) suggestions.push('Expand your experience and project descriptions to reach at least 250 words.');

  // 10. Format (5 pts) - Structured valid schema
  const formatPassed = true; // Always passes in our structured builder
  checks.push({
    key: 'format',
    label: 'Standard Structural Formatting',
    weight: 5,
    passed: formatPassed,
    detail: 'Semantic structure complies with standard applicant tracking schemas.'
  });

  // 11. Keyword Match (30 pts)
  const defaultKeywords = [
    'react', 'typescript', 'javascript', 'python', 'node', 'api', 'cloud', 'aws',
    'sql', 'docker', 'kubernetes', 'architecture', 'ci/cd', 'agile', 'testing',
    'git', 'system', 'performance', 'security', 'lead', 'management', 'analytics'
  ];

  let targetKeywords: string[] = [];
  if (jobDescription.trim().length > 20) {
    // Extract keywords from job description
    const words = jobDescription.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
    const stopWords = new Set(['and', 'the', 'for', 'with', 'you', 'are', 'that', 'this', 'have', 'from', 'will', 'our', 'team', 'work', 'role', 'year', 'years']);
    const freq: Record<string, number> = {};
    words.forEach(w => {
      if (!stopWords.has(w)) {
        freq[w] = (freq[w] || 0) + 1;
      }
    });
    targetKeywords = Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([w]) => w);
  } else {
    targetKeywords = defaultKeywords.slice(0, 12);
  }

  const resumeLower = combinedText.toLowerCase();
  const keywordHits: string[] = [];
  const keywordMisses: string[] = [];

  targetKeywords.forEach(kw => {
    if (resumeLower.includes(kw.toLowerCase())) {
      keywordHits.push(kw);
    } else {
      keywordMisses.push(kw);
    }
  });

  const hitRatio = targetKeywords.length > 0 ? keywordHits.length / targetKeywords.length : 0.8;
  const earnedKeywordWeight = Math.round(hitRatio * 30);
  const keywordPassed = hitRatio >= 0.6;

  checks.push({
    key: 'keywords',
    label: 'Target Keyword Alignment',
    weight: 30,
    passed: keywordPassed,
    detail: `Matched ${keywordHits.length} of ${targetKeywords.length} target keywords (${Math.round(hitRatio * 100)}%).`
  });
  if (!keywordPassed && keywordMisses.length > 0) {
    suggestions.push(`Consider adding missing keywords: ${keywordMisses.slice(0, 4).join(', ')}.`);
  }

  // Calculate Total Score
  let earnedScore = 0;
  let totalWeight = 0;

  checks.forEach(c => {
    totalWeight += c.weight;
    if (c.key === 'keywords') {
      earnedScore += earnedKeywordWeight;
    } else if (c.passed) {
      earnedScore += c.weight;
    }
  });

  const finalScore = Math.min(100, Math.max(0, Math.round((earnedScore / totalWeight) * 100)));

  // Sections filled / missing
  const filledSections: SectionKey[] = [];
  const missingSections: SectionKey[] = [];

  const sectionKeys: SectionKey[] = [
    'personal', 'summary', 'experience', 'education', 'projects',
    'skills', 'certifications', 'languages', 'achievements', 'interests', 'references'
  ];

  sectionKeys.forEach(s => {
    let filled = false;
    switch (s) {
      case 'personal': filled = Boolean(resume.personal.fullName); break;
      case 'summary': filled = Boolean(resume.summary?.trim()); break;
      case 'experience': filled = resume.experience?.length > 0; break;
      case 'education': filled = resume.education?.length > 0; break;
      case 'projects': filled = resume.projects?.length > 0; break;
      case 'skills': filled = resume.skills?.some(g => g.skills.length > 0); break;
      case 'certifications': filled = resume.certifications?.length > 0; break;
      case 'languages': filled = resume.languages?.length > 0; break;
      case 'achievements': filled = resume.achievements?.length > 0; break;
      case 'interests': filled = Boolean(resume.interests?.trim()); break;
      case 'references': filled = resume.references?.length > 0; break;
    }
    if (filled) filledSections.push(s);
    else missingSections.push(s);
  });

  return {
    score: finalScore,
    checks,
    totalWords: wordCount,
    keywordHits,
    keywordMisses,
    missingSections,
    filledSections,
    suggestions
  };
}

export interface SectionATSCheck {
  label: string;
  passed: boolean;
  weight: number;
  tipIfMissing?: string;
}

export interface SectionATSAnalysis {
  sectionKey: string;
  sectionTitle: string;
  score: number;
  rating: 'Excellent' | 'Good' | 'Needs Improvement' | 'Incomplete' | 'Optional';
  color: 'emerald' | 'sky' | 'amber' | 'rose';
  checks: SectionATSCheck[];
  tips: string[];
  optional?: boolean;
  officialWeight?: number;
}

/**
 * Calculates a granular ATS score and actionable weight optimizations for a specific resume section.
 */
export function analyzeSectionATS(
  sectionKey: string,
  resume: BuilderResume,
  sectionTitle?: string
): SectionATSAnalysis {
  const checks: SectionATSCheck[] = [];
  const tips: string[] = [];

  const defaultTitle = sectionTitle || (
    sectionKey === 'personal' ? 'Personal Information' :
    sectionKey === 'summary' ? 'Professional Summary' :
    sectionKey === 'experience' ? 'Work Experience' :
    sectionKey === 'education' ? 'Education' :
    sectionKey === 'skills' ? 'Core Competencies' :
    sectionKey === 'projects' ? 'Key Projects' :
    sectionKey === 'certifications' ? 'Certifications' :
    sectionKey === 'languages' ? 'Languages' :
    sectionKey === 'achievements' ? 'Key Achievements' :
    sectionKey === 'interests' ? 'Interests' :
    sectionKey === 'references' ? 'References' :
    'Custom Section'
  );

  if (sectionKey === 'personal') {
    const hasName = Boolean(resume.personal?.fullName?.trim());
    const hasEmail = Boolean(resume.personal?.email?.trim() && resume.personal.email.includes('@'));
    const hasPhone = Boolean(resume.personal?.phone?.trim());
    const hasLocation = Boolean(resume.personal?.location?.trim());
    const hasJobTitle = Boolean(resume.personal?.jobTitle?.trim());
    const hasSocial = Boolean(resume.personal?.linkedin?.trim() || resume.personal?.github?.trim() || resume.personal?.website?.trim());

    checks.push({
      label: 'Full Name provided',
      passed: hasName,
      weight: 25,
      tipIfMissing: 'Enter your full legal or professional name'
    });
    checks.push({
      label: 'Valid email address',
      passed: hasEmail,
      weight: 25,
      tipIfMissing: 'Provide a valid contact email for recruiter outreach'
    });
    checks.push({
      label: 'Professional Job Title',
      passed: hasJobTitle,
      weight: 20,
      tipIfMissing: 'Add your exact target job title (e.g., "Senior Software Engineer") for recruiter keyword matching'
    });
    checks.push({
      label: 'Phone Number',
      passed: hasPhone,
      weight: 15,
      tipIfMissing: 'Add a reachable phone number to prevent automated ATS rejection'
    });
    checks.push({
      label: 'Location (City, State)',
      passed: hasLocation,
      weight: 15,
      tipIfMissing: 'Include your City & State to pass geographic ATS filters'
    });

    if (hasSocial) {
      checks.push({
        label: 'LinkedIn / Portfolio profile (Bonus)',
        passed: true,
        weight: 0
      });
    } else {
      tips.push('Add your LinkedIn or GitHub profile link to establish candidate credibility.');
    }
  } else if (sectionKey === 'summary') {
    const text = resume.summary?.trim() || '';
    const length = text.length;
    const hasMinLength = length >= 40;
    const hasOptimalLength = length >= 120 && length <= 550;
    const hasActionWords = /(led|engineered|developed|spearheaded|architected|managed|delivered|optimized|scaled|designed|built|accelerated|increased|achieved)/i.test(text);
    const hasMetrics = /\b(\d+[%kKmMbB]?|\$\d+|\d+\+|\d+x)\b/.test(text);

    checks.push({
      label: 'Minimum summary length (≥40 chars)',
      passed: hasMinLength,
      weight: 35,
      tipIfMissing: 'Write at least 40 characters summarizing your core domain value'
    });
    checks.push({
      label: 'Optimal summary depth (120-550 chars)',
      passed: hasOptimalLength || (length >= 100),
      weight: 25,
      tipIfMissing: 'Aim for 2-4 comprehensive sentences (120-550 characters) to convey executive depth'
    });
    checks.push({
      label: 'Strong action verbs',
      passed: hasActionWords,
      weight: 20,
      tipIfMissing: 'Include strong action verbs like "Spearheaded", "Engineered", "Optimized", or "Scaled"'
    });
    checks.push({
      label: 'Quantified metrics or impact',
      passed: hasMetrics,
      weight: 20,
      tipIfMissing: 'Include at least one measurable metric (e.g., "7+ years", "boosted performance by 35%")'
    });
  } else if (sectionKey === 'experience') {
    const list = resume.experience || [];
    const count = list.length;
    const hasEntries = count > 0;
    const titlesFilled = hasEntries && list.every(e => e.jobTitle?.trim() && e.company?.trim());
    const datesFilled = hasEntries && list.some(e => e.startDate?.trim() || e.endDate?.trim());
    
    // Check for detailed bullets
    const hasBullets = hasEntries && list.some(e => 
      (e.bullets && e.bullets.filter(b => b.trim().length > 15).length >= 2) || 
      (e.description && e.description.split(/\s+/).length >= 20)
    );

    // Check for quantified metrics
    const metricRegex = /\b(\d+[%kKmMbB]?|\$\d+|\d+\+|\d+x)\b/;
    const hasMetrics = hasEntries && list.some(e => 
      metricRegex.test(e.description || '') || 
      (e.bullets || []).some(b => metricRegex.test(b))
    );

    checks.push({
      label: 'Work experience entries documented',
      passed: hasEntries,
      weight: 25,
      tipIfMissing: 'Add at least one relevant work or internship experience entry'
    });
    checks.push({
      label: 'Job titles & companies specified',
      passed: titlesFilled,
      weight: 20,
      tipIfMissing: 'Ensure every experience entry has both a Job Title and Company Name'
    });
    checks.push({
      label: 'Dates & timeline provided',
      passed: datesFilled,
      weight: 15,
      tipIfMissing: 'Add start and end dates (or "Present") for career timeline verification'
    });
    checks.push({
      label: 'Substantive achievement bullets (≥2)',
      passed: hasBullets,
      weight: 20,
      tipIfMissing: 'Add at least 2-4 detailed accomplishment bullet points per role'
    });
    checks.push({
      label: 'Measurable business metrics (%, $, numbers)',
      passed: hasMetrics,
      weight: 20,
      tipIfMissing: 'Quantify your impact with numbers (e.g. "increased revenue by 25%", "scaled to 10k users")'
    });
  } else if (sectionKey === 'education') {
    const list = resume.education || [];
    const count = list.length;
    const hasEntries = count > 0;
    const hasDegree = hasEntries && list.some(e => Boolean(e.degree?.trim()));
    const hasSchool = hasEntries && list.some(e => Boolean(e.institution?.trim()));
    const hasDates = hasEntries && list.some(e => Boolean(e.startDate?.trim() || e.endDate?.trim()));

    checks.push({
      label: 'Education credentials documented',
      passed: hasEntries,
      weight: 30,
      tipIfMissing: 'Add your highest academic degree or program'
    });
    checks.push({
      label: 'Degree and major specified',
      passed: hasDegree,
      weight: 30,
      tipIfMissing: 'Specify your exact degree and major (e.g., "B.S. in Computer Science")'
    });
    checks.push({
      label: 'Institution / University named',
      passed: hasSchool,
      weight: 25,
      tipIfMissing: 'Provide your college or university institution name'
    });
    checks.push({
      label: 'Graduation timeline / year',
      passed: hasDates,
      weight: 15,
      tipIfMissing: 'Include graduation year or attendance dates'
    });
  } else if (sectionKey === 'skills') {
    const allSkills: string[] = [];
    (resume.skills || []).forEach(g => {
      (g.skills || []).forEach(s => {
        if (s.trim()) allSkills.push(s.trim());
      });
    });
    const count = allSkills.length;
    const hasFour = count >= 4;
    const hasEight = count >= 8;
    const hasCategories = (resume.skills || []).length >= 2;
    const techRegex = /(react|typescript|javascript|python|java|sql|aws|docker|kubernetes|node|api|git|ci\/cd|html|css|c\+\+|c#|golang|linux|rest|graphql|tailwind|next\.?js|agile|analytics)/i;
    const hasKeywords = allSkills.some(s => techRegex.test(s));

    checks.push({
      label: 'Core skills inventory (≥4 skills)',
      passed: hasFour,
      weight: 35,
      tipIfMissing: `Add at least 4 core skills (currently ${count}/4)`
    });
    checks.push({
      label: 'Comprehensive keyword density (≥8 skills)',
      passed: hasEight,
      weight: 25,
      tipIfMissing: `Expand to 8-12 skills to maximize ATS keyword matches (currently ${count}/8)`
    });
    checks.push({
      label: 'Categorized skill groupings',
      passed: hasCategories,
      weight: 20,
      tipIfMissing: 'Organize skills into 2 or more categories (e.g., "Frontend", "Cloud & DevOps")'
    });
    checks.push({
      label: 'Industry-standard technical keywords',
      passed: hasKeywords,
      weight: 20,
      tipIfMissing: 'Include recognized technical stack keywords (e.g., TypeScript, Python, AWS, Docker)'
    });
  } else if (sectionKey === 'projects') {
    const list = resume.projects || [];
    const count = list.length;
    const hasEntries = count > 0;
    const hasDescription = hasEntries && list.some(p => Boolean(p.title?.trim() && (p.description?.trim().length || 0) >= 20));
    const hasTech = hasEntries && list.some(p => (p.technologies && p.technologies.length > 0) || /(react|python|node|typescript|aws|sql|next|api|docker|tailwind)/i.test(p.description || ''));
    const hasLinks = hasEntries && list.some(p => Boolean(p.link?.trim()));

    checks.push({
      label: 'Portfolio projects documented',
      passed: hasEntries,
      weight: 30,
      tipIfMissing: 'Add at least 1 showcase project demonstrating hands-on execution'
    });
    checks.push({
      label: 'Project title & substantive description',
      passed: hasDescription,
      weight: 30,
      tipIfMissing: 'Provide a 20+ character description highlighting project purpose and accomplishments'
    });
    checks.push({
      label: 'Technologies & tools listed',
      passed: hasTech,
      weight: 20,
      tipIfMissing: 'List specific technologies used for the project (e.g., Next.js, TypeScript, PostgreSQL)'
    });
    checks.push({
      label: 'Live demo or GitHub link',
      passed: hasLinks,
      weight: 20,
      tipIfMissing: 'Include a live demo URL or GitHub repository link for recruiter proof'
    });
  } else if (sectionKey === 'certifications') {
    const list = resume.certifications || [];
    const count = list.length;
    const hasEntries = count > 0;
    const hasIssuer = hasEntries && list.some(c => Boolean(c.issuer?.trim()));
    const hasDates = hasEntries && list.some(c => Boolean(c.date?.trim() || c.link?.trim()));

    checks.push({
      label: 'Professional certifications documented',
      passed: hasEntries,
      weight: 40,
      tipIfMissing: 'Add industry certifications or credentials (e.g., AWS, GCP, PMP)'
    });
    checks.push({
      label: 'Certifying organization specified',
      passed: hasIssuer,
      weight: 30,
      tipIfMissing: 'Specify the certifying body (e.g., Amazon Web Services, Google, Coursera)'
    });
    checks.push({
      label: 'Credential date or verification URL',
      passed: hasDates,
      weight: 30,
      tipIfMissing: 'Include the issue date or verifiable credential ID/URL'
    });
  } else if (sectionKey === 'languages') {
    const list = resume.languages || [];
    const count = list.length;
    const hasEntries = count > 0;
    const hasLevels = hasEntries && list.some(l => Boolean(l.proficiency?.trim()));

    checks.push({
      label: 'Languages listed',
      passed: hasEntries,
      weight: 50,
      tipIfMissing: 'Add languages you can communicate in'
    });
    checks.push({
      label: 'Proficiency level defined',
      passed: hasLevels,
      weight: 50,
      tipIfMissing: 'Specify proficiency level (e.g. Native, Fluent, Professional Working)'
    });
  } else if (sectionKey === 'achievements') {
    const list = resume.achievements || [];
    const count = list.length;
    const hasEntries = count > 0;
    const hasMetrics = hasEntries && list.some(a => /\b(\d+[%kKmMbB]?|\$\d+|\d+\+|\d+x|1st|2nd|3rd|winner|top)\b/i.test(a.description || ''));
    const hasDateOrOrg = hasEntries && list.some(a => Boolean(a.date?.trim()));

    checks.push({
      label: 'Key achievements or awards listed',
      passed: hasEntries,
      weight: 40,
      tipIfMissing: 'Highlight honors, awards, hackathon wins, or key career achievements'
    });
    checks.push({
      label: 'Quantified impact or competitive standing',
      passed: hasMetrics,
      weight: 40,
      tipIfMissing: 'Mention metrics or competitive rankings (e.g., "1st Place out of 200 applicants")'
    });
    checks.push({
      label: 'Date or organization specified',
      passed: hasDateOrOrg,
      weight: 20,
      tipIfMissing: 'Add the date or organization granting the recognition'
    });
  } else if (sectionKey === 'interests') {
    const text = resume.interests?.trim() || '';
    const hasText = text.length >= 10;
    const hasMultiple = (text.split(/[,;]/).filter(s => s.trim().length > 1).length) >= 2;

    checks.push({
      label: 'Interests & hobbies provided',
      passed: hasText,
      weight: 50,
      tipIfMissing: 'List professional or personal interests outside of daily work'
    });
    checks.push({
      label: 'Multiple distinct interests listed',
      passed: hasMultiple,
      weight: 50,
      tipIfMissing: 'Separate 2-4 distinct interests with commas (e.g., Open Source, Marathon Running, Chess)'
    });
  } else if (sectionKey === 'references') {
    const list = resume.references || [];
    const count = list.length;
    const hasEntries = count > 0;
    const hasDetails = hasEntries && list.some(r => Boolean(r.name?.trim() && (r.jobTitle?.trim() || r.company?.trim() || r.email?.trim() || r.phone?.trim())));

    checks.push({
      label: 'Professional references recorded',
      passed: hasEntries,
      weight: 50,
      tipIfMissing: 'Add professional references or note "Available upon request"'
    });
    checks.push({
      label: 'Contact title or details provided',
      passed: hasDetails,
      weight: 50,
      tipIfMissing: 'Include reference job title, company, or contact email/phone'
    });
  } else {
    // Custom Section
    const custom = (resume.customSections || []).find(c => c.id === sectionKey);
    const hasTitle = Boolean(custom?.title?.trim());
    const hasContent = Boolean(custom?.content?.trim() || (custom?.items && custom.items.length > 0));

    checks.push({
      label: 'Section heading defined',
      passed: hasTitle,
      weight: 40,
      tipIfMissing: 'Provide a clear, descriptive section title'
    });
    checks.push({
      label: 'Detailed section content or items',
      passed: hasContent,
      weight: 60,
      tipIfMissing: 'Add bullet points or descriptive content to complete this custom section'
    });
  }

  // Calculate score from passed checks
  let earnedWeight = 0;
  let totalWeight = 0;

  checks.forEach(c => {
    totalWeight += c.weight;
    if (c.passed) {
      earnedWeight += c.weight;
    } else if (c.tipIfMissing) {
      tips.push(c.tipIfMissing);
    }
  });

  const rawScore = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;
  const score = Math.min(100, Math.max(0, rawScore));

  let rating: SectionATSAnalysis['rating'] = 'Incomplete';
  let color: SectionATSAnalysis['color'] = 'rose';

  if (score >= 90) {
    rating = 'Excellent';
    color = 'emerald';
  } else if (score >= 70) {
    rating = 'Good';
    color = 'sky';
  } else if (score >= 40) {
    rating = 'Needs Improvement';
    color = 'amber';
  } else {
    rating = 'Incomplete';
    color = 'rose';
  }

  return {
    sectionKey,
    sectionTitle: defaultTitle,
    score,
    rating,
    color,
    checks,
    tips
  };
}

