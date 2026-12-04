import React from 'react';
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { BuilderResume } from '@/types/resume';
import { Bullets, EntryRow, KeepTogether, SectionBlock } from '../alignment';
import {
  contactLine,
  formatDateRange,
  getSectionTitle,
  getVisibleSections,
  primaryColor,
  sortedExperience,
  themeFontFamily,
  themeFontSizePt,
  themeLineHeight,
  themeMarginPt,
} from '../shared';
import { ResumeSections } from '../sections';

function TimelineExperience({
  resume,
  internships,
  accent,
}: {
  resume: BuilderResume;
  internships: boolean;
  accent: string;
}) {
  const entries = sortedExperience(resume, internships);
  if (!entries.length) return null;
  const key = internships ? 'internships' : 'experience';

  return (
    <SectionBlock title={getSectionTitle(resume, key)} variant="accent" color={accent}>
      {entries.map((exp) => {
        const date =
          exp.startDate || exp.endDate || exp.isCurrent
            ? formatDateRange(exp.startDate, exp.endDate, exp.isCurrent)
            : null;
        const bullets = (exp.bullets || []).filter(Boolean);
        return (
          <View
            key={exp.id}
            style={{
              flexDirection: 'row',
              marginBottom: 8,
              paddingLeft: 2,
            }}
            wrap
          >
            <View
              style={{
                width: 14,
                alignItems: 'center',
                marginRight: 6,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: accent,
                  marginTop: 3,
                }}
              />
              <View
                style={{
                  width: 1.5,
                  flexGrow: 1,
                  backgroundColor: '#CBD5E1',
                  marginTop: 2,
                  minHeight: 20,
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <KeepTogether>
                <EntryRow
                  date={date}
                  title={
                    <Text style={{ fontSize: 10, fontWeight: 700, color: '#0F172A' }}>
                      {exp.jobTitle}
                      {exp.company ? (
                        <Text style={{ fontWeight: 400, color: '#475569' }}> · {exp.company}</Text>
                      ) : null}
                    </Text>
                  }
                />
                {bullets[0] ? <Bullets items={[bullets[0]]} /> : null}
              </KeepTogether>
              {bullets.length > 1 ? <Bullets items={bullets.slice(1)} /> : null}
            </View>
          </View>
        );
      })}
    </SectionBlock>
  );
}

/** MyPerfectResume-style vertical timeline on experience. */
export function TimelinePdfDocument({ resume }: { resume: BuilderResume }) {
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
      marginBottom: 10,
      paddingBottom: 6,
      borderBottomWidth: 2,
      borderBottomColor: accent,
    },
    name: {
      fontSize: 16,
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
      fontSize: 8.5,
      color: '#64748B',
      marginTop: 4,
    },
  });

  const contacts = contactLine(resume);
  const otherKeys = getVisibleSections(resume).filter(
    (k) => k !== 'personal' && k !== 'experience' && k !== 'internships'
  );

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
          targetKeys={otherKeys.filter((k) => k === 'summary')}
          headerVariant="accent"
          accentColor={accent}
        />
        <TimelineExperience resume={resume} internships={false} accent={accent} />
        <TimelineExperience resume={resume} internships={true} accent={accent} />
        <ResumeSections
          resume={resume}
          targetKeys={otherKeys.filter((k) => k !== 'summary')}
          headerVariant="accent"
          accentColor={accent}
        />
      </Page>
    </Document>
  );
}
