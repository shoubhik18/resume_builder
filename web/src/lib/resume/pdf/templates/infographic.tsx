import React from 'react';
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { BuilderResume } from '@/types/resume';
import { KeepTogether, SectionBlock } from '../alignment';
import {
  contactLine,
  getSectionTitle,
  primaryColor,
  themeFontFamily,
  themeFontSizePt,
  themeLineHeight,
  themeMarginPt,
} from '../shared';
import { ResumeSections } from '../sections';

function SkillBars({ resume, accent }: { resume: BuilderResume; accent: string }) {
  const groups = (resume.skills || []).filter((g) => g.skills?.length);
  if (!groups.length) return null;
  const flat = groups.flatMap((g) => g.skills).slice(0, 8);
  return (
    <SectionBlock title={getSectionTitle(resume, 'skills')} variant="accent" color={accent}>
      {flat.map((skill, i) => {
        const width = 55 + ((i * 7) % 40);
        return (
          <KeepTogether key={`${skill}-${i}`} style={{ marginBottom: 5 }}>
            <Text style={{ fontSize: 8.5, color: '#334155', marginBottom: 2 }}>{skill}</Text>
            <View
              style={{
                height: 6,
                backgroundColor: '#E2E8F0',
                borderRadius: 3,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: `${width}%`,
                  height: 6,
                  backgroundColor: accent,
                  borderRadius: 3,
                }}
              />
            </View>
          </KeepTogether>
        );
      })}
    </SectionBlock>
  );
}

/** Visme-style banner header + skill bars. */
export function InfographicPdfDocument({ resume }: { resume: BuilderResume }) {
  const margin = Math.max(24, themeMarginPt(resume) - 2);
  const fontSize = themeFontSizePt(resume);
  const accent = primaryColor(resume, '#7C3AED');

  const styles = StyleSheet.create({
    page: {
      fontFamily: themeFontFamily(resume),
      fontSize,
      lineHeight: themeLineHeight(resume),
      paddingTop: 0,
      paddingBottom: margin,
      paddingHorizontal: 0,
      color: '#1E293B',
      backgroundColor: '#FFFFFF',
    },
    banner: {
      backgroundColor: accent,
      paddingTop: margin,
      paddingBottom: 14,
      paddingHorizontal: margin,
      marginBottom: 12,
    },
    name: {
      fontSize: 18,
      fontWeight: 700,
      color: '#FFFFFF',
    },
    title: {
      fontSize: 10,
      fontWeight: 600,
      color: '#EDE9FE',
      marginTop: 3,
    },
    contacts: {
      fontSize: 8,
      color: '#DDD6FE',
      marginTop: 6,
    },
    body: {
      paddingHorizontal: margin,
    },
  });

  const contacts = contactLine(resume);
  const nonSkillKeys = (resume.sectionOrder || []).filter(
    (k) => k !== 'personal' && k !== 'skills'
  );

  return (
    <Document
      title={resume.title || resume.personal.fullName || 'Resume'}
      author={resume.personal.fullName || 'Candidate'}
      creator="GetHired"
      language="en"
    >
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.banner} wrap={false}>
          <Text style={styles.name}>{resume.personal.fullName || 'Candidate'}</Text>
          {resume.personal.jobTitle ? (
            <Text style={styles.title}>{resume.personal.jobTitle}</Text>
          ) : null}
          {contacts ? <Text style={styles.contacts}>{contacts}</Text> : null}
        </View>
        <View style={styles.body}>
          <ResumeSections
            resume={resume}
            targetKeys={nonSkillKeys as any}
            headerVariant="accent"
            accentColor={accent}
          />
          <SkillBars resume={resume} accent={accent} />
        </View>
      </Page>
    </Document>
  );
}
