'use client';

import React, { useEffect, useRef } from 'react';
import { Bot } from 'lucide-react';

/**
 * The two tiles of a call-style room.
 *
 * The interviewer's camera is off, so its tile shows a fixed picture with the name "Interviewer"; a ring
 * shows only while the interviewer is speaking. The student's tile shows the live camera, mirrored and
 * muted. Keep `CameraTile` mounted at a stable place in the tree: its `<video>` element must not be
 * re-created when the room changes state, or the camera preview would flicker.
 */

const TILE = 'relative aspect-video rounded-2xl overflow-hidden bg-slate-900 border transition-shadow';

export const InterviewerTile: React.FC<{ speaking: boolean }> = ({ speaking }) => (
  <div
    data-speaking={speaking}
    className={`${TILE} flex items-center justify-center ${
      speaking ? 'border-[#0284C7] ring-4 ring-[#0284C7]/30' : 'border-slate-700'
    }`}
  >
    <div
      role="img"
      aria-label="Interviewer, camera off"
      className="w-16 h-16 rounded-2xl bg-sky-950 text-sky-300 flex items-center justify-center"
    >
      <Bot size={30} />
    </div>
    <span className="absolute left-3 bottom-3 px-2 py-0.5 rounded-lg bg-black/50 text-[11px] font-semibold text-white">
      Interviewer
    </span>
  </div>
);

export const CameraTile: React.FC<{ stream: MediaStream | null }> = ({ stream }) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = videoRef.current;
    if (element) element.srcObject = stream;
  }, [stream]);

  return (
    <div className={`${TILE} border-slate-700`}>
      <video ref={videoRef} className="w-full h-full object-cover -scale-x-100" autoPlay muted playsInline />
      <span className="absolute left-3 bottom-3 px-2 py-0.5 rounded-lg bg-black/50 text-[11px] font-semibold text-white">
        You
      </span>
    </div>
  );
};
