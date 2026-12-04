import React from 'react';
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { BuilderResume, SectionKey } from '@/types/resume';
import { KeepTogether } from '../alignment';
import {
  contactLine,
  primaryColor,
  themeFontFamily,
  themeFontSizePt,
  themeLineHeight,
  themeMarginPt,
} from '../shared';
import { ResumeSections } from '../sections';

const SIDEBAR_KEYS: SectionKey[] = ['skills', 'education', 'languages', 'certifications'];
const MAIN_KEYS: SectionKey[] = [
  'summary',
  'experience',
  'internships',
  'projects',
  'achievements',
  'interests',
  'references',
];

function sidebarBackgroundFor(templateId?: string, override?: string): string {
  if (override) return override;
  switch (templateId) {
    case 'creative-market':
      return '#F5EBE6';
    case 'livecareer-compact':
      return '#F1F5F9';
    case 'reactive-resume':
      return '#F8FAFC';
    case 'adobe-express':
    default:
      return '#FFF1F2';
  }
}

function customSectionKeys(resume: BuilderResume): SectionKey[] {
  return (resume.sectionOrder || []).filter(
    (k) =>
      typeof k === 'string' &&
      (k.startsWith('custom-') || k === 'leadership' || k === 'volunteer' || k === 'publications')
  ) as SectionKey[];
}

/** Adobe Express / Creative Market / LiveCareer light sidebar. */
export function TwoColumnPdfDocument({
  resume,
  sidebarBg,
}: {
  resume: BuilderResume;
  sidebarBg?: string;
}) {
  const margin = Math.max(22, themeMarginPt(resume) - 6);
  const fontSize = themeFontSizePt(resume);
  const accent = primaryColor(
    resume,
    resume.templateId === 'livecareer-compact' ? '#334155' : '#E11D48'
  );
  const sidebarWidthPct = Math.min(45, Math.max(28, resume.theme?.sidebarWidth || 34));
  const bg = sidebarBackgroundFor(resume.templateId, sidebarBg);

  const styles = StyleSheet.create({
    page: {
      fontFamily: themeFontFamily(resume),
      fontSize,
      lineHeight: themeLineHeight(resume),
      flexDirection: 'row',
      backgroundColor: '#FFFFFF',
      color: '#1E293B',
      paddingTop: margin,
      paddingBottom: margin,
    },
    sidebarRail: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      width: `${sidebarWidthPct}%`,
      backgroundColor: bg,
    },
    sidebar: {
      width: `${sidebarWidthPct}%`,
      paddingHorizontal: margin * 0.7,
    },
    main: {
      flex: 1,
      paddingHorizontal: margin,
    },
    name: {
      fontSize: 13,
      fontWeight: 700,
      color: '#0F172A',
      textAlign: 'center',
      marginBottom: 2,
    },
    title: {
      fontSize: 8.5,
      fontWeight: 600,
      color: accent,
      textAlign: 'center',
      marginBottom: 6,
    },
    contactBlock: {
      fontSize: 7.5,
      color: '#475569',
      textAlign: 'center',
      marginBottom: 10,
      lineHeight: 1.4,
    },
  });

  const contacts = contactLine(resume).replace(/ {2}\| {2}/g, '\n');

  return (
    <Document
      title={resume.title || resume.personal.fullName || 'Resume'}
      author={resume.personal.fullName || 'Candidate'}
      creator="GetHired"
      language="en"
    >
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.sidebarRail} fixed />
        <View style={styles.sidebar}>
          <KeepTogether>
            <Text style={styles.name}>{resume.personal.fullName || 'Candidate'}</Text>
            {resume.personal.jobTitle ? (
              <Text style={styles.title}>{resume.personal.jobTitle}</Text>
            ) : null}
            {contacts ? <Text style={styles.contactBlock}>{contacts}</Text> : null}
          </KeepTogether>
          <ResumeSections
            resume={resume}
            targetKeys={SIDEBAR_KEYS}
            headerVariant="sidebar"
            accentColor={accent}
          />
        </View>
        <View style={styles.main}>
          <ResumeSections
            resume={resume}
            targetKeys={[...MAIN_KEYS, ...customSectionKeys(resume)]}
            headerVariant="accent"
            accentColor={accent}
          />
        </View>
      </Page>
    </Document>
  );
}

/** True Venngage dark left rail with light text. */
export function DarkSidebarPdfDocument({ resume }: { resume: BuilderResume }) {
  const margin = Math.max(22, themeMarginPt(resume) - 6);
  const fontSize = themeFontSizePt(resume);
  const accent = primaryColor(resume, '#38BDF8');
  const sidebarWidthPct = Math.min(42, Math.max(30, resume.theme?.sidebarWidth || 34));

  const styles = StyleSheet.create({
    page: {
      fontFamily: themeFontFamily(resume),
      fontSize,
      lineHeight: themeLineHeight(resume),
      flexDirection: 'row',
      backgroundColor: '#FFFFFF',
      color: '#1E293B',
      paddingTop: margin,
      paddingBottom: margin,
    },
    sidebarRail: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      width: `${sidebarWidthPct}%`,
      backgroundColor: '#0F172A',
    },
    sidebar: {
      width: `${sidebarWidthPct}%`,
      paddingHorizontal: margin * 0.7,
    },
    main: {
      flex: 1,
      paddingHorizontal: margin,
    },
    name: {
      fontSize: 13,
      fontWeight: 700,
      color: '#F8FAFC',
      textAlign: 'center',
      marginBottom: 2,
    },
    title: {
      fontSize: 8.5,
      fontWeight: 600,
      color: accent,
      textAlign: 'center',
      marginBottom: 6,
    },
    contactBlock: {
      fontSize: 7.5,
      color: '#94A3B8',
      textAlign: 'center',
      marginBottom: 10,
      lineHeight: 1.4,
    },
  });

  const contacts = contactLine(resume).replace(/ {2}\| {2}/g, '\n');

  return (
    <Document
      title={resume.title || resume.personal.fullName || 'Resume'}
      author={resume.personal.fullName || 'Candidate'}
      creator="GetHired"
      language="en"
    >
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.sidebarRail} fixed />
        <View style={styles.sidebar}>
          <KeepTogether>
            <Text style={styles.name}>{resume.personal.fullName || 'Candidate'}</Text>
            {resume.personal.jobTitle ? (
              <Text style={styles.title}>{resume.personal.jobTitle}</Text>
            ) : null}
            {contacts ? <Text style={styles.contactBlock}>{contacts}</Text> : null}
          </KeepTogether>
          <ResumeSections
            resume={resume}
            targetKeys={SIDEBAR_KEYS}
            headerVariant="sidebarDark"
            accentColor={accent}
            lightText
          />
        </View>
        <View style={styles.main}>
          <ResumeSections
            resume={resume}
            targetKeys={[...MAIN_KEYS, ...customSectionKeys(resume)]}
            headerVariant="accent"
            accentColor={accent}
          />
        </View>
      </Page>
    </Document>
  );
}
