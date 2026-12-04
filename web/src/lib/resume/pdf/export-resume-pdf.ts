import React from 'react';
import { pdf } from '@react-pdf/renderer';
import type { BuilderResume } from '@/types/resume';
import { ensurePdfFontsRegistered } from './fonts';
import { ResumePdfDocument } from './templates';

export async function exportResumePdf(
  resume: BuilderResume | null,
  fileName: string
): Promise<{ pageCount: number; blob: Blob | null; fileName: string | null; error: string | null }> {
  if (!resume) {
    return { pageCount: 0, blob: null, fileName: null, error: 'Resume is not ready to export.' };
  }

  try {
    ensurePdfFontsRegistered();

    const element = React.createElement(ResumePdfDocument, { resume }) as React.ReactElement;
    const instance = pdf(element as any);
    const blob = await instance.toBlob();

    // Best-effort page count from PDF trailer
    let pageCount = 1;
    try {
      const buf = await blob.arrayBuffer();
      const text = new TextDecoder('latin1').decode(buf);
      const matches = text.match(/\/Type\s*\/Page[^s]/g);
      if (matches?.length) pageCount = matches.length;
    } catch {
      pageCount = 1;
    }

    const safeName = (fileName || 'resume').replace(/[^\w\-]+/g, '_');
    const withExt = safeName.toLowerCase().endsWith('.pdf') ? safeName : `${safeName}.pdf`;

    return { pageCount: Math.max(1, pageCount), blob, fileName: withExt, error: null };
  } catch (err: any) {
    return {
      pageCount: 0,
      blob: null,
      fileName: null,
      error: err?.message || 'Failed to generate resume PDF.',
    };
  }
}
