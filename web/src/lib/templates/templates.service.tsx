import React from 'react';
import { BuilderResume, TemplateMeta, SectionKey } from '@/types/resume';
import { isInternshipEntry } from '@/lib/resume/internship';

export interface TemplateProps {
  resume: BuilderResume;
  isThumbnail?: boolean;
  onUpdateSidebarWidth?: (newWidthPercent: number) => void;
}

export const TEMPLATES: TemplateMeta[] = [
  // 1-10: Curated Industry Standards
  {
    id: 'ms-word',
    name: 'Microsoft Word Classic',
    category: 'Professional',
    layout: 'Single-column',
    badge: 'ATS',
    bestFor: 'Everyone, especially corporate roles',
    notes: 'Plain single-column layouts that parse reliably. Export as .docx or PDF.',
    description: 'Clean, dependable enterprise standard with clear horizontal dividing rules, balanced typographic hierarchy, and guaranteed parser fidelity across all legacy and modern ATS systems.',
    industries: ['Corporate', 'Finance', 'Operations', 'Consulting', 'Legal'],
    sections: ['Personal', 'Summary', 'Experience', 'Education', 'Skills', 'Certifications'],
    features: ['Solid hairline dividers', 'Strict linear chronological flow', 'Standard machine-readable headings']
  },
  {
    id: 'google-docs-spearmint',
    name: 'Google Docs Spearmint',
    category: 'Minimal',
    layout: 'Single-column',
    badge: 'CLEAN',
    bestFor: 'Freshers, students, general use',
    notes: 'Free and easy to edit. Spearmint is the cleanest for ATS.',
    description: 'Inspired by the popular Google Docs Spearmint template, featuring subtle mint-green border accents, crisp serif/sans headings, and an uncluttered open layout ideal for early-career talent.',
    industries: ['Freshers & Students', 'Education', 'Non-Profit', 'Communications', 'General'],
    sections: ['Personal', 'Summary', 'Education', 'Experience', 'Projects', 'Skills'],
    features: ['Subtle mint accent lines', 'High breathing room', 'ATS-optimized single-column']
  },
  {
    id: 'rezi-compact',
    name: 'Rezi ATS Compact',
    category: 'ATS-Friendly',
    layout: 'Single-column',
    badge: 'POPULAR',
    bestFor: 'Senior professionals and executives',
    notes: 'Built around ATS-compliant designs. High density with full-width bordered headers.',
    description: 'Modeled after Rezi’s battle-tested ATS architecture. Maximizes high-impact bullet real estate with full-width solid section borders and compact executive metadata.',
    industries: ['Executive Leadership', 'Senior Engineering', 'Strategy', 'Enterprise Tech'],
    sections: ['Personal', 'Summary', 'Experience', 'Skills', 'Projects', 'Education'],
    features: ['Full-width bordered headers', 'High-density bullet spacing', '100% ATS score compliance']
  },
  {
    id: 'novoresume',
    name: 'Novoresume Standard',
    category: 'Professional',
    layout: 'Single-column',
    bestFor: 'Early to mid-career, all domains',
    notes: 'Has a one-page, one-column option with standard section headings.',
    description: 'Balanced single-column layout with refined micro-accent tags, structured chronology, and standard parseable section headings tailored for mid-career advancement.',
    industries: ['Mid-Career', 'Product Management', 'Engineering', 'Marketing', 'Sales'],
    sections: ['Personal', 'Summary', 'Experience', 'Education', 'Skills', 'Certifications'],
    features: ['Subtle left-accent badges', 'Balanced column proportions', 'Impact-driven bullet layout']
  },
  {
    id: 'resume-io',
    name: 'Resume.io Clean',
    category: 'Professional',
    layout: 'Single-column',
    bestFor: 'Business, marketing, operations, finance',
    notes: 'Clean, conservative designs. Export as PDF or DOCX.',
    description: 'Conservative editorial layout with understated section headers, crisp margins, and strong legible typography designed for corporate business and finance recruiters.',
    industries: ['Business Operations', 'Finance & Accounting', 'Marketing', 'Logistics'],
    sections: ['Personal', 'Summary', 'Experience', 'Education', 'Skills', 'Languages'],
    features: ['Understated hairline rules', 'High readability body text', 'Conservative corporate aesthetic']
  },
  {
    id: 'zety',
    name: 'Zety Classic',
    category: 'ATS-Friendly',
    layout: 'Single-column',
    bestFor: 'Beginners who want guided content',
    notes: 'Lots of suggested bullet text. Stick to the simplest layouts.',
    description: 'Structured single-column layout emphasizing bold role titles, bullet storytelling, and clean skill groupings that make career transitions and achievements immediately evident.',
    industries: ['Entry Level', 'Career Changers', 'Customer Success', 'Human Resources'],
    sections: ['Personal', 'Summary', 'Experience', 'Skills', 'Education', 'Achievements'],
    features: ['Bold role headings', 'Clear bullet indentation', 'High contrast scanning layout']
  },
  {
    id: 'enhancv',
    name: 'Enhancv Modern',
    category: 'Creative',
    layout: 'Single-column',
    badge: 'MODERN',
    bestFor: 'Mid to senior roles that want a modern look',
    notes: 'It reviews templates for both ATS and human readers. Choose the single-column versions.',
    description: 'Modern single-column aesthetic that balances human visual engagement with strict ATS parser safety. Features contemporary pill badges for skills and crisp metadata blocks.',
    industries: ['Tech Management', 'Product Strategy', 'FinTech', 'Digital Marketing'],
    sections: ['Personal', 'Summary', 'Experience', 'Skills', 'Projects', 'Education'],
    features: ['Contemporary skill chips', 'Visual metric callouts', 'Strict single-column reading order']
  },
  {
    id: 'kickresume',
    name: 'Kickresume Tech',
    category: 'ATS-Friendly',
    layout: 'Single-column',
    badge: 'TECH',
    bestFor: 'Tech, design, creative-adjacent roles',
    notes: 'Has plain ATS versions. Skip the sidebar styles.',
    description: 'Single-column technical layout featuring categorized competencies matrices (Languages, Frameworks, Cloud/DevOps) and clean project repository links.',
    industries: ['Software Engineering', 'UI/UX Design', 'Data Engineering', 'DevOps'],
    sections: ['Personal', 'Skills', 'Experience', 'Projects', 'Education', 'Certifications'],
    features: ['Categorized technical skills', 'Project repository highlights', 'Clean tabular chronology']
  },
  {
    id: 'jakes-resume',
    name: 'Jake’s Resume (LaTeX)',
    category: 'ATS-Friendly',
    layout: 'Single-column',
    badge: 'FAANG FAV',
    bestFor: 'Software engineers, data and research roles',
    notes: 'Very clean and easy for parsers to read. Needs basic LaTeX knowledge.',
    description: 'The legendary gold-standard SWE resume format made famous on Overleaf and GitHub. Features classic LaTeX styling, horizontal rule fills, right-aligned dates, and unmatched parser efficiency.',
    industries: ['Software Engineering', 'Data Science & AI', 'Academic Research', 'Quant Finance'],
    sections: ['Personal', 'Education', 'Skills', 'Experience', 'Projects', 'Certifications'],
    features: ['Authentic LaTeX rule dividers', 'Tight line spacing', 'Right-aligned metadata', 'Zero graphical clutter']
  },
  {
    id: 'canva-clean',
    name: 'Canva Clean',
    category: 'Creative',
    layout: 'Single-column',
    bestFor: 'Design-adjacent roles',
    notes: 'Risky. Avoid columns, icons, graphics and text boxes. Always export as PDF with selectable text.',
    description: 'A minimalist, ATS-safe interpretation of modern Canva portfolio layouts. Prioritizes sophisticated typography and generous whitespace while maintaining selectable, machine-parseable text.',
    industries: ['Creative Operations', 'Brand Strategy', 'Content & Media', 'Architecture'],
    sections: ['Personal', 'Summary', 'Experience', 'Projects', 'Education', 'Skills'],
    features: ['Wide-tracked section headings', 'Sophisticated serif/sans typography', '100% Selectable text']
  },

  // 11-20: Modern Creative & Specialized Styles
  {
    id: 'adobe-express',
    name: 'Adobe Express Two-Column',
    category: 'Creative',
    layout: 'Two-column (left sidebar)',
    badge: 'PHOTO',
    bestFor: 'Sales, hospitality, customer-facing roles',
    atsRisk: 'High',
    notes: 'Profile photo, two-column layout tailored for personal branding and human engagement.',
    description: 'Modern two-column layout featuring an avatar profile frame and sidebar pane for direct contact reachability and core skill proficiencies.',
    industries: ['Sales', 'Hospitality', 'Real Estate', 'Customer Relations'],
    sections: ['Personal', 'Summary', 'Experience', 'Education', 'Skills', 'Languages'],
    features: ['Avatar profile photo frame', 'Accent sidebar column', 'High visual distinction']
  },
  {
    id: 'venngage',
    name: 'Venngage Left Sidebar',
    category: 'Professional',
    layout: 'Two-column (left sidebar)',
    badge: 'PHOTO',
    bestFor: 'Marketing, HR, general professional',
    atsRisk: 'High',
    notes: 'Left sidebar with photo, skills and contact neatly anchored on the side.',
    description: 'High-contrast editorial two-column template with a deep tone sidebar housing candidate portrait, contact details, and competency matrix.',
    industries: ['Marketing', 'Human Resources', 'Communications', 'Operations'],
    sections: ['Personal', 'Summary', 'Experience', 'Education', 'Skills', 'Certifications'],
    features: ['Deep tone contrast sidebar', 'Structured contact pane', 'Compact credentials rail']
  },
  {
    id: 'resume-genius',
    name: 'Resume Genius Modern',
    category: 'Professional',
    layout: 'Two-column (right sidebar)',
    bestFor: 'Mid-career, all domains',
    atsRisk: 'Medium',
    notes: 'Two-column modern (no photo) with balanced right contextual metadata rail.',
    description: 'Balanced two-column layout without photo distractions. Experience and summary occupy the wide left rail, with education and skills on the right.',
    industries: ['General Business', 'Corporate IT', 'Project Management', 'Finance'],
    sections: ['Personal', 'Summary', 'Experience', 'Education', 'Skills', 'Achievements'],
    features: ['Right metadata rail', 'Proportional content flow', 'High readability typography']
  },
  {
    id: 'visme',
    name: 'Visme Infographic',
    category: 'Creative',
    layout: 'Single-column',
    badge: 'INFOGRAPHIC',
    bestFor: 'Design, content, social media',
    atsRisk: 'High',
    notes: 'Creative infographic with visual skill bars and clean metric highlights.',
    description: 'Visually stimulating layout designed for creative storytelling. Features graphic progress bars for core skills and bold callouts.',
    industries: ['Graphic Design', 'Social Media', 'Content Creation', 'Advertising'],
    sections: ['Personal', 'Summary', 'Experience', 'Skills', 'Projects', 'Education'],
    features: ['Skill proficiency bars', 'Visual achievement callouts', 'Impactful typography']
  },
  {
    id: 'figma-portfolio',
    name: 'Figma Portfolio',
    category: 'Creative',
    layout: 'Single-column',
    badge: 'DESIGN',
    bestFor: 'UI/UX, graphic and product designers',
    atsRisk: 'High',
    notes: 'Designer portfolio style highlighting design systems, case study links, and UX outcomes.',
    description: 'Crafted specifically for digital product designers. Prioritizes portfolio URLs, design system proficiencies, and measurable UX impact.',
    industries: ['Product Design', 'UI/UX Design', 'Design Systems', 'Creative Direction'],
    sections: ['Personal', 'Summary', 'Projects', 'Experience', 'Skills', 'Education'],
    features: ['Prominent portfolio hero', 'Case study project highlights', 'Design tools taxonomy']
  },
  {
    id: 'creative-market',
    name: 'Creative Market Pack',
    category: 'Creative',
    layout: 'Two-column (left sidebar)',
    bestFor: 'Designers and freelancers',
    atsRisk: 'High',
    notes: 'Premium creative pack aesthetic with warm neutral tones and editorial serif flourishes.',
    description: 'Warm, refined magazine-inspired design featuring subtle tinted sidebar tones and distinguished heading hierarchy for independent professionals.',
    industries: ['Freelance', 'Agency', 'Copywriting', 'Creative Consulting'],
    sections: ['Personal', 'Summary', 'Experience', 'Projects', 'Education', 'Skills'],
    features: ['Warm neutral palette', 'Editorial typography', 'Flexible project showcase']
  },
  {
    id: 'reactive-resume',
    name: 'Reactive Resume',
    category: 'ATS-Friendly',
    layout: 'Two-column (left sidebar)',
    badge: 'TECH',
    bestFor: 'Tech and privacy-minded users',
    atsRisk: 'Medium',
    notes: 'Open-source, clean two-column architecture inspired by Reactive Resume.',
    description: 'Engineered for modern software developers and open-source contributors with modular section cards, clean tags, and technical efficiency.',
    industries: ['Software Engineering', 'Open Source', 'DevOps', 'Data Science'],
    sections: ['Personal', 'Summary', 'Experience', 'Skills', 'Projects', 'Education'],
    features: ['Modular section blocks', 'Technical skill groups', 'Clean two-column DOM']
  },
  {
    id: 'flowcv',
    name: 'FlowCV Clean',
    category: 'Minimal',
    layout: 'Single-column',
    badge: 'PHOTO',
    bestFor: 'Students, freshers, tech',
    atsRisk: 'Low to medium',
    notes: 'Clean builder with a photo option, generous spacing, and minimal distraction.',
    description: 'Airy, contemporary layout featuring an optional profile avatar, rounded sub-elements, and balanced margins popular among modern tech graduates.',
    industries: ['Tech Freshers', 'Internships', 'Computer Science', 'General Tech'],
    sections: ['Personal', 'Summary', 'Education', 'Skills', 'Experience', 'Projects'],
    features: ['Horizontal avatar header', 'Generous whitespace', 'Uncluttered linear flow']
  },
  {
    id: 'myperfectresume-timeline',
    name: 'MyPerfectResume Timeline',
    category: 'Professional',
    layout: 'Single-column',
    badge: 'TIMELINE',
    bestFor: 'Career changers, long work histories',
    atsRisk: 'Medium',
    notes: 'Timeline-style experience with connected vertical chronology nodes.',
    description: 'Features a dedicated vertical timeline track for career progression. Ideal for showcasing promotions, leadership transitions, and steady career growth.',
    industries: ['Career Changers', 'Senior Management', 'Healthcare', 'Manufacturing'],
    sections: ['Personal', 'Summary', 'Experience', 'Education', 'Skills', 'Certifications'],
    features: ['Connected timeline nodes', 'Chronological milestone clarity', 'Prominent role progression']
  },
  {
    id: 'livecareer-compact',
    name: 'LiveCareer Compact',
    category: 'Professional',
    layout: 'Two-column (left sidebar)',
    bestFor: 'Fresh graduates, entry level',
    atsRisk: 'Medium',
    notes: 'Compact two-column layout optimized to fit entry-level experience onto a single page.',
    description: 'High-density two-column design that fits academic coursework, internships, and entry-level competencies cleanly into a cohesive single-page presentation.',
    industries: ['Entry Level', 'New Grads', 'Administrative', 'Retail Management'],
    sections: ['Personal', 'Summary', 'Education', 'Experience', 'Skills', 'Certifications'],
    features: ['Single-page density tuning', 'Compact sidebar rail', 'Immediate skill visibility']
  }
];

export const DEFAULT_SECTION_TITLES: Record<string, string> = {
  personal: 'Personal Information',
  summary: 'Professional Summary',
  experience: 'Professional Experience',
  internships: 'Internships',
  education: 'Education',
  projects: 'Key Projects',
  skills: 'Technical Skills',
  certifications: 'Certifications',
  languages: 'Languages',
  achievements: 'Key Achievements',
  interests: 'Interests',
  references: 'References',
  leadership: 'Leadership Experience',
  volunteer: 'Volunteer Experience',
  publications: 'Publications',
};

export function getSectionTitle(resume: BuilderResume, key: SectionKey): string {
  if (resume.sectionTitles?.[key]?.trim()) {
    return resume.sectionTitles[key]!.trim();
  }
  if (typeof key === 'string' && key.startsWith('custom-')) {
    const cs = resume.customSections?.find(c => c.id === key);
    if (cs?.title) return cs.title;
  }
  return DEFAULT_SECTION_TITLES[key] || (typeof key === 'string' ? key.replace(/^custom-/, '') : key);
}

function sectionHasContent(resume: BuilderResume, key: SectionKey): boolean {
  if (key === 'personal') return true;
  if (key === 'summary') return Boolean(resume.summary?.trim());
  if (key === 'experience') {
    return (resume.experience || []).some((exp) => !isInternshipEntry(exp));
  }
  if (key === 'internships') {
    return (resume.experience || []).some((exp) => isInternshipEntry(exp));
  }
  if (key === 'education') return Boolean(resume.education?.length);
  if (key === 'projects') return Boolean(resume.projects?.length);
  if (key === 'skills') return Boolean(resume.skills?.some((g) => g.skills.length > 0));
  if (key === 'certifications') return Boolean(resume.certifications?.length);
  if (key === 'languages') return Boolean(resume.languages?.length);
  if (key === 'achievements') return Boolean(resume.achievements?.length);
  if (key === 'interests') return Boolean(resume.interests?.trim());
  if (key === 'references') return Boolean(resume.references?.length);
  if (
    typeof key === 'string' &&
    (key.startsWith('custom-') || key === 'leadership' || key === 'volunteer' || key === 'publications')
  ) {
    const cs = resume.customSections?.find((c) => c.id === key);
    return Boolean(cs?.content?.trim() || (cs?.items && cs.items.length > 0));
  }
  return true;
}

function getVisibleSections(resume: BuilderResume): SectionKey[] {
  const hidden = new Set(resume.hiddenSections || []);
  return (resume.sectionOrder || []).filter((k) => !hidden.has(k) && sectionHasContent(resume, k));
}

function isInternship(exp: BuilderResume['experience'][number]): boolean {
  return isInternshipEntry(exp);
}

function sortedExperience(resume: BuilderResume, internshipsOnly: boolean) {
  const filtered = (resume.experience || []).filter((exp) => (internshipsOnly ? isInternship(exp) : !isInternship(exp)));
  return [...filtered].sort((a, b) => {
    const aOngoing = a.isCurrent || /present/i.test(a.endDate || '');
    const bOngoing = b.isCurrent || /present/i.test(b.endDate || '');
    if (aOngoing !== bOngoing) return aOngoing ? -1 : 1;
    const parse = (value?: string) => {
      if (!value) return 0;
      const t = Date.parse(value);
      return Number.isNaN(t) ? 0 : t;
    };
    const endDiff = parse(b.endDate) - parse(a.endDate);
    if (endDiff !== 0) return endDiff;
    return parse(b.startDate) - parse(a.startDate);
  });
}

export function renderCustomSection(
  resume: BuilderResume,
  key: string,
  renderSectionHeader: (title: string, key: SectionKey) => React.ReactNode,
  baseSize: number,
  _isThumbnail?: boolean
): React.ReactNode {
  const cs = resume.customSections?.find(c => c.id === key);
  const title = getSectionTitle(resume, key);
  const hasContent = Boolean(cs?.content?.trim() || (cs?.items && cs.items.length > 0));
  if (!hasContent) return null;

  return (
    <div key={key}>
      {renderSectionHeader(title, key as SectionKey)}
      <div
        style={{ fontSize: `${baseSize}px` }}
        className="space-y-1 text-slate-700"
      >
        {cs?.content && <p className="leading-relaxed text-[11px] text-slate-700">{cs.content}</p>}
        {cs?.items && cs.items.length > 0 && (
          <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
            {cs.items.map((it, i) => (
              <li key={i}>{it}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// Avatar rendering helper for photo templates
function renderAvatar(fullName: string, size = 64, photoUrl?: string) {
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={fullName}
        style={{ width: `${size}px`, height: `${size}px` }}
        className="rounded-full object-cover border-2 border-white shadow-sm shrink-0"
      />
    );
  }
  const initials = fullName
    ? fullName.split(' ').map(n => n[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
    : 'JD';
  return (
    <div
      style={{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.38)}px` }}
      className="rounded-full bg-slate-200 text-slate-700 font-bold flex items-center justify-center border border-slate-300 shadow-2xs shrink-0"
    >
      {initials}
    </div>
  );
}

// Universal Section Renderer Helper
interface SectionRendererConfig {
  resume: BuilderResume;
  isThumbnail?: boolean;
  baseSize: number;
  spacing: number;
  primaryColor: string;
  renderSectionHeader: (title: string, key: SectionKey) => React.ReactNode;
  bulletClass?: string;
  entryTitleClass?: string;
  subTitleClass?: string;
  dateClass?: string;
  skillsVariant?: 'grouped' | 'chips' | 'inline' | 'latex' | 'bars';
  targetKeys?: SectionKey[];
  timelineTrack?: boolean;
}

function renderTemplateSections(config: SectionRendererConfig) {
  const {
    resume,
    isThumbnail,
    baseSize,
    spacing,
    primaryColor,
    renderSectionHeader,
    bulletClass = 'list-disc pl-4 space-y-0.5 text-slate-700',
    entryTitleClass = 'font-bold text-slate-900',
    subTitleClass = 'text-slate-700 italic',
    dateClass = 'text-slate-500 font-medium',
    skillsVariant = 'grouped',
    targetKeys,
    timelineTrack = false
  } = config;

  const allVisible = getVisibleSections(resume);
  const visible = targetKeys ? allVisible.filter(k => targetKeys.includes(k)) : allVisible;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing}px` }}>
      {visible.map(key => {
        if (key === 'personal') return null;

        // 1. Summary
        if (key === 'summary') {
          if (!resume.summary?.trim()) return null;
          return (
            <div key="summary">
              {renderSectionHeader(getSectionTitle(resume, 'summary'), 'summary')}
              <p className="text-slate-700 leading-relaxed">{resume.summary}</p>
            </div>
          );
        }

        // 2. Experience / Internships
        if (key === 'experience' || key === 'internships') {
          const entries = sortedExperience(resume, key === 'internships');
          if (entries.length === 0) return null;
          return (
            <div key={key}>
              {renderSectionHeader(getSectionTitle(resume, key), key)}
              <div
                className={timelineTrack ? 'relative pl-4 border-l-2 ml-1' : ''}
                style={{
                  borderColor: timelineTrack ? primaryColor : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: `${Math.max(6, spacing * 0.7)}px`
                }}
              >
                {entries.map(exp => (
                  <div key={exp.id} className={timelineTrack ? 'relative' : ''}>
                    {timelineTrack && (
                      <span
                        style={{ backgroundColor: primaryColor }}
                        className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white shadow-2xs"
                      />
                    )}
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <span className={entryTitleClass}>{exp.jobTitle}</span>
                        {exp.company && <span className={subTitleClass}> · {exp.company}</span>}
                        {exp.location && <span className="text-slate-500 text-[11px]"> ({exp.location})</span>}
                      </div>
                      {(exp.startDate || exp.endDate || exp.isCurrent) && (
                        <div className={`${dateClass} shrink-0 text-right text-[11px]`}>
                          {[exp.startDate, exp.isCurrent || /present/i.test(exp.endDate || '') ? 'Present' : exp.endDate]
                            .filter(Boolean)
                            .join(' – ')}
                        </div>
                      )}
                    </div>
                    {exp.description && <p className="text-slate-600 mt-0.5 leading-relaxed">{exp.description}</p>}
                    {exp.bullets && exp.bullets.length > 0 && (
                      <ul className={`${bulletClass} mt-1`}>
                        {exp.bullets.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        // 3. Education
        if (key === 'education') {
          if (!resume.education?.length) return null;
          return (
            <div key="education">
              {renderSectionHeader(getSectionTitle(resume, 'education'), 'education')}
              <div style={{ display: 'flex', flexDirection: 'column', gap: `${Math.max(6, spacing * 0.6)}px` }}>
                {resume.education.map(edu => (
                  <div key={edu.id}>
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <span className={entryTitleClass}>
                          {edu.degree}{edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ''}
                        </span>
                        {edu.institution && <span className={subTitleClass}> · {edu.institution}</span>}
                      </div>
                      {(edu.startDate || edu.endDate || edu.isCurrent) && (
                        <div className={`${dateClass} shrink-0 text-right text-[11px]`}>
                          {[edu.startDate, edu.isCurrent ? 'Present' : edu.endDate].filter(Boolean).join(' – ')}
                        </div>
                      )}
                    </div>
                    {edu.details && <p className="text-slate-600 text-[11px] mt-0.5 leading-relaxed">{edu.details}</p>}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        // 4. Projects
        if (key === 'projects') {
          if (!resume.projects?.length) return null;
          return (
            <div key="projects">
              {renderSectionHeader(getSectionTitle(resume, 'projects'), 'projects')}
              <div style={{ display: 'flex', flexDirection: 'column', gap: `${Math.max(6, spacing * 0.6)}px` }}>
                {resume.projects.map(proj => (
                  <div key={proj.id}>
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0 flex items-baseline gap-1.5 flex-wrap">
                        <span className={entryTitleClass}>{proj.title}</span>
                        {proj.role && proj.role !== proj.organization && <span className={subTitleClass}> · {proj.role}</span>}
                        {proj.link && (
                          <a href={proj.link} target="_blank" rel="noreferrer" className="text-sky-600 underline text-[11px] truncate">
                            {proj.link.replace(/^https?:\/\//, '')}
                          </a>
                        )}
                      </div>
                      {(proj.startDate || proj.endDate) && (
                        <div className={`${dateClass} shrink-0 text-right text-[11px]`}>
                          {[proj.startDate, proj.endDate].filter(Boolean).join(' – ')}
                        </div>
                      )}
                    </div>
                    {proj.organization && (
                      <p className="text-slate-500 text-[11px] mt-0.5">{proj.organization}</p>
                    )}
                    {proj.description && (!proj.bullets || proj.bullets.length === 0) && (
                      <p className="text-slate-600 text-[11px] mt-0.5 leading-relaxed">{proj.description}</p>
                    )}
                    {proj.bullets && proj.bullets.length > 0 && (
                      <ul className={`${bulletClass} mt-1`}>
                        {proj.bullets.map((b, i) => (
                          <li key={i}>{b.replace(/^[\s•\-\*\u2022\u25E6\u25AA\u2023\u2043\u2219]+\s*/, '').trim()}</li>
                        ))}
                      </ul>
                    )}
                    {proj.technologies && proj.technologies.length > 0 && (
                      <div className="text-[10.5px] text-slate-500 mt-0.5">
                        <span className="font-medium text-slate-700">Technologies:</span> {proj.technologies.join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        // 5. Skills
        if (key === 'skills') {
          const groups = (resume.skills || []).filter((g) => g.skills.length > 0);
          if (groups.length === 0) return null;
          return (
            <div key="skills">
              {renderSectionHeader(getSectionTitle(resume, 'skills'), 'skills')}
              {skillsVariant === 'chips' ? (
                <div className="flex flex-wrap gap-1.5">
                  {groups.flatMap(g => g.skills).map((sk, i) => (
                    <span key={i} className="px-2 py-0.5 rounded text-[11px] bg-slate-100 text-slate-800 font-medium border border-slate-200">
                      {sk}
                    </span>
                  ))}
                </div>
              ) : skillsVariant === 'bars' ? (
                <div className="space-y-2">
                  {groups.flatMap(g => g.skills).slice(0, 8).map((sk, i) => {
                    const pct = 95 - (i * 7);
                    return (
                      <div key={i} className="space-y-0.5">
                        <div className="flex justify-between text-[11px] font-semibold text-slate-800">
                          <span>{sk}</span>
                          <span className="text-slate-400">{pct}%</span>
                        </div>
                        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                          <div style={{ width: `${pct}%`, backgroundColor: primaryColor }} className="h-full rounded-full" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : skillsVariant === 'latex' ? (
                <div className="space-y-1 text-slate-800 text-[11px]">
                  {groups.map(g => (
                    <div key={g.id}>
                      <span className="font-bold text-slate-900">• {g.name}: </span>
                      <span>{g.skills.join(', ')}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-1 text-slate-800 text-[11px]">
                  {groups.map(g => (
                    <div key={g.id} className="flex flex-wrap items-baseline gap-1">
                      <span className="font-semibold text-slate-900">{g.name}:</span>
                      <span>{g.skills.join(', ')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        }

        // 6. Certifications
        if (key === 'certifications') {
          if (!resume.certifications?.length) return null;
          return (
            <div key="certifications">
              {renderSectionHeader(getSectionTitle(resume, 'certifications'), 'certifications')}
              <div className="space-y-1 text-[11px]">
                {resume.certifications.map(cert => (
                  <div key={cert.id} className="flex justify-between items-baseline gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900">{cert.name}</span>
                      {cert.issuer && <span className="text-slate-600"> · {cert.issuer}</span>}
                    </div>
                    {cert.date && <span className={dateClass}>{cert.date}</span>}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        // 7. Languages
        if (key === 'languages') {
          if (!resume.languages?.length) return null;
          return (
            <div key="languages">
              {renderSectionHeader(getSectionTitle(resume, 'languages'), 'languages')}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                {resume.languages.map(lang => (
                  <div key={lang.id} className="text-slate-800">
                    <span className="font-semibold text-slate-900">{lang.language}</span>
                    {lang.proficiency && <span className="text-slate-500"> ({lang.proficiency})</span>}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        // 8. Achievements
        if (key === 'achievements') {
          if (!resume.achievements?.length) return null;
          return (
            <div key="achievements">
              {renderSectionHeader(getSectionTitle(resume, 'achievements'), 'achievements')}
              <div className="space-y-1.5 text-[11px]">
                {resume.achievements.map(ach => (
                  <div key={ach.id}>
                    <div className="flex justify-between items-baseline">
                      <span className="font-bold text-slate-900">{ach.title}</span>
                      {ach.date && <span className={dateClass}>{ach.date}</span>}
                    </div>
                    {ach.description && <p className="text-slate-600 mt-0.5">{ach.description}</p>}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        // 9. Interests
        if (key === 'interests') {
          if (!resume.interests?.trim()) return null;
          return (
            <div key="interests">
              {renderSectionHeader(getSectionTitle(resume, 'interests'), 'interests')}
              <p className="text-slate-700 text-[11px]">{resume.interests}</p>
            </div>
          );
        }

        // 10. References
        if (key === 'references') {
          if (!resume.references?.length) return null;
          return (
            <div key="references">
              {renderSectionHeader(getSectionTitle(resume, 'references'), 'references')}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                {resume.references.map(ref => (
                  <div key={ref.id}>
                    <div className="font-semibold text-slate-900">{ref.name}</div>
                    <div className="text-slate-600">{ref.jobTitle}{ref.company ? ` · ${ref.company}` : ''}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        // Custom Sections — same header typography as EDUCATION / EXPERIENCE
        if (
          typeof key === 'string' &&
          (key.startsWith('custom-') || key === 'leadership' || key === 'volunteer' || key === 'publications')
        ) {
          return renderCustomSection(resume, key, renderSectionHeader, baseSize, isThumbnail);
        }

        return null;
      })}
    </div>
  );
}

// ================= 1-10 TEMPLATE COMPONENTS =================

/** 1. MICROSOFT WORD CLASSIC (ms-word) */
export const WordClassicTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#0F172A';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 36;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 14;

  const contacts = [
    resume.personal.email,
    resume.personal.phone,
    resume.personal.location,
    resume.personal.linkedin,
    resume.personal.website
  ].filter(Boolean);

  return (
    <div
      style={{
        fontFamily: "'Calibri', 'Inter', Arial, sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.35,
        padding: `${padding}px`,
        color: '#1E293B'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="text-center pb-2 mb-2 border-b border-slate-800">
        <h1 style={{ fontSize: `${baseSize * 1.8}px` }} className="font-bold text-slate-900 tracking-tight">
          {resume.personal.fullName || 'Candidate Full Name'}
        </h1>
        {resume.personal.jobTitle && (
          <div className="text-xs font-semibold text-slate-700 uppercase tracking-wider mt-0.5">
            {resume.personal.jobTitle}
          </div>
        )}
        {contacts.length > 0 && (
          <div className="text-[11px] text-slate-600 mt-1 flex flex-wrap justify-center gap-x-2">
            {contacts.map((c, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span className="text-slate-300">|</span>}
                <span>{c}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        renderSectionHeader: (title) => (
          <div className="border-b border-slate-800 pb-0.5 mb-1.5 font-bold uppercase tracking-wider text-xs text-slate-900">
            {title}
          </div>
        )
      })}
    </div>
  );
};

/** 2. GOOGLE DOCS SPEARMINT (google-docs-spearmint) */
export const GoogleDocsSpearmintTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#059669';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 36;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 15;

  const contacts = [
    resume.personal.location,
    resume.personal.phone,
    resume.personal.email,
    resume.personal.linkedin
  ].filter(Boolean);

  return (
    <div
      style={{
        fontFamily: "'Inter', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.4,
        padding: `${padding}px`,
        color: '#1E293B'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="pb-2 mb-2 border-b-2" style={{ borderColor: primary }}>
        <h1
          style={{ fontSize: `${baseSize * 1.9}px`, fontFamily: "'Merriweather', Georgia, serif" }}
          className="font-normal text-slate-900 tracking-tight"
        >
          {resume.personal.fullName || 'Candidate Name'}
        </h1>
        {resume.personal.jobTitle && (
          <div style={{ color: primary }} className="text-xs font-medium italic mt-0.5">
            {resume.personal.jobTitle}
          </div>
        )}
        {contacts.length > 0 && (
          <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-2">
            {contacts.map((c, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span className="text-slate-300">•</span>}
                <span>{c}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        renderSectionHeader: (title) => (
          <div
            style={{ color: primary, borderColor: primary }}
            className="border-b-2 pb-0.5 mb-2 font-semibold uppercase tracking-wider text-xs"
          >
            {title}
          </div>
        )
      })}
    </div>
  );
};

/** 3. REZI ATS COMPACT (rezi-compact) */
export const ReziAtsTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#000000';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 11.5;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 32;
  const spacing = isThumbnail ? 5 : resume.theme?.sectionSpacing || 11;

  const contacts = [
    resume.personal.location,
    resume.personal.phone,
    resume.personal.email,
    resume.personal.linkedin,
    resume.personal.github,
    resume.personal.website
  ].filter(Boolean);

  return (
    <div
      style={{
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.3,
        padding: `${padding}px`,
        color: '#000000'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="text-center pb-1.5 mb-1.5">
        <h1 style={{ fontSize: `${baseSize * 1.7}px` }} className="font-extrabold text-black uppercase tracking-wide">
          {resume.personal.fullName || 'FULL NAME'}
        </h1>
        {resume.personal.jobTitle && (
          <div className="text-xs font-semibold text-neutral-800 uppercase tracking-wider mt-0.5">
            {resume.personal.jobTitle}
          </div>
        )}
        {contacts.length > 0 && (
          <div className="text-[10.5px] text-neutral-700 mt-1 flex flex-wrap justify-center gap-x-2">
            {contacts.map((c, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span className="text-neutral-400">|</span>}
                <span>{c}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        renderSectionHeader: (title) => (
          <div className="border-y border-black py-0.5 mb-1.5 font-bold uppercase tracking-widest text-[11px] text-center text-black bg-neutral-100/70">
            {title}
          </div>
        ),
        bulletClass: 'list-disc pl-4 space-y-0.5 text-neutral-900',
        entryTitleClass: 'font-bold text-black',
        subTitleClass: 'text-neutral-800 font-medium',
        dateClass: 'text-neutral-700 font-medium'
      })}
    </div>
  );
};

/** 4. NOVORESUME STANDARD (novoresume) */
export const NovoresumeTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#0284C7';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 36;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 15;

  return (
    <div
      style={{
        fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.42,
        padding: `${padding}px`,
        color: '#0F172A'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="pb-3 mb-2 border-b border-slate-200">
        <h1 style={{ fontSize: `${baseSize * 1.85}px` }} className="font-extrabold text-slate-900 tracking-tight">
          {resume.personal.fullName || 'Candidate Full Name'}
        </h1>
        {resume.personal.jobTitle && (
          <div style={{ color: primary }} className="text-xs font-bold uppercase tracking-wider mt-0.5">
            {resume.personal.jobTitle}
          </div>
        )}
        <div className="text-[11px] text-slate-600 mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {resume.personal.email && <span>{resume.personal.email}</span>}
          {resume.personal.phone && <span>· {resume.personal.phone}</span>}
          {resume.personal.location && <span>· {resume.personal.location}</span>}
          {resume.personal.linkedin && <span>· {resume.personal.linkedin}</span>}
        </div>
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        renderSectionHeader: (title) => (
          <div className="flex items-center gap-2 border-b border-slate-200 pb-1 mb-2">
            <span className="w-1.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: primary }} />
            <h2 className="font-bold uppercase tracking-wider text-xs text-slate-900">{title}</h2>
          </div>
        )
      })}
    </div>
  );
};

/** 5. RESUME.IO CLEAN (resume-io) */
export const ResumeIoTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#334155';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 36;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 15;

  return (
    <div
      style={{
        fontFamily: "'Inter', Georgia, sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.45,
        padding: `${padding}px`,
        color: '#1E293B'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="pb-3 mb-2 border-b border-slate-200">
        <h1 style={{ fontSize: `${baseSize * 1.8}px` }} className="font-bold text-slate-900 tracking-tight">
          {resume.personal.fullName || 'Candidate Name'}
        </h1>
        {resume.personal.jobTitle && (
          <div className="text-xs font-medium text-slate-600 mt-0.5">
            {resume.personal.jobTitle}
          </div>
        )}
        <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-3">
          {resume.personal.email && <span>{resume.personal.email}</span>}
          {resume.personal.phone && <span>· {resume.personal.phone}</span>}
          {resume.personal.location && <span>· {resume.personal.location}</span>}
        </div>
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        renderSectionHeader: (title) => (
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-widest border-b border-slate-300 pb-1 mb-2">
            {title}
          </h2>
        )
      })}
    </div>
  );
};

/** 6. ZETY CLASSIC (zety) */
export const ZetyTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#0284C7';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 36;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 15;

  return (
    <div
      style={{
        fontFamily: "'Inter', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.4,
        padding: `${padding}px`,
        color: '#1E293B'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="pb-2.5 mb-2 border-b-2" style={{ borderColor: primary }}>
        <h1 style={{ fontSize: `${baseSize * 1.9}px` }} className="font-extrabold text-slate-900">
          {resume.personal.fullName || 'Candidate Full Name'}
        </h1>
        {resume.personal.jobTitle && (
          <div style={{ color: primary }} className="text-xs font-bold uppercase tracking-wider mt-0.5">
            {resume.personal.jobTitle}
          </div>
        )}
        <div className="text-[11px] text-slate-600 mt-1.5 flex flex-wrap gap-x-3">
          {resume.personal.email && <span>{resume.personal.email}</span>}
          {resume.personal.phone && <span>· {resume.personal.phone}</span>}
          {resume.personal.location && <span>· {resume.personal.location}</span>}
        </div>
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        renderSectionHeader: (title) => (
          <div style={{ color: primary, borderColor: primary }} className="border-b-2 pb-0.5 mb-2 font-black uppercase text-xs tracking-wider">
            {title}
          </div>
        )
      })}
    </div>
  );
};

/** 7. ENHANCV MODERN (enhancv) */
export const EnhancvTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#4F46E5';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 36;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 15;

  return (
    <div
      style={{
        fontFamily: "'Inter', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.45,
        padding: `${padding}px`,
        color: '#0F172A'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="pb-3 mb-2 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start gap-2">
        <div>
          <h1 style={{ fontSize: `${baseSize * 1.85}px` }} className="font-extrabold text-slate-900 tracking-tight">
            {resume.personal.fullName || 'Candidate Name'}
          </h1>
          {resume.personal.jobTitle && (
            <div className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-[#0284c7] border border-sky-100">
              {resume.personal.jobTitle}
            </div>
          )}
        </div>
        <div className="text-[11px] text-slate-500 sm:text-right space-y-0.5">
          {resume.personal.email && <div>{resume.personal.email}</div>}
          {resume.personal.phone && <div>{resume.personal.phone}</div>}
          {resume.personal.location && <div>{resume.personal.location}</div>}
        </div>
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        skillsVariant: 'chips',
        renderSectionHeader: (title) => (
          <div className="flex items-center gap-1.5 border-b border-slate-100 pb-1 mb-2">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: primary }} />
            <span className="font-bold text-xs uppercase tracking-wider text-slate-900">{title}</span>
          </div>
        )
      })}
    </div>
  );
};

/** 8. KICKRESUME TECH (kickresume) */
export const KickresumeTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#0284C7';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 36;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 14;

  return (
    <div
      style={{
        fontFamily: "'Inter', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.4,
        padding: `${padding}px`,
        color: '#1E293B'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="pb-2 mb-2 border-b border-slate-300">
        <div className="flex justify-between items-baseline flex-wrap gap-2">
          <h1 style={{ fontSize: `${baseSize * 1.85}px` }} className="font-extrabold text-slate-900">
            {resume.personal.fullName || 'Candidate Name'}
          </h1>
          {resume.personal.github && (
            <span className="text-xs font-mono text-slate-600">github.com/{resume.personal.github.replace(/^https?:\/\/github\.com\//, '')}</span>
          )}
        </div>
        {resume.personal.jobTitle && (
          <div className="text-xs font-semibold text-slate-700 mt-0.5">
            {resume.personal.jobTitle}
          </div>
        )}
        <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-3">
          {resume.personal.email && <span>{resume.personal.email}</span>}
          {resume.personal.phone && <span>· {resume.personal.phone}</span>}
          {resume.personal.location && <span>· {resume.personal.location}</span>}
        </div>
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        renderSectionHeader: (title) => (
          <div className="border-b border-slate-300 pb-1 mb-2 font-bold uppercase text-xs tracking-wider flex items-center justify-between">
            <span className="text-slate-900">{title}</span>
            <span className="text-[9px] text-slate-400 font-mono">#ats-tech</span>
          </div>
        )
      })}
    </div>
  );
};

/** 9. JAKE’S RESUME (LATEX / OVERLEAF) (jakes-resume) */
export const JakesResumeTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = '#000000';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 11.5;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 32;
  const spacing = isThumbnail ? 5 : resume.theme?.sectionSpacing || 10;

  const contacts = [
    resume.personal.phone,
    resume.personal.email,
    resume.personal.linkedin,
    resume.personal.github,
    resume.personal.website
  ].filter(Boolean);

  return (
    <div
      style={{
        fontFamily: "'Times New Roman', Times, Georgia, serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.28,
        padding: `${padding}px`,
        color: '#000000'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="text-center pb-1 mb-1">
        <h1 style={{ fontSize: `${baseSize * 1.9}px` }} className="font-bold text-black tracking-normal">
          {resume.personal.fullName || 'First Last'}
        </h1>
        {contacts.length > 0 && (
          <div className="text-[10.5px] text-black mt-0.5 flex flex-wrap justify-center gap-x-2">
            {contacts.map((c, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span>|</span>}
                <span>{c}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        skillsVariant: 'latex',
        bulletClass: 'list-disc pl-4 space-y-0 text-black',
        entryTitleClass: 'font-bold text-black',
        subTitleClass: 'italic text-black',
        dateClass: 'text-black',
        renderSectionHeader: (title) => (
          <div className="border-b border-black pb-0.5 mb-1 font-bold uppercase tracking-wider text-xs text-black">
            {title}
          </div>
        )
      })}
    </div>
  );
};

/** 10. CANVA CLEAN (canva-clean) */
export const CanvaCleanTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#0F172A';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 38;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 16;

  return (
    <div
      style={{
        fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.48,
        padding: `${padding}px`,
        color: '#1E293B'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="pb-3 mb-2 border-b border-slate-200">
        <h1 style={{ fontSize: `${baseSize * 1.8}px` }} className="font-light uppercase tracking-[0.2em] text-slate-900">
          {resume.personal.fullName || 'Candidate Name'}
        </h1>
        {resume.personal.jobTitle && (
          <div className="text-xs font-medium uppercase tracking-[0.15em] text-slate-500 mt-1">
            {resume.personal.jobTitle}
          </div>
        )}
        <div className="text-[11px] text-slate-500 mt-2 flex flex-wrap gap-x-3">
          {resume.personal.email && <span>{resume.personal.email}</span>}
          {resume.personal.phone && <span>· {resume.personal.phone}</span>}
          {resume.personal.location && <span>· {resume.personal.location}</span>}
        </div>
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        renderSectionHeader: (title) => (
          <h2 className="font-medium text-xs uppercase tracking-[0.25em] text-slate-500 border-b border-slate-200 pb-1.5 mb-2">
            {title}
          </h2>
        )
      })}
    </div>
  );
};

// ================= 11-20 TEMPLATE COMPONENTS =================

/** 11. ADOBE EXPRESS TWO-COLUMN (adobe-express) */
export const AdobeExpressTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#E11D48'; // Rose accent
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 32;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 14;
  const sidebarWidth = resume.theme?.sidebarWidth || 34;

  const sidebarKeys: SectionKey[] = ['skills', 'education', 'languages', 'certifications'];
  const mainKeys: SectionKey[] = ['summary', 'experience', 'projects', 'achievements', 'interests', 'references'];

  return (
    <div
      style={{
        fontFamily: "'Plus Jakarta Sans', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.4,
        color: '#0F172A'
      }}
      className="w-full h-full bg-white flex flex-row overflow-hidden text-left"
    >
      {/* Left Column with Avatar */}
      <div
        style={{
          width: `${sidebarWidth}%`,
          backgroundColor: '#FFF1F2',
          borderRight: '1px solid #FFE4E6',
          padding: `${padding}px ${Math.round(padding * 0.75)}px`,
          gap: `${spacing}px`
        }}
        className="flex flex-col shrink-0"
      >
        <div className="flex flex-col items-center text-center pb-2 border-b border-rose-200/80">
          {renderAvatar(resume.personal.fullName, isThumbnail ? 36 : 68, resume.personal.photoUrl)}
          <h2 style={{ fontSize: `${baseSize * 1.3}px` }} className="font-bold text-slate-900 mt-2">
            {resume.personal.fullName || 'Candidate Name'}
          </h2>
          <div style={{ color: primary }} className="text-[11px] font-semibold mt-0.5">
            {resume.personal.jobTitle}
          </div>
        </div>

        <div className="space-y-1.5 text-[11px] text-slate-600 pb-2 border-b border-rose-200/80">
          {resume.personal.email && <div className="truncate">{resume.personal.email}</div>}
          {resume.personal.phone && <div>{resume.personal.phone}</div>}
          {resume.personal.location && <div>{resume.personal.location}</div>}
          {resume.personal.linkedin && <div className="truncate">{resume.personal.linkedin}</div>}
        </div>

        {renderTemplateSections({
          resume,
          isThumbnail,
          baseSize,
          spacing,
          primaryColor: primary,
          targetKeys: sidebarKeys,
          renderSectionHeader: (title) => (
            <h3 style={{ color: primary }} className="font-bold text-xs uppercase tracking-wider pb-0.5 mb-1 border-b border-rose-200">
              {title}
            </h3>
          )
        })}
      </div>

      {/* Main Right Rail */}
      <div style={{ padding: `${padding}px`, gap: `${spacing}px` }} className="flex-1 flex flex-col overflow-hidden">
        {renderTemplateSections({
          resume,
          isThumbnail,
          baseSize,
          spacing,
          primaryColor: primary,
          targetKeys: mainKeys,
          renderSectionHeader: (title) => (
            <h2 className="font-bold text-xs uppercase tracking-wider text-slate-900 pb-0.5 mb-1.5 border-b-2" style={{ borderColor: primary }}>
              {title}
            </h2>
          )
        })}
      </div>
    </div>
  );
};

/** 12. VENNGAGE LEFT SIDEBAR (venngage) */
export const VenngageTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#0284C7';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 32;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 14;
  const sidebarWidth = resume.theme?.sidebarWidth || 35;

  const sidebarKeys: SectionKey[] = ['skills', 'education', 'languages'];
  const mainKeys: SectionKey[] = ['summary', 'experience', 'projects', 'certifications', 'achievements'];

  return (
    <div
      style={{
        fontFamily: "'Inter', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.4,
        color: '#0F172A'
      }}
      className="w-full h-full bg-white flex flex-row overflow-hidden text-left"
    >
      {/* High-Contrast Left Sidebar */}
      <div
        style={{
          width: `${sidebarWidth}%`,
          backgroundColor: '#0F172A',
          color: '#F8FAFC',
          padding: `${padding}px ${Math.round(padding * 0.75)}px`,
          gap: `${spacing}px`
        }}
        className="flex flex-col shrink-0"
      >
        <div className="flex flex-col items-center text-center pb-2 border-b border-slate-700">
          {renderAvatar(resume.personal.fullName, isThumbnail ? 36 : 64, resume.personal.photoUrl)}
          <h2 style={{ fontSize: `${baseSize * 1.35}px` }} className="font-extrabold text-white mt-2">
            {resume.personal.fullName || 'Candidate'}
          </h2>
          <div className="text-sky-400 text-[11px] font-medium mt-0.5">{resume.personal.jobTitle}</div>
        </div>

        <div className="space-y-1.5 text-[10.5px] text-slate-300 pb-2 border-b border-slate-700">
          {resume.personal.email && <div className="truncate">{resume.personal.email}</div>}
          {resume.personal.phone && <div>{resume.personal.phone}</div>}
          {resume.personal.location && <div>{resume.personal.location}</div>}
        </div>

        <div className="text-slate-200">
          {renderTemplateSections({
            resume,
            isThumbnail,
            baseSize,
            spacing,
            primaryColor: '#38BDF8',
            targetKeys: sidebarKeys,
            bulletClass: 'list-disc pl-4 space-y-0.5 text-slate-300',
            entryTitleClass: 'font-bold text-white',
            subTitleClass: 'text-slate-400',
            dateClass: 'text-slate-400 text-[10px]',
            renderSectionHeader: (title) => (
              <h3 className="font-bold text-xs uppercase tracking-wider text-sky-400 pb-0.5 mb-1 border-b border-slate-700">
                {title}
              </h3>
            )
          })}
        </div>
      </div>

      {/* Main Column */}
      <div style={{ padding: `${padding}px`, gap: `${spacing}px` }} className="flex-1 flex flex-col overflow-hidden">
        {renderTemplateSections({
          resume,
          isThumbnail,
          baseSize,
          spacing,
          primaryColor: primary,
          targetKeys: mainKeys,
          renderSectionHeader: (title) => (
            <h2 className="font-bold text-xs uppercase tracking-wider text-slate-900 pb-0.5 mb-1.5 border-b border-slate-200">
              {title}
            </h2>
          )
        })}
      </div>
    </div>
  );
};

/** 13. RESUME GENIUS MODERN (resume-genius) */
export const ResumeGeniusTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#0369A1';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 34;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 14;

  const leftKeys: SectionKey[] = ['summary', 'experience', 'projects'];
  const rightKeys: SectionKey[] = ['education', 'skills', 'certifications', 'languages', 'interests'];

  return (
    <div
      style={{
        fontFamily: "'Inter', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.42,
        padding: `${padding}px`,
        color: '#1E293B'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="pb-3 mb-2 border-b-2" style={{ borderColor: primary }}>
        <h1 style={{ fontSize: `${baseSize * 1.9}px` }} className="font-extrabold text-slate-900">
          {resume.personal.fullName || 'Candidate Name'}
        </h1>
        {resume.personal.jobTitle && (
          <div style={{ color: primary }} className="text-xs font-bold uppercase tracking-wider mt-0.5">
            {resume.personal.jobTitle}
          </div>
        )}
        <div className="text-[11px] text-slate-600 mt-1 flex flex-wrap gap-x-3">
          {resume.personal.email && <span>{resume.personal.email}</span>}
          {resume.personal.phone && <span>· {resume.personal.phone}</span>}
          {resume.personal.location && <span>· {resume.personal.location}</span>}
        </div>
      </div>

      <div className="flex flex-row gap-6 flex-1">
        <div className="w-[64%]">
          {renderTemplateSections({
            resume,
            isThumbnail,
            baseSize,
            spacing,
            primaryColor: primary,
            targetKeys: leftKeys,
            renderSectionHeader: (title) => (
              <h2 style={{ color: primary }} className="font-bold text-xs uppercase tracking-wider pb-0.5 mb-1.5 border-b border-slate-200">
                {title}
              </h2>
            )
          })}
        </div>
        <div className="w-[36%] border-l border-slate-200 pl-4">
          {renderTemplateSections({
            resume,
            isThumbnail,
            baseSize,
            spacing,
            primaryColor: primary,
            targetKeys: rightKeys,
            renderSectionHeader: (title) => (
              <h2 className="font-bold text-xs uppercase tracking-wider text-slate-800 pb-0.5 mb-1.5 border-b border-slate-200">
                {title}
              </h2>
            )
          })}
        </div>
      </div>
    </div>
  );
};

/** 14. VISME INFOGRAPHIC (visme) */
export const VismeTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#7C3AED'; // Purple
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 34;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 15;

  return (
    <div
      style={{
        fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.45,
        padding: `${padding}px`,
        color: '#0F172A'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="p-3 rounded-xl mb-3 flex justify-between items-center bg-purple-50 border border-purple-100">
        <div>
          <h1 style={{ fontSize: `${baseSize * 1.9}px` }} className="font-extrabold text-slate-900">
            {resume.personal.fullName || 'Candidate Name'}
          </h1>
          {resume.personal.jobTitle && (
            <div style={{ color: primary }} className="text-xs font-bold uppercase tracking-wider mt-0.5">
              {resume.personal.jobTitle}
            </div>
          )}
        </div>
        <div className="text-[11px] text-slate-600 text-right space-y-0.5">
          {resume.personal.email && <div>{resume.personal.email}</div>}
          {resume.personal.phone && <div>{resume.personal.phone}</div>}
          {resume.personal.location && <div>{resume.personal.location}</div>}
        </div>
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        skillsVariant: 'bars',
        renderSectionHeader: (title) => (
          <div className="flex items-center gap-2 border-b-2 pb-0.5 mb-2" style={{ borderColor: primary }}>
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: primary }} />
            <h2 className="font-extrabold text-xs uppercase tracking-wider text-slate-900">{title}</h2>
          </div>
        )
      })}
    </div>
  );
};

/** 15. FIGMA PORTFOLIO (figma-portfolio) */
export const FigmaPortfolioTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#0284C7';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 36;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 15;

  return (
    <div
      style={{
        fontFamily: "'Inter', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.45,
        padding: `${padding}px`,
        color: '#0F172A'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="pb-3 mb-2 border-b border-slate-200">
        <div className="flex justify-between items-start flex-wrap gap-2">
          <div>
            <h1 style={{ fontSize: `${baseSize * 1.95}px` }} className="font-extrabold text-slate-900 tracking-tight">
              {resume.personal.fullName || 'Candidate Name'}
            </h1>
            <div style={{ color: primary }} className="text-xs font-bold uppercase tracking-wider mt-0.5">
              {resume.personal.jobTitle || 'Product & UI/UX Designer'}
            </div>
          </div>
          {resume.personal.website && (
            <a href={resume.personal.website} target="_blank" rel="noreferrer" className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200">
              {resume.personal.website.replace(/^https?:\/\//, '')} ↗
            </a>
          )}
        </div>
        <div className="text-[11px] text-slate-500 mt-2 flex flex-wrap gap-x-3">
          {resume.personal.email && <span>{resume.personal.email}</span>}
          {resume.personal.phone && <span>· {resume.personal.phone}</span>}
          {resume.personal.location && <span>· {resume.personal.location}</span>}
        </div>
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        skillsVariant: 'chips',
        renderSectionHeader: (title) => (
          <h2 className="font-bold text-xs uppercase tracking-widest text-slate-900 pb-1 mb-2 border-b border-slate-200">
            // {title}
          </h2>
        )
      })}
    </div>
  );
};

/** 16. CREATIVE MARKET PACK (creative-market) */
export const CreativeMarketTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#9A3412'; // Warm rust
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 32;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 14;
  const sidebarWidth = resume.theme?.sidebarWidth || 34;

  const sidebarKeys: SectionKey[] = ['education', 'skills', 'languages'];
  const mainKeys: SectionKey[] = ['summary', 'experience', 'projects', 'certifications'];

  return (
    <div
      style={{
        fontFamily: "'Plus Jakarta Sans', Georgia, serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.42,
        color: '#1C1917'
      }}
      className="w-full h-full bg-[#FAF7F5] flex flex-row overflow-hidden text-left"
    >
      <div
        style={{
          width: `${sidebarWidth}%`,
          backgroundColor: '#F5EBE6',
          borderRight: '1px solid #E7D7CF',
          padding: `${padding}px ${Math.round(padding * 0.75)}px`,
          gap: `${spacing}px`
        }}
        className="flex flex-col shrink-0"
      >
        <div className="pb-2 border-b border-orange-200">
          <h2 style={{ fontSize: `${baseSize * 1.4}px`, fontFamily: "'Merriweather', Georgia, serif" }} className="font-bold text-stone-900">
            {resume.personal.fullName || 'Candidate'}
          </h2>
          <div style={{ color: primary }} className="text-[11px] font-semibold mt-0.5">{resume.personal.jobTitle}</div>
        </div>

        <div className="space-y-1 text-[11px] text-stone-600 pb-2 border-b border-orange-200">
          {resume.personal.email && <div className="truncate">{resume.personal.email}</div>}
          {resume.personal.phone && <div>{resume.personal.phone}</div>}
          {resume.personal.location && <div>{resume.personal.location}</div>}
        </div>

        {renderTemplateSections({
          resume,
          isThumbnail,
          baseSize,
          spacing,
          primaryColor: primary,
          targetKeys: sidebarKeys,
          renderSectionHeader: (title) => (
            <h3 style={{ color: primary }} className="font-bold text-xs uppercase tracking-wider pb-0.5 mb-1 border-b border-orange-200">
              {title}
            </h3>
          )
        })}
      </div>

      <div style={{ padding: `${padding}px`, gap: `${spacing}px` }} className="flex-1 flex flex-col overflow-hidden bg-white">
        {renderTemplateSections({
          resume,
          isThumbnail,
          baseSize,
          spacing,
          primaryColor: primary,
          targetKeys: mainKeys,
          renderSectionHeader: (title) => (
            <h2 className="font-bold text-xs uppercase tracking-wider text-stone-900 pb-0.5 mb-1.5 border-b border-stone-200">
              {title}
            </h2>
          )
        })}
      </div>
    </div>
  );
};

/** 17. REACTIVE RESUME (reactive-resume) */
export const ReactiveResumeTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#0284C7';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 11.5;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 32;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 13;
  const sidebarWidth = resume.theme?.sidebarWidth || 35;

  const sidebarKeys: SectionKey[] = ['skills', 'education', 'languages', 'certifications'];
  const mainKeys: SectionKey[] = ['summary', 'experience', 'projects', 'achievements'];

  return (
    <div
      style={{
        fontFamily: "'Inter', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.4,
        color: '#0F172A'
      }}
      className="w-full h-full bg-white flex flex-row overflow-hidden text-left"
    >
      <div
        style={{
          width: `${sidebarWidth}%`,
          backgroundColor: '#F8FAFC',
          borderRight: '1px solid #E2E8F0',
          padding: `${padding}px ${Math.round(padding * 0.75)}px`,
          gap: `${spacing}px`
        }}
        className="flex flex-col shrink-0"
      >
        <div className="pb-2 border-b border-slate-200">
          <h2 style={{ fontSize: `${baseSize * 1.4}px` }} className="font-extrabold text-slate-900">
            {resume.personal.fullName || 'Candidate'}
          </h2>
          <div style={{ color: primary }} className="text-[11px] font-semibold mt-0.5">{resume.personal.jobTitle}</div>
        </div>

        <div className="space-y-1 text-[10.5px] text-slate-600 pb-2 border-b border-slate-200">
          {resume.personal.email && <div className="truncate">{resume.personal.email}</div>}
          {resume.personal.phone && <div>{resume.personal.phone}</div>}
          {resume.personal.location && <div>{resume.personal.location}</div>}
          {resume.personal.github && <div className="truncate">{resume.personal.github}</div>}
        </div>

        {renderTemplateSections({
          resume,
          isThumbnail,
          baseSize,
          spacing,
          primaryColor: primary,
          targetKeys: sidebarKeys,
          renderSectionHeader: (title) => (
            <h3 style={{ color: primary }} className="font-bold text-xs uppercase tracking-wider pb-0.5 mb-1 border-b border-slate-200">
              {title}
            </h3>
          )
        })}
      </div>

      <div style={{ padding: `${padding}px`, gap: `${spacing}px` }} className="flex-1 flex flex-col overflow-hidden">
        {renderTemplateSections({
          resume,
          isThumbnail,
          baseSize,
          spacing,
          primaryColor: primary,
          targetKeys: mainKeys,
          renderSectionHeader: (title) => (
            <h2 className="font-bold text-xs uppercase tracking-wider text-slate-900 pb-0.5 mb-1.5 border-b border-slate-200">
              {title}
            </h2>
          )
        })}
      </div>
    </div>
  );
};

/** 18. FLOWCV CLEAN (flowcv) */
export const FlowCvTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#0284C7';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 36;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 16;

  return (
    <div
      style={{
        fontFamily: "'Plus Jakarta Sans', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.45,
        padding: `${padding}px`,
        color: '#1E293B'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="flex items-center gap-4 pb-3 mb-2 border-b border-slate-200">
        {renderAvatar(resume.personal.fullName, isThumbnail ? 36 : 60, resume.personal.photoUrl)}
        <div className="flex-1 min-w-0">
          <h1 style={{ fontSize: `${baseSize * 1.85}px` }} className="font-extrabold text-slate-900 tracking-tight">
            {resume.personal.fullName || 'Candidate Name'}
          </h1>
          {resume.personal.jobTitle && (
            <div style={{ color: primary }} className="text-xs font-semibold mt-0.5">
              {resume.personal.jobTitle}
            </div>
          )}
          <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-3">
            {resume.personal.email && <span>{resume.personal.email}</span>}
            {resume.personal.phone && <span>· {resume.personal.phone}</span>}
            {resume.personal.location && <span>· {resume.personal.location}</span>}
          </div>
        </div>
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        renderSectionHeader: (title) => (
          <h2 className="font-bold text-xs uppercase tracking-wider text-slate-900 pb-1 mb-2 border-b border-slate-200">
            {title}
          </h2>
        )
      })}
    </div>
  );
};

/** 19. MYPERFECTRESUME TIMELINE (myperfectresume-timeline) */
export const MyPerfectResumeTimelineTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#0284C7';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 12;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 36;
  const spacing = isThumbnail ? 6 : resume.theme?.sectionSpacing || 15;

  return (
    <div
      style={{
        fontFamily: "'Inter', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.42,
        padding: `${padding}px`,
        color: '#1E293B'
      }}
      className="w-full h-full bg-white flex flex-col overflow-hidden text-left"
    >
      <div className="pb-3 mb-2 border-b-2" style={{ borderColor: primary }}>
        <h1 style={{ fontSize: `${baseSize * 1.9}px` }} className="font-black text-slate-900">
          {resume.personal.fullName || 'Candidate Name'}
        </h1>
        {resume.personal.jobTitle && (
          <div style={{ color: primary }} className="text-xs font-bold uppercase tracking-wider mt-0.5">
            {resume.personal.jobTitle}
          </div>
        )}
        <div className="text-[11px] text-slate-600 mt-1 flex flex-wrap gap-x-3">
          {resume.personal.email && <span>{resume.personal.email}</span>}
          {resume.personal.phone && <span>· {resume.personal.phone}</span>}
          {resume.personal.location && <span>· {resume.personal.location}</span>}
        </div>
      </div>

      {renderTemplateSections({
        resume,
        isThumbnail,
        baseSize,
        spacing,
        primaryColor: primary,
        timelineTrack: true,
        renderSectionHeader: (title) => (
          <div style={{ color: primary, borderColor: primary }} className="border-b-2 pb-0.5 mb-2 font-black uppercase text-xs tracking-wider">
            {title}
          </div>
        )
      })}
    </div>
  );
};

/** 20. LIVECAREER COMPACT (livecareer-compact) */
export const LiveCareerCompactTemplate: React.FC<TemplateProps> = ({ resume, isThumbnail }) => {
  const primary = resume.theme?.primaryColor || '#1E293B';
  const baseSize = isThumbnail ? 6 : resume.theme?.fontSize || 11.5;
  const padding = isThumbnail ? 12 : resume.theme?.margin || 30;
  const spacing = isThumbnail ? 5 : resume.theme?.sectionSpacing || 12;
  const sidebarWidth = resume.theme?.sidebarWidth || 33;

  const sidebarKeys: SectionKey[] = ['education', 'skills', 'languages', 'certifications'];
  const mainKeys: SectionKey[] = ['summary', 'experience', 'projects'];

  return (
    <div
      style={{
        fontFamily: "'Inter', sans-serif",
        fontSize: `${baseSize}px`,
        lineHeight: 1.35,
        color: '#0F172A'
      }}
      className="w-full h-full bg-white flex flex-row overflow-hidden text-left"
    >
      <div
        style={{
          width: `${sidebarWidth}%`,
          backgroundColor: '#F1F5F9',
          borderRight: '1px solid #CBD5E1',
          padding: `${padding}px ${Math.round(padding * 0.75)}px`,
          gap: `${spacing}px`
        }}
        className="flex flex-col shrink-0"
      >
        <div className="pb-2 border-b border-slate-300">
          <h2 style={{ fontSize: `${baseSize * 1.3}px` }} className="font-extrabold text-slate-900">
            {resume.personal.fullName || 'Candidate'}
          </h2>
          <div className="text-[11px] font-semibold text-slate-600 mt-0.5">{resume.personal.jobTitle}</div>
        </div>

        <div className="space-y-1 text-[10.5px] text-slate-600 pb-2 border-b border-slate-300">
          {resume.personal.email && <div className="truncate">{resume.personal.email}</div>}
          {resume.personal.phone && <div>{resume.personal.phone}</div>}
          {resume.personal.location && <div>{resume.personal.location}</div>}
        </div>

        {renderTemplateSections({
          resume,
          isThumbnail,
          baseSize,
          spacing,
          primaryColor: primary,
          targetKeys: sidebarKeys,
          renderSectionHeader: (title) => (
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-900 pb-0.5 mb-1 border-b border-slate-300">
              {title}
            </h3>
          )
        })}
      </div>

      <div style={{ padding: `${padding}px`, gap: `${spacing}px` }} className="flex-1 flex flex-col overflow-hidden">
        {renderTemplateSections({
          resume,
          isThumbnail,
          baseSize,
          spacing,
          primaryColor: primary,
          targetKeys: mainKeys,
          renderSectionHeader: (title) => (
            <h2 className="font-bold text-xs uppercase tracking-wider text-slate-900 pb-0.5 mb-1.5 border-b border-slate-300">
              {title}
            </h2>
          )
        })}
      </div>
    </div>
  );
};

// ================= BACKWARDS COMPATIBILITY ALIASES =================
export const ModernTemplate = NovoresumeTemplate;
export const ProfessionalTemplate = WordClassicTemplate;
export const MinimalTemplate = GoogleDocsSpearmintTemplate;
export const CreativeTemplate = CanvaCleanTemplate;
export const ExecutiveTemplate = ReziAtsTemplate;
export const ATSFriendlyTemplate = ReziAtsTemplate;
export const ATSModernSWETemplate = JakesResumeTemplate;
export const AquaHeaderTemplate = EnhancvTemplate;
export const BlushSidebarTemplate = KickresumeTemplate;

// ================= DISPATCHER COMPONENT =================
export const ResumeTemplateRenderer: React.FC<TemplateProps> = ({ resume, isThumbnail, onUpdateSidebarWidth }) => {
  switch (resume.templateId) {
    case 'ms-word':
      return <WordClassicTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'google-docs-spearmint':
      return <GoogleDocsSpearmintTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'rezi-compact':
      return <ReziAtsTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'novoresume':
      return <NovoresumeTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'resume-io':
      return <ResumeIoTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'zety':
      return <ZetyTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'enhancv':
      return <EnhancvTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'kickresume':
      return <KickresumeTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'jakes-resume':
      return <JakesResumeTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'canva-clean':
      return <CanvaCleanTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;

    // 11-20
    case 'adobe-express':
      return <AdobeExpressTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'venngage':
      return <VenngageTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'resume-genius':
      return <ResumeGeniusTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'visme':
      return <VismeTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'figma-portfolio':
      return <FigmaPortfolioTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'creative-market':
      return <CreativeMarketTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'reactive-resume':
      return <ReactiveResumeTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'flowcv':
      return <FlowCvTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'myperfectresume-timeline':
      return <MyPerfectResumeTimelineTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'livecareer-compact':
      return <LiveCareerCompactTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;

    // Legacy template ID aliases
    case 'professional':
      return <WordClassicTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'minimal':
      return <GoogleDocsSpearmintTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'creative':
      return <CanvaCleanTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'executive':
    case 'ats':
      return <ReziAtsTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'ats-modern':
      return <JakesResumeTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'aqua-header':
      return <EnhancvTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'blush-sidebar':
      return <KickresumeTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
    case 'modern':
    default:
      return <WordClassicTemplate resume={resume} isThumbnail={isThumbnail} onUpdateSidebarWidth={onUpdateSidebarWidth} />;
  }
};
