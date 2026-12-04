'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MediaSessionProvider } from '@/lib/mockmate/interview/MediaSession';
import { isInterviewType, type InterviewType } from '@/lib/mockmate/interview/types';
import type { ProctorSettings } from '@/lib/mockmate/proctor/types';
import { CodingRoom } from './CodingRoom';
import { InterviewRoom } from './InterviewRoom';
import { PreJoin } from './PreJoin';

const Flow: React.FC<{ type: InterviewType }> = ({ type }) => {
  // Set when the student joins: they accepted the rules and chose whether strict mode is on.
  const [settings, setSettings] = useState<ProctorSettings | null>(null);
  if (!settings) return <PreJoin type={type} onJoin={setSettings} />;
  // The interview is only started once the student has joined, so nothing calls the start API before this point.
  if (type === 'coding') return <CodingRoom settings={settings} />;
  return <InterviewRoom type={type} settings={settings} />;
};

/**
 * `/mockmate-ai/interview/<type>`: the camera and microphone check first, then the room. One media session
 * wraps both, so the camera is asked for once and is released when the student leaves.
 */
export const InterviewFlow: React.FC<{ type: string | undefined }> = ({ type }) => {
  const router = useRouter();
  const valid = isInterviewType(type);

  useEffect(() => {
    if (!valid) router.replace('/mockmate-ai');
  }, [valid, router]);

  if (!valid) return null;
  return (
    <MediaSessionProvider key={type}>
      <Flow type={type} />
    </MediaSessionProvider>
  );
};
