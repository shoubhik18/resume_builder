'use client';

import React from 'react';
import { isMockMateEnabled } from '@/lib/mockmate/config';
import { MockMateDisabled } from './_components/MockMateDisabled';

export default function MockMateLayout({ children }: { children: React.ReactNode }) {
  if (!isMockMateEnabled()) {
    return <MockMateDisabled />;
  }
  return <>{children}</>;
}