import React from 'react';
import { Link, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { BuilderResume, SectionKey } from '@/types/resume';
import {
  Bullets,
  EntryRow,
  KeepTogether,
  SectionBlock,
  type HeaderVariant,
  type PdfStyle,
} from './alignment';
import {
  formatDateRange,
  getSectionTitle,
  getVisibleSections,
  sortedExperience,
  themeFontSizePt,
  themeLineHeight,
  themeSectionSpacingPt,
  splitEducationDegreeAndSchool,
  normalizeEducationDetailsLine,
} from './shared';

const styles = StyleSheet.create({
  body: {
    fontSize: 9.5,
    lineHeight: 1.4,
    color: '#334155',
  },
  bodyLight: {
    fontSize: 9.5,
    lineHeight: 1.4,
    color: '#CBD5E1',
  },
  entry: {
    marginBottom: 6,
  },
  entryEducation: {
    marginBottom: 3,
  },
  educationSchool: {
    fontSize: 9.5,
    fontWeight: 700,
    color: '#0F172A',
    lineHeight: 1.25,
  },
  entryTitle: {
    fontSize: 10,
    fontWeight: 700,
    color: '#0F172A',
  },
  entryTitleLight: {
    fontSize: 10,
    fontWeight: 700,
    color: '#F8FAFC',
  },
  entrySub: {
    fontSize: 9.5,
    fontWeight: 400,
    color: '#475569',
  },
  entrySubLight: {
    fontSize: 9.5,
    fontWeight: 400,
    color: '#94A3B8',
  },
  meta: {
    fontSize: 8.5,
    color: '#64748B',
    marginTop: 2,
  },
  metaLight: {
    fontSize: 8.5,
    color: '#94A3B8',
    marginTop: 2,
  },
  skillLine: {
    fontSize: 9.5,
    lineHeight: 1.4,
    color: '#334155',
    marginBottom: 2,
  },
  skillLineLight: {
    fontSize: 9.5,
    lineHeight: 1.4,
    color: '#CBD5E1',
    marginBottom: 2,
  },
  skillLabel: {
    fontWeight: 700,
    color: '#0F172A',
  },
  skillLabelLight: {
    fontWeight: 700,
    color: '#F1F5F9',
  },
  link: {
    fontSize: 8.5,
    color: '#0284C7',
    marginTop: 1,
  },
});

interface EntryStyles {
  bodyStyle?: PdfStyle;
  titleStyle?: PdfStyle;
  subStyle?: PdfStyle;
  metaStyle?: PdfStyle;
  bulletStyle?: PdfStyle;
}

/**
 * Entry that can split across pages between bullets, but keeps
 * title (+ optional first content line) together via KeepTogether.
 */
function ExperienceEntry({
  exp,
  entryStyles,
}: {
  exp: {
    id: string;
    jobTitle: string;
    company?: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    isCurrent?: boolean;
    description?: string;
    bullets?: string[];
  };
  entryStyles?: EntryStyles;
}) {
  const bodyStyle = entryStyles?.bodyStyle || styles.body;
  const titleStyle = entryStyles?.titleStyle || styles.entryTitle;
  const subStyle = entryStyles?.subStyle || styles.entrySub;
  const metaStyle = entryStyles?.metaStyle || styles.meta;
  const bulletStyle = entryStyles?.bulletStyle;

  const date =
    exp.startDate || exp.endDate || exp.isCurrent
      ? formatDateRange(exp.startDate, exp.endDate, exp.isCurrent)
      : null;
  const bullets = (exp.bullets || []).filter(Boolean);
  const firstBullet = bullets[0];
  const restBullets = bullets.slice(1);

  return (
    <View style={styles.entry} wrap>
      <KeepTogether>
        <EntryRow
          date={date}
          title={
            <Text style={titleStyle}>
              {exp.jobTitle}
              {exp.company ? <Text style={subStyle}> · {exp.company}</Text> : null}
              {exp.location ? <Text style={metaStyle}> ({exp.location})</Text> : null}
            </Text>
          }
        />
        {exp.description && bullets.length === 0 ? <Text style={bodyStyle}>{exp.description}</Text> : null}
        {firstBullet ? <Bullets items={[firstBullet]} style={bulletStyle} /> : null}
      </KeepTogether>
      {restBullets.length ? <Bullets items={restBullets} style={bulletStyle} /> : null}
    </View>
  );
}

function EducationEntry({
  edu,
  entryStyles,
}: {
  edu: {
    id: string;
    degree: string;
    fieldOfStudy?: string;
    institution?: string;
    startDate?: string;
    endDate?: string;
    isCurrent?: boolean;
    details?: string;
  };
  entryStyles?: EntryStyles;
}) {
  const titleStyle = entryStyles?.titleStyle || styles.entryTitle;
  const metaStyle = entryStyles?.metaStyle || styles.meta;

  const { degree, institution } = splitEducationDegreeAndSchool(edu.degree, edu.institution);
  const details = normalizeEducationDetailsLine(edu.details);

  const date =
    edu.startDate || edu.endDate || edu.isCurrent
      ? formatDateRange(edu.startDate, edu.endDate, edu.isCurrent)
      : null;

  const schoolStyle = entryStyles?.subStyle
    ? [styles.educationSchool, entryStyles.subStyle, { fontWeight: 700 as const }]
    : styles.educationSchool;

  return (
    <View style={styles.entryEducation} wrap>
      <KeepTogether>
        <EntryRow
          date={date}
          title={
            <Text style={titleStyle}>
              {degree}
              {edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ''}
            </Text>
          }
        />
        {institution ? <Text style={schoolStyle}>{institution}</Text> : null}
        {details ? <Text style={[metaStyle, { marginTop: 1 }]}>{details}</Text> : null}
      </KeepTogether>
    </View>
  );
}

function ProjectEntry({
  proj,
  entryStyles,
}: {
  proj: {
    id: string;
    title: string;
    role?: string;
    link?: string;
    startDate?: string;
    endDate?: string;
    isOngoing?: boolean;
    description?: string;
    bullets?: string[];
    technologies?: string[];
    organization?: string;
  };
  entryStyles?: EntryStyles;
}) {
  const bodyStyle = entryStyles?.bodyStyle || styles.body;
  const titleStyle = entryStyles?.titleStyle || styles.entryTitle;
  const subStyle = entryStyles?.subStyle || styles.entrySub;
  const metaStyle = entryStyles?.metaStyle || styles.meta;
  const bulletStyle = entryStyles?.bulletStyle;

  const date =
    proj.startDate || proj.endDate
      ? formatDateRange(proj.startDate, proj.endDate, proj.isOngoing)
      : null;
  const bullets = (proj.bullets || []).filter(Boolean);
  const firstBullet = bullets[0];
  const restBullets = bullets.slice(1);

  return (
    <View style={styles.entry} wrap>
      <KeepTogether>
        <EntryRow
          date={date}
          title={
            <Text style={titleStyle}>
              {proj.title}
              {proj.role && proj.role !== proj.organization ? <Text style={subStyle}> · {proj.role}</Text> : null}
            </Text>
          }
        />
        {proj.organization ? <Text style={metaStyle}>{proj.organization}</Text> : null}
        {proj.link ? (
          <Link src={proj.link} style={styles.link}>
            {proj.link.replace(/^https?:\/\//, '')}
          </Link>
        ) : null}
        {proj.description && bullets.length === 0 ? (
          <Text style={bodyStyle}>{proj.description}</Text>
        ) : null}
        {firstBullet ? <Bullets items={[firstBullet]} style={bulletStyle} /> : null}
      </KeepTogether>
      {restBullets.length ? <Bullets items={restBullets} style={bulletStyle} /> : null}
      {proj.technologies?.length ? (
        <Text style={metaStyle} wrap={false}>
          <Text style={styles.skillLabel}>Technologies: </Text>
          {proj.technologies.join(', ')}
        </Text>
      ) : null}
    </View>
  );
}

export function ResumeSections({
  resume,
  targetKeys,
  headerVariant = 'classic',
  accentColor,
  lightText = false,
}: {
  resume: BuilderResume;
  targetKeys?: SectionKey[];
  headerVariant?: HeaderVariant;
  accentColor?: string;
  /** Use light text colors (dark sidebar). */
  lightText?: boolean;
}) {
  const visible = getVisibleSections(resume, targetKeys);
  const sectionSpacing = themeSectionSpacingPt(resume);
  const baseSize = themeFontSizePt(resume);
  const lineHeight = themeLineHeight(resume);

  const bodyStyle: PdfStyle = {
    fontSize: baseSize,
    lineHeight,
    color: lightText ? '#CBD5E1' : '#334155',
  };
  const titleStyle: PdfStyle = {
    fontSize: baseSize + 0.5,
    fontWeight: 700,
    color: lightText ? '#F8FAFC' : '#0F172A',
  };
  const subStyle: PdfStyle = {
    fontSize: baseSize,
    fontWeight: 400,
    color: lightText ? '#94A3B8' : '#475569',
  };
  const metaStyle: PdfStyle = {
    fontSize: Math.max(7, baseSize - 1),
    color: lightText ? '#94A3B8' : '#64748B',
    marginTop: 2,
  };
  const skillStyle: PdfStyle = {
    fontSize: baseSize,
    lineHeight,
    color: lightText ? '#CBD5E1' : '#334155',
    marginBottom: 2,
  };
  const skillLabelStyle: PdfStyle = {
    fontWeight: 700,
    color: lightText ? '#F1F5F9' : '#0F172A',
  };
  const bulletStyle: PdfStyle = {
    fontSize: baseSize,
    lineHeight,
    color: lightText ? '#CBD5E1' : '#334155',
  };

  const entryStyles: EntryStyles = {
    bodyStyle,
    titleStyle,
    subStyle,
    metaStyle,
    bulletStyle,
  };

  return (
    <>
      {visible.map((key) => {
        if (key === 'personal') return null;

        if (key === 'summary') {
          if (!resume.summary?.trim()) return null;
          return (
            <SectionBlock
              key={key}
              title={getSectionTitle(resume, 'summary')}
              variant={headerVariant}
              color={accentColor}
              spacing={sectionSpacing}
            >
              <Text style={bodyStyle}>{resume.summary}</Text>
            </SectionBlock>
          );
        }

        if (key === 'experience' || key === 'internships') {
          const entries = sortedExperience(resume, key === 'internships');
          if (!entries.length) return null;
          return (
            <SectionBlock
              key={key}
              title={getSectionTitle(resume, key)}
              variant={headerVariant}
              color={accentColor}
              spacing={sectionSpacing}
            >
              {entries.map((exp) => (
                <ExperienceEntry key={exp.id} exp={exp} entryStyles={entryStyles} />
              ))}
            </SectionBlock>
          );
        }

        if (key === 'education') {
          if (!resume.education?.length) return null;
          return (
            <SectionBlock
              key={key}
              title={getSectionTitle(resume, 'education')}
              variant={headerVariant}
              color={accentColor}
              spacing={sectionSpacing}
            >
              {resume.education.map((edu) => {
                const { degree, institution } = splitEducationDegreeAndSchool(
                  edu.degree,
                  edu.institution
                );
                const details = normalizeEducationDetailsLine(edu.details);
                return lightText ? (
                  <View key={edu.id} style={styles.entryEducation} wrap>
                    <KeepTogether>
                      <Text style={titleStyle}>
                        {degree}
                        {edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ''}
                      </Text>
                      {institution ? (
                        <Text style={[styles.educationSchool, { color: '#F8FAFC' }]}>{institution}</Text>
                      ) : null}
                      {(edu.startDate || edu.endDate || edu.isCurrent) && (
                        <Text style={[metaStyle, { marginTop: 1 }]}>
                          {formatDateRange(edu.startDate, edu.endDate, edu.isCurrent)}
                        </Text>
                      )}
                      {details ? <Text style={[metaStyle, { marginTop: 1 }]}>{details}</Text> : null}
                    </KeepTogether>
                  </View>
                ) : (
                  <EducationEntry key={edu.id} edu={edu} entryStyles={entryStyles} />
                );
              })}
            </SectionBlock>
          );
        }

        if (key === 'projects') {
          if (!resume.projects?.length) return null;
          return (
            <SectionBlock
              key={key}
              title={getSectionTitle(resume, 'projects')}
              variant={headerVariant}
              color={accentColor}
              spacing={sectionSpacing}
            >
              {resume.projects.map((proj) => (
                <ProjectEntry key={proj.id} proj={proj} entryStyles={entryStyles} />
              ))}
            </SectionBlock>
          );
        }

        if (key === 'skills') {
          const groups = (resume.skills || []).filter((g) => g.skills?.length);
          if (!groups.length) return null;
          return (
            <SectionBlock
              key={key}
              title={getSectionTitle(resume, 'skills')}
              variant={headerVariant}
              color={accentColor}
              spacing={sectionSpacing}
            >
              {groups.map((g) => (
                <Text key={g.id} style={skillStyle} wrap>
                  <Text style={skillLabelStyle}>{g.name}: </Text>
                  {g.skills.join(', ')}
                </Text>
              ))}
            </SectionBlock>
          );
        }

        if (key === 'certifications') {
          if (!resume.certifications?.length) return null;
          return (
            <SectionBlock
              key={key}
              title={getSectionTitle(resume, 'certifications')}
              variant={headerVariant}
              color={accentColor}
              spacing={sectionSpacing}
            >
              {resume.certifications.map((c) => (
                <KeepTogether key={c.id} style={styles.entry}>
                  <Text style={titleStyle}>
                    {c.name}
                    {c.issuer ? <Text style={subStyle}> · {c.issuer}</Text> : null}
                    {c.date ? <Text style={metaStyle}> ({c.date})</Text> : null}
                  </Text>
                </KeepTogether>
              ))}
            </SectionBlock>
          );
        }

        if (key === 'languages') {
          if (!resume.languages?.length) return null;
          return (
            <SectionBlock
              key={key}
              title={getSectionTitle(resume, 'languages')}
              variant={headerVariant}
              color={accentColor}
              spacing={sectionSpacing}
            >
              <Text style={bodyStyle}>
                {resume.languages
                  .map((l) => `${l.language}${l.proficiency ? ` (${l.proficiency})` : ''}`)
                  .join(' · ')}
              </Text>
            </SectionBlock>
          );
        }

        if (key === 'achievements') {
          if (!resume.achievements?.length) return null;
          return (
            <SectionBlock
              key={key}
              title={getSectionTitle(resume, 'achievements')}
              variant={headerVariant}
              color={accentColor}
              spacing={sectionSpacing}
            >
              {resume.achievements.map((a) => (
                <KeepTogether key={a.id} style={styles.entry}>
                  <Text style={titleStyle}>
                    {a.title}
                    {a.date ? <Text style={metaStyle}> ({a.date})</Text> : null}
                  </Text>
                  {a.description ? <Text style={bodyStyle}>{a.description}</Text> : null}
                </KeepTogether>
              ))}
            </SectionBlock>
          );
        }

        if (key === 'interests') {
          if (!resume.interests?.trim()) return null;
          return (
            <SectionBlock
              key={key}
              title={getSectionTitle(resume, 'interests')}
              variant={headerVariant}
              color={accentColor}
              spacing={sectionSpacing}
            >
              <Text style={bodyStyle}>{resume.interests}</Text>
            </SectionBlock>
          );
        }

        if (key === 'references') {
          if (!resume.references?.length) return null;
          return (
            <SectionBlock
              key={key}
              title={getSectionTitle(resume, 'references')}
              variant={headerVariant}
              color={accentColor}
              spacing={sectionSpacing}
            >
              {resume.references.map((r) => (
                <KeepTogether key={r.id} style={styles.entry}>
                  <Text style={titleStyle}>
                    {r.name}
                    {r.jobTitle ? <Text style={subStyle}> · {r.jobTitle}</Text> : null}
                    {r.company ? <Text style={metaStyle}> · {r.company}</Text> : null}
                  </Text>
                  <Text style={metaStyle}>
                    {[r.email, r.phone].filter(Boolean).join(' · ')}
                  </Text>
                </KeepTogether>
              ))}
            </SectionBlock>
          );
        }

        if (
          typeof key === 'string' &&
          (key.startsWith('custom-') ||
            key === 'leadership' ||
            key === 'volunteer' ||
            key === 'publications')
        ) {
          const cs = resume.customSections?.find((c) => c.id === key);
          if (!cs) return null;
          const items = cs.items?.filter(Boolean) || [];
          if (!cs.content?.trim() && !items.length) return null;
          const firstItem = items[0];
          const restItems = items.slice(1);
          return (
            <SectionBlock
              key={key}
              title={getSectionTitle(resume, key)}
              variant={headerVariant}
              color={accentColor}
              spacing={sectionSpacing}
            >
              <KeepTogether>
                {cs.content?.trim() ? <Text style={bodyStyle}>{cs.content}</Text> : null}
                {firstItem ? <Bullets items={[firstItem]} style={bulletStyle} /> : null}
              </KeepTogether>
              {restItems.length ? <Bullets items={restItems} style={bulletStyle} /> : null}
            </SectionBlock>
          );
        }

        return null;
      })}
    </>
  );
}
