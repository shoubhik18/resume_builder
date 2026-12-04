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

const RAIL_KEYS: SectionKey[] = ['skills', 'education', 'languages', 'certifications'];
const MAIN_KEYS: SectionKey[] = [
  'summary',
  'experience',
  'internships',
  'projects',
  'achievements',
  'interests',
  'references',
];

/** Resume Genius: full-width header + main left / thin right rail. */
export function RightRailPdfDocument({ resume }: { resume: BuilderResume }) {
  const margin = Math.max(24, themeMarginPt(resume) - 4);
  const fontSize = themeFontSizePt(resume);
  const accent = primaryColor(resume, '#0369A1');
  const railWidth = 32;

  const styles = StyleSheet.create({
    page: {
      fontFamily: themeFontFamily(resume),
      fontSize,
      lineHeight: themeLineHeight(resume),
      backgroundColor: '#FFFFFF',
      color: '#1E293B',
      paddingTop: margin,
      paddingBottom: margin,
      paddingHorizontal: margin,
    },
    header: {
      marginBottom: 10,
      paddingBottom: 8,
      borderBottomWidth: 2,
      borderBottomColor: accent,
    },
    name: {
      fontSize: 18,
      fontWeight: 700,
      color: accent,
    },
    title: {
      fontSize: 10,
      fontWeight: 600,
      color: '#334155',
      marginTop: 2,
    },
    contacts: {
      fontSize: 8,
      color: '#64748B',
      marginTop: 4,
    },
    bodyRow: {
      flexDirection: 'row',
    },
    main: {
      flex: 1,
      paddingRight: 10,
    },
    rail: {
      width: `${railWidth}%`,
      paddingLeft: 10,
      borderLeftWidth: 1,
      borderLeftColor: '#E2E8F0',
    },
  });

  const contacts = contactLine(resume);
  const customKeys = (resume.sectionOrder || []).filter(
    (k) =>
      typeof k === 'string' &&
      (k.startsWith('custom-') || k === 'leadership' || k === 'volunteer' || k === 'publications')
  ) as SectionKey[];

  return (
    <Document
      title={resume.title || resume.personal.fullName || 'Resume'}
      author={resume.personal.fullName || 'Candidate'}
      creator="GetHired"
      language="en"
    >
      <Page size="A4" style={styles.page} wrap>
        <KeepTogether style={styles.header}>
          <Text style={styles.name}>{resume.personal.fullName || 'Candidate'}</Text>
          {resume.personal.jobTitle ? (
            <Text style={styles.title}>{resume.personal.jobTitle}</Text>
          ) : null}
          {contacts ? <Text style={styles.contacts}>{contacts}</Text> : null}
        </KeepTogether>
        <View style={styles.bodyRow}>
          <View style={styles.main}>
            <ResumeSections
              resume={resume}
              targetKeys={[...MAIN_KEYS, ...customKeys]}
              headerVariant="accent"
              accentColor={accent}
            />
          </View>
          <View style={styles.rail}>
            <ResumeSections
              resume={resume}
              targetKeys={RAIL_KEYS}
              headerVariant="accent"
              accentColor={accent}
            />
          </View>
        </View>
      </Page>
    </Document>
  );
}
