import { CanonicalResume, BuilderResume, SectionKey, BuilderSkillGroup } from '@/types/resume';
import { splitBulletLines } from './skill-categories';

const DEFAULT_SECTION_ORDER: SectionKey[] = [
  'personal',
  'summary',
  'experience',
  'education',
  'projects',
  'skills',
  'certifications',
  'languages',
  'achievements',
  'interests',
  'references'
];

/**
 * Converts a server CanonicalResume (parsed upload) into a client BuilderResume
 * preserving all 13 skill categories and deep nested properties without data loss.
 */
export function toBuilderResume(
  canonical: CanonicalResume,
  options?: { title?: string; templateId?: string; resumeId?: string }
): BuilderResume {
  const id = options?.resumeId || '';
  const now = Date.now();

  // Location formatting
  const locParts = [
    canonical.personal.location?.city,
    canonical.personal.location?.state,
    canonical.personal.location?.country
  ].filter(Boolean);
  const locationStr = locParts.join(', ');

  // Convert 13 skill buckets into BuilderSkillGroup
  const categoryLabels: Record<keyof CanonicalResume['skills'], string> = {
    languages: 'Programming Languages',
    frontend: 'Frontend Technologies',
    backend: 'Backend & APIs',
    database: 'Databases & Storage',
    cloud: 'Cloud Platforms',
    devops: 'DevOps & CI/CD',
    testing: 'Testing & QA',
    ai: 'AI & Machine Learning',
    operatingSystems: 'Operating Systems',
    mobile: 'Mobile Development',
    tools: 'Developer Tools',
    softSkills: 'Leadership & Soft Skills',
    miscellaneous: 'Additional Skills'
  };

  const skillGroups: BuilderSkillGroup[] = [];
  const skillObj = canonical.skills || ({} as CanonicalResume['skills']);

  (Object.keys(categoryLabels) as Array<keyof CanonicalResume['skills']>).forEach(key => {
    const list = skillObj[key] || [];
    if (list.length > 0) {
      skillGroups.push({
        id: `skill-grp-${key}`,
        name: categoryLabels[key],
        skills: [...list]
      });
    }
  });

  // Convert experience
  const experience = (canonical.experience || []).map((exp, idx) => {
    const expLoc = [exp.location?.city, exp.location?.state, exp.location?.country].filter(Boolean).join(', ');
    const rawBullets = [
      ...(exp.responsibilities || []),
      ...(exp.achievements || [])
    ];
    const bullets = splitBulletLines(rawBullets);
    return {
      id: exp.id || `exp-${idx}-${Date.now()}`,
      jobTitle: exp.jobTitle || '',
      company: exp.company || '',
      location: expLoc,
      startDate: exp.startDate || '',
      endDate: exp.isCurrent ? 'Present' : exp.endDate || '',
      isCurrent: Boolean(exp.isCurrent),
      description: exp.description || '',
      bullets
    };
  });

  // Convert education
  const education = (canonical.education || []).map((edu, idx) => {
    const gradeStr = edu.grade?.value ? `${edu.grade.type || 'Grade'}: ${edu.grade.value}${edu.grade.maxValue ? `/${edu.grade.maxValue}` : ''}` : '';
    const detailsParts = [
      gradeStr,
      edu.coursework?.length ? `Coursework: ${edu.coursework.join(', ')}` : '',
      edu.achievements?.length ? `Honors: ${edu.achievements.join(', ')}` : ''
    ].filter(Boolean);

    return {
      id: edu.id || `edu-${idx}-${Date.now()}`,
      institution: edu.institution || '',
      degree: edu.degree || '',
      fieldOfStudy: edu.fieldOfStudy || '',
      startDate: edu.startDate || '',
      endDate: edu.isCurrentlyStudying ? 'Present' : edu.endDate || '',
      isCurrent: Boolean(edu.isCurrentlyStudying),
      details: detailsParts.join(' · ')
    };
  });

  // Convert projects — keep narrative bullets (AI often puts them in responsibilities)
  const projects = (canonical.projects || []).map((proj, idx) => {
    const rawBullets = [
      ...(proj.responsibilities || []),
      ...(proj.achievements || [])
    ].map((b) => String(b || '').trim()).filter(Boolean);
    let bullets = splitBulletLines(rawBullets);
    let description = String(proj.description || '').trim();
    if (description && bullets.length === 0) {
      bullets = splitBulletLines([description]);
      description = '';
    } else if (description && bullets.length > 0) {
      const descBullets = splitBulletLines([description]);
      for (const db of descBullets) {
        if (!bullets.some(b => b.trim().toLowerCase() === db.toLowerCase())) {
          bullets.push(db);
        }
      }
      description = '';
    }
    return {
      id: proj.id || `proj-${idx}-${Date.now()}`,
      title: proj.title || '',
      role: proj.role || '',
      link: proj.githubUrl || proj.liveUrl || proj.demoUrl || '',
      startDate: proj.startDate || '',
      endDate: proj.isOngoing ? 'Present' : proj.endDate || '',
      isOngoing: Boolean(proj.isOngoing),
      description,
      bullets,
      technologies: proj.technologies || []
    };
  });

  // Convert certifications
  const certifications = (canonical.certifications || []).map((cert, idx) => ({
    id: cert.id || `cert-${idx}-${Date.now()}`,
    name: cert.name || '',
    issuer: cert.issuingOrganization || '',
    date: cert.issueDate || '',
    link: cert.credentialUrl || ''
  }));

  // Convert languages
  const languages = (canonical.languages || []).map((lang, idx) => ({
    id: lang.id || `lang-${idx}-${Date.now()}`,
    language: lang.language || 'English',
    proficiency: lang.proficiency || 'Professional'
  }));

  // Convert achievements
  const achievements = (canonical.achievements || []).map((ach, idx) => ({
    id: ach.id || `ach-${idx}-${Date.now()}`,
    title: ach.title || 'Achievement',
    date: ach.date || '',
    description: ach.description || (ach.organization ? `Awarded by ${ach.organization}` : '')
  }));

  return {
    id,
    title: options?.title || `${canonical.personal.fullName || 'Untitled'} Resume`,
    templateId: options?.templateId || 'modern',
    createdAt: now,
    updatedAt: now,
    sourceType: 'uploaded',
    theme: {
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 14,
      lineHeight: 1.45,
      primaryColor: '#0284c7',
      sectionSpacing: 16,
      margin: 36
    },
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    hiddenSections: [],
    personal: {
      fullName: canonical.personal.fullName || `${canonical.personal.firstName || ''} ${canonical.personal.lastName || ''}`.trim(),
      jobTitle: canonical.personal.jobTitle || '',
      email: canonical.personal.email || '',
      phone: canonical.personal.phone || '',
      location: locationStr,
      website: canonical.personal.website || canonical.personal.portfolio || '',
      linkedin: canonical.personal.linkedIn || '',
      github: canonical.personal.github || ''
    },
    summary: canonical.summary || '',
    experience,
    education,
    projects,
    skills: skillGroups,
    certifications,
    languages,
    achievements,
    interests: '',
    references: []
  };
}

/**
 * Maps a BuilderResume back to CanonicalResume shape if synchronizing or saving to server.
 */
export function toCanonicalResume(builder: BuilderResume): CanonicalResume {
  const nameParts = (builder.personal.fullName || '').split(' ');
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  // Reverse skill groups to 13 buckets
  const skillBuckets: CanonicalResume['skills'] = {
    languages: [],
    frontend: [],
    backend: [],
    database: [],
    cloud: [],
    devops: [],
    testing: [],
    ai: [],
    operatingSystems: [],
    mobile: [],
    tools: [],
    softSkills: [],
    miscellaneous: []
  };

  builder.skills.forEach(grp => {
    const lower = grp.name.toLowerCase();
    if (lower.includes('language') || lower.includes('programming')) {
      skillBuckets.languages.push(...grp.skills);
    } else if (lower.includes('front') || lower.includes('ui') || lower.includes('react')) {
      skillBuckets.frontend.push(...grp.skills);
    } else if (lower.includes('back') || lower.includes('api') || lower.includes('server')) {
      skillBuckets.backend.push(...grp.skills);
    } else if (lower.includes('data') || lower.includes('sql') || lower.includes('db')) {
      skillBuckets.database.push(...grp.skills);
    } else if (lower.includes('cloud') || lower.includes('aws') || lower.includes('gcp')) {
      skillBuckets.cloud.push(...grp.skills);
    } else if (lower.includes('devops') || lower.includes('infra') || lower.includes('ci')) {
      skillBuckets.devops.push(...grp.skills);
    } else if (lower.includes('test') || lower.includes('qa')) {
      skillBuckets.testing.push(...grp.skills);
    } else if (lower.includes('ai') || lower.includes('ml') || lower.includes('intelligence')) {
      skillBuckets.ai.push(...grp.skills);
    } else if (lower.includes('tool')) {
      skillBuckets.tools.push(...grp.skills);
    } else if (lower.includes('soft') || lower.includes('leadership')) {
      skillBuckets.softSkills.push(...grp.skills);
    } else {
      skillBuckets.miscellaneous.push(...grp.skills);
    }
  });

  return {
    personal: {
      fullName: builder.personal.fullName,
      firstName,
      lastName,
      jobTitle: builder.personal.jobTitle,
      email: builder.personal.email,
      phone: builder.personal.phone,
      location: { city: builder.personal.location },
      website: builder.personal.website,
      linkedIn: builder.personal.linkedin,
      github: builder.personal.github
    },
    summary: builder.summary,
    skills: skillBuckets,
    experience: builder.experience.map(e => ({
      id: e.id,
      company: e.company,
      jobTitle: e.jobTitle,
      employmentType: 'Full-time',
      location: { city: e.location },
      startDate: e.startDate,
      endDate: e.endDate,
      isCurrent: e.isCurrent,
      description: e.description,
      responsibilities: e.bullets || [],
      achievements: [],
      technologies: [],
      domain: []
    })),
    education: builder.education.map(ed => ({
      id: ed.id,
      institution: ed.institution,
      degree: ed.degree,
      fieldOfStudy: ed.fieldOfStudy,
      educationLevel: 'Bachelor',
      startDate: ed.startDate,
      endDate: ed.endDate,
      isCurrentlyStudying: ed.isCurrent,
      achievements: [ed.details],
      coursework: []
    })),
    projects: builder.projects.map(p => ({
      id: p.id,
      title: p.title,
      role: p.role,
      description: p.description,
      githubUrl: p.link,
      startDate: p.startDate,
      endDate: p.endDate,
      isOngoing: p.isOngoing,
      technologies: p.technologies,
      domain: [],
      responsibilities: (p.bullets || []).filter(Boolean),
      achievements: []
    })),
    certifications: builder.certifications.map(c => ({
      id: c.id,
      name: c.name,
      issuingOrganization: c.issuer,
      issueDate: c.date,
      credentialUrl: c.link,
      skills: []
    })),
    achievements: builder.achievements.map(a => ({
      id: a.id,
      title: a.title,
      date: a.date,
      description: a.description
    })),
    languages: builder.languages.map(l => ({
      id: l.id,
      language: l.language,
      proficiency: (l.proficiency as any) || 'Professional'
    })),
    metadata: {
      parserVersion: 'v2.4-canonical',
      extractedAt: new Date().toISOString(),
      sourceFileName: `${builder.title}.pdf`
    }
  };
}
