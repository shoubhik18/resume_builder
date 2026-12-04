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

export type ClassicVariant = 'centered' | 'accentLeft';

/** Classic Word-style or Spearmint/Zety left-accent single column. */
export function ClassicPdfDocument({
  resume,
  variant = 'centered',
}: {
  resume: BuilderResume;
  variant?: ClassicVariant;
}) {
  const margin = themeMarginPt(resume);
  const fontSize = themeFontSizePt(resume);
  const accent = primaryColor(resume, variant === 'accentLeft' ? '#059669' : '#0F172A');
  const isLeft = variant === 'accentLeft';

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
      textAlign: isLeft ? 'left' : 'center',
      marginBottom: 10,
      paddingBottom: 6,
      borderBottomWidth: isLeft ? 2 : 1,
      borderBottomColor: isLeft ? accent : '#1E293B',
    },
    name: {
      fontSize: isLeft ? 16 : 18,
      fontWeight: 700,
      color: isLeft ? accent : '#0F172A',
      letterSpacing: isLeft ? 0 : 0.3,
    },
    title: {
      fontSize: 10,
      fontWeight: 600,
      color: '#334155',
      textTransform: isLeft ? 'none' : 'uppercase',
      letterSpacing: isLeft ? 0 : 0.8,
      marginTop: 3,
    },
    contacts: {
      fontSize: 8.5,
      color: '#475569',
      marginTop: 4,
    },
  });

  const contacts = contactLine(resume);

  return (
    <Document
      title={resume.title || resume.personal.fullName || 'Resume'}
      author={resume.personal.fullName || 'Candidate'}
      subject="Resume"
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
          headerVariant={isLeft ? 'accent' : 'classic'}
          accentColor={isLeft ? accent : undefined}
        />
      </Page>
    </Document>
  );
}
