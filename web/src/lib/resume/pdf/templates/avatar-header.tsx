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

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

/** FlowCV-style horizontal avatar + name header. */
export function AvatarHeaderPdfDocument({ resume }: { resume: BuilderResume }) {
  const margin = themeMarginPt(resume);
  const fontSize = themeFontSizePt(resume);
  const accent = primaryColor(resume, '#0EA5E9');
  const name = resume.personal.fullName || 'Candidate';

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
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderBottomColor: '#E2E8F0',
    },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: accent,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    avatarText: {
      fontSize: 14,
      fontWeight: 700,
      color: '#FFFFFF',
    },
    nameBlock: {
      flex: 1,
    },
    name: {
      fontSize: 16,
      fontWeight: 700,
      color: '#0F172A',
    },
    title: {
      fontSize: 10,
      fontWeight: 600,
      color: accent,
      marginTop: 2,
    },
    contacts: {
      fontSize: 8,
      color: '#64748B',
      marginTop: 3,
    },
  });

  const contacts = contactLine(resume);

  return (
    <Document
      title={resume.title || name}
      author={name}
      creator="GetHired"
      language="en"
    >
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.header} wrap={false}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(name)}</Text>
          </View>
          <View style={styles.nameBlock}>
            <Text style={styles.name}>{name}</Text>
            {resume.personal.jobTitle ? (
              <Text style={styles.title}>{resume.personal.jobTitle}</Text>
            ) : null}
            {contacts ? <Text style={styles.contacts}>{contacts}</Text> : null}
          </View>
        </View>
        <ResumeSections resume={resume} headerVariant="accent" accentColor={accent} />
      </Page>
    </Document>
  );
}
