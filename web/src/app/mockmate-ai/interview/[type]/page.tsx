'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { InterviewFlow } from '../../_components/InterviewFlow';

// The rooms are full-screen, so this page has no dashboard shell around it.
export default function MockMateInterviewPage() {
  const { type } = useParams<{ type: string }>();
  return <InterviewFlow type={type} />;
}
