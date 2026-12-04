import React from 'react';
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { BuilderResume } from '@/types/resume';
import {
  contactLine,
  primaryColor,
  themeFontFamily,
  themeFontSizePt,
  themeLineHeight,
  themeMarginPt,
} from '../shared';
import { ResumeSections } from '../sections';

/** Compact ATS / Rezi banded headers (Jake uses darker rules). */
export function CompactPdfDocument({
  resume,
  banded = true,
}: {
  resume: BuilderResume;
  banded?: boolean;
}) {
  const margin = Math.max(24, themeMarginPt(resume) - 4);
  const fontSize = Math.min(9.5, themeFontSizePt(resume));
  const accent = primaryColor(resume, '#0F172A');
  const isJake = resume.templateId === 'jakes-resume' || resume.templateId === 'ats-modern';

  const styles = StyleSheet.create({
    page: {
      fontFamily: themeFontFamily(resume),
      fontSize,
      lineHeight: themeLineHeight(resume),
      paddingTop: margin,
      paddingBottom: margin,
      paddingHorizontal: margin,
      color: '#1E293B',
      backgroundColor: '#FFFFFF',
    },
    header: {
      marginBottom: 8,
      alignItems: 'center',
    },
    name: {
      fontSize: isJake ? 15 : 14,
      fontWeight: 700,
      color: accent,
      textTransform: 'uppercase',
      letterSpacing: 1.2,
      textAlign: 'center',
    },
    title: {
      fontSize: 9,
      fontWeight: 600,
      color: '#334155',
      marginTop: 2,
      textAlign: 'center',
    },
    contacts: {
      fontSize: 8,
      color: '#64748B',
      marginTop: 3,
      textAlign: 'center',
    },
  });

  const contacts = contactLine(resume);

  return (
    <Document
      title={resume.title || resume.personal.fullName || 'Resume'}
      author={resume.personal.fullName || 'Candidate'}
      creator="GetHired"
      language="en"
    >
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.header} wrap={false}>
          <Text style={styles.name}>{resume.personal.fullName || 'Candidate'}</Text>
          {resume.personal.jobTitle ? (
            <Text style={styles.title}>{resume.personal.jobTitle}</Text>
          ) : null}
          {contacts ? <Text style={styles.contacts}>{contacts}</Text> : null}
        </View>
        <ResumeSections
          resume={resume}
          headerVariant={banded ? 'band' : 'accent'}
          accentColor={accent}
        />
      </Page>
    </Document>
  );
}
