import React from 'react';
import type { BuilderResume } from '@/types/resume';
import { AccentBarPdfDocument } from './accent-bar';
import { AvatarHeaderPdfDocument } from './avatar-header';
import { ClassicPdfDocument } from './classic';
import { CompactPdfDocument } from './compact';
import { InfographicPdfDocument } from './infographic';
import { RightRailPdfDocument } from './right-rail';
import { TimelinePdfDocument } from './timeline';
import { DarkSidebarPdfDocument, TwoColumnPdfDocument } from './two-column';

type PdfFamily =
  | 'classic'
  | 'accentLeft'
  | 'accentBar'
  | 'compactBand'
  | 'timeline'
  | 'twoColumn'
  | 'darkSidebar'
  | 'rightRail'
  | 'infographic'
  | 'avatarHeader';

/** Explicit gallery + legacy ID → PDF silhouette map (no silent Classic for known IDs). */
const TEMPLATE_PDF_FAMILY: Record<string, PdfFamily> = {
  // Classic — centered Word / Resume.io / Canva / Kickresume
  'ms-word': 'classic',
  professional: 'classic',
  modern: 'classic',
  classic: 'classic',
  'resume-io': 'classic',
  'canva-clean': 'classic',
  creative: 'classic',
  kickresume: 'classic',
  'blush-sidebar': 'classic',

  // AccentLeft — Spearmint / Zety / Figma single-col
  'google-docs-spearmint': 'accentLeft',
  minimal: 'accentLeft',
  zety: 'accentLeft',
  'figma-portfolio': 'accentLeft',

  // AccentBar — Novoresume / Enhancv
  novoresume: 'accentBar',
  enhancv: 'accentBar',
  'aqua-header': 'accentBar',

  // CompactBand — Rezi / Jake
  'rezi-compact': 'compactBand',
  ats: 'compactBand',
  executive: 'compactBand',
  'jakes-resume': 'compactBand',
  'ats-modern': 'compactBand',

  // Timeline
  'myperfectresume-timeline': 'timeline',

  // TwoColumn light sidebar
  'adobe-express': 'twoColumn',
  'creative-market': 'twoColumn',
  'reactive-resume': 'twoColumn',
  'livecareer-compact': 'twoColumn',

  // DarkSidebar
  venngage: 'darkSidebar',

  // RightRail
  'resume-genius': 'rightRail',

  // Infographic
  visme: 'infographic',

  // AvatarHeader
  flowcv: 'avatarHeader',
};

export function ResumePdfDocument({ resume }: { resume: BuilderResume }) {
  const family = TEMPLATE_PDF_FAMILY[resume.templateId || ''] || 'classic';

  switch (family) {
    case 'accentLeft':
      return <ClassicPdfDocument resume={resume} variant="accentLeft" />;
    case 'accentBar':
      return <AccentBarPdfDocument resume={resume} />;
    case 'compactBand':
      return <CompactPdfDocument resume={resume} banded />;
    case 'timeline':
      return <TimelinePdfDocument resume={resume} />;
    case 'twoColumn':
      return <TwoColumnPdfDocument resume={resume} />;
    case 'darkSidebar':
      return <DarkSidebarPdfDocument resume={resume} />;
    case 'rightRail':
      return <RightRailPdfDocument resume={resume} />;
    case 'infographic':
      return <InfographicPdfDocument resume={resume} />;
    case 'avatarHeader':
      return <AvatarHeaderPdfDocument resume={resume} />;
    case 'classic':
    default:
      return <ClassicPdfDocument resume={resume} variant="centered" />;
  }
}

export {
  AccentBarPdfDocument,
  AvatarHeaderPdfDocument,
  ClassicPdfDocument,
  CompactPdfDocument,
  DarkSidebarPdfDocument,
  InfographicPdfDocument,
  RightRailPdfDocument,
  TimelinePdfDocument,
  TwoColumnPdfDocument,
};
