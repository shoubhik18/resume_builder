import React from 'react';
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { BuilderResume } from '@/types/resume';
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

/** Novoresume / Enhancv: left accent bars + pill job title. */
export function AccentBarPdfDocument({ resume }: { resume: BuilderResume }) {
  const margin = themeMarginPt(resume);
  const fontSize = themeFontSizePt(resume);
  const accent = primaryColor(resume, '#0284C7');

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
      marginBottom: 12,
    },
    name: {
      fontSize: 17,
      fontWeight: 700,
      color: '#0F172A',
    },
    pill: {
      alignSelf: 'flex-start',
      backgroundColor: accent,
      paddingVertical: 3,
      paddingHorizontal: 8,
      borderRadius: 10,
      marginTop: 5,
    },
    pillText: {
      fontSize: 8.5,
      fontWeight: 700,
      color: '#FFFFFF',
    },
    contacts: {
      fontSize: 8.5,
      color: '#64748B',
      marginTop: 6,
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
        <KeepTogether style={styles.header}>
          <Text style={styles.name}>{resume.personal.fullName || 'Candidate'}</Text>
          {resume.personal.jobTitle ? (
            <View style={styles.pill}>
              <Text style={styles.pillText}>{resume.personal.jobTitle}</Text>
            </View>
          ) : null}
          {contacts ? <Text style={styles.contacts}>{contacts}</Text> : null}
        </KeepTogether>
        <ResumeSections resume={resume} headerVariant="bar" accentColor={accent} />
      </Page>
    </Document>
  );
}
