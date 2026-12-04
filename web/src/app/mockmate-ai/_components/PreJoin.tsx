'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bot, CheckCircle2, Loader2, Mic, ShieldCheck } from 'lucide-react';
import { createLevelMeter } from '@/lib/mockmate/interview/levelMeter';
import { useMediaSession, type MediaStatus } from '@/lib/mockmate/interview/MediaSession';
import { INTERVIEW_TYPES, type InterviewType } from '@/lib/mockmate/interview/types';
import { startFaceTracker } from '@/lib/mockmate/proctor/faceTracker';
import { medianOf } from '@/lib/mockmate/proctor/headPose';
import { STRICT_STRIKE_LIMIT, type FaceBaseline, type ProctorSettings } from '@/lib/mockmate/proctor/types';
import { BTN_PRIMARY, CARD, ICON_TILE, KICKER, LABEL, NOTICE_ERROR } from './ui';

/** What the student reads when the camera or microphone check fails. */
const PROBLEM_MESSAGES: Partial<Record<MediaStatus, string>> = {
  denied: 'Allow camera and microphone access in your browser, then try again.',
  missing: "We couldn't find a camera or microphone. Connect one, then try again.",
  busy: 'Your camera or microphone is being used by another app. Close it, then try again.',
  insecure: 'Camera and microphone need a secure connection.',
  error: "We couldn't start your camera or microphone. Try again.",
};

const PRIVACY_SPOKEN =
  "Your video stays on this device. Your answer audio is used to create your transcript, and live captions use your browser's speech service.";
const PRIVACY_CODING = 'Your video stays on this device.';

/** Turns the meter's 0 to 1 RMS into a percentage; normal speech sits around 0.05 to 0.25. */
const LEVEL_TO_PERCENT = 400;

const INTEGRITY_RULES = [
  "Stay in front of the camera. If your face can't be seen, the interview pauses until you're back.",
  'The interview runs in fullscreen. Leaving fullscreen, switching tabs or switching windows is recorded.',
  'Copying and pasting are turned off.',
  'Only one screen may be connected.',
  'What is recorded appears in your report. Your video still stays on this device.',
];
const NO_FULLSCREEN = 'MockMate interviews need fullscreen. Use Chrome, Edge, Firefox or Safari on a computer.';
const SECOND_SCREEN = 'A second screen is connected. Disconnect it, then join.';
const FULLSCREEN_BLOCKED = "Your browser didn't allow fullscreen. Allow it, then join again.";

/** What the face check sees in the preview. */
type FaceStatus = 'loading' | 'one' | 'none' | 'multiple' | 'unavailable';
/** Readings in a row (about half a second) before the status changes, so one odd frame doesn't flicker. */
const FACE_STEADY_READINGS = 4;
/** The baseline is the median of the last 2 s or so of readings (at about 8 a second). */
const BASELINE_READINGS = 16;
const MIN_BASELINE_READINGS = 6;
const FACE_TEXT: Record<FaceStatus, string> = {
  loading: 'Starting the face check...',
  one: 'Face detected.',
  none: "We can't see your face. Sit in front of the camera.",
  multiple: 'More than one person is in view. Only you should be on camera.',
  unavailable: "The face check couldn't start. You can still join; the other checks stay on.",
};

/** Screen details from the Window Management API; Chromium only, where the screen is also an EventTarget. */
type ScreenWithExtended = Screen & Partial<EventTarget> & { isExtended?: boolean };

export interface PreJoinProps {
  type: InterviewType;
  /** Called in fullscreen, after the audio is unlocked. The interview is started by the room, never here. */
  onJoin(settings: ProctorSettings): void;
}

/** The camera and microphone check shown before every round. */
export const PreJoin: React.FC<PreJoinProps> = ({ type, onJoin }) => {
  const { status, stream, audioContext, cameraLive, request, unlockAudio } = useMediaSession();
  const needsMic = type !== 'coding';
  const config = INTERVIEW_TYPES[type];
  const videoRef = useRef<HTMLVideoElement>(null);
  const joining = useRef(false);
  const [level, setLevel] = useState(0);
  // When the rules were accepted; null until the box is ticked.
  const [consentedAt, setConsentedAt] = useState<string | null>(null);
  const [strictMode, setStrictMode] = useState(false);
  // Null until checked on the client, so the server render and the first client render agree.
  const [fullscreenSupported, setFullscreenSupported] = useState<boolean | null>(null);
  const [secondScreen, setSecondScreen] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [face, setFace] = useState<FaceStatus>('loading');
  const baselineSamples = useRef<FaceBaseline[]>([]);

  // The face check runs on the preview. It also loads the model, so the room starts with it ready.
  useEffect(() => {
    if (status !== 'ready' || !stream) return;
    let candidate: FaceStatus | null = null;
    let streak = 0;
    return startFaceTracker(stream, {
      onReading: ({ faces, pose, gaze }) => {
        // The latest readings of the student facing the screen become the attention check's baseline.
        if (pose && gaze) {
          baselineSamples.current.push({ yaw: pose.yaw, pitch: pose.pitch, horizontal: gaze.horizontal, vertical: gaze.vertical });
          if (baselineSamples.current.length > BASELINE_READINGS) baselineSamples.current.shift();
        } else if (faces !== 1) {
          baselineSamples.current = [];
        }
        const next: FaceStatus = faces === 0 ? 'none' : faces === 1 ? 'one' : 'multiple';
        streak = next === candidate ? streak + 1 : 1;
        candidate = next;
        if (streak >= FACE_STEADY_READINGS) setFace(next);
      },
      onUnavailable: () => setFace('unavailable'),
    });
  }, [status, stream]);

  useEffect(() => {
    setFullscreenSupported(Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen));
    const screen = window.screen as ScreenWithExtended;
    if (typeof screen.isExtended !== 'boolean') return; // Only Chromium can tell; elsewhere this check is skipped.
    const update = () => setSecondScreen(Boolean(screen.isExtended));
    update();
    if (typeof screen.addEventListener !== 'function') return;
    const target = screen as EventTarget;
    target.addEventListener('change', update);
    return () => target.removeEventListener('change', update);
  }, []);

  // Ask for the devices as soon as the page opens.
  useEffect(() => {
    void request({ audio: needsMic });
  }, [request, needsMic]);

  // The meter needs a running audio context, so try to wake it as soon as the devices are ready.
  useEffect(() => {
    if (status === 'ready') void unlockAudio();
  }, [status, unlockAudio]);

  useEffect(() => {
    const element = videoRef.current;
    if (element && stream) element.srcObject = stream;
  }, [stream]);

  useEffect(() => {
    if (!needsMic || status !== 'ready' || !stream || !audioContext) return;
    let meter: ReturnType<typeof createLevelMeter>;
    try {
      meter = createLevelMeter(audioContext, stream, setLevel);
    } catch {
      return; // A level bar that cannot start must never stop the student from joining.
    }
    return () => meter.stop();
  }, [needsMic, status, stream, audioContext]);

  async function join() {
    if (joining.current || !consentedAt) return;
    joining.current = true;
    setJoinError(null);
    try {
      // Audio and fullscreen both need the click's permission, and requestFullscreen() uses it up.
      // So start waking the audio first, synchronously inside the click, then ask for fullscreen.
      const audioUnlocked = unlockAudio();
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        setJoinError(FULLSCREEN_BLOCKED);
        return;
      }
      await audioUnlocked;
      const screen = window.screen as ScreenWithExtended;
      onJoin({
        strictMode,
        consentedAt,
        faceCheckAvailable: face !== 'unavailable',
        screenExtended: typeof screen.isExtended === 'boolean' ? screen.isExtended : null,
        // Too few readings and the room measures its own baseline from its first second and a half.
        baseline: baselineSamples.current.length >= MIN_BASELINE_READINGS ? medianOf(baselineSamples.current) : null,
      });
    } finally {
      joining.current = false;
    }
  }

  const problem = PROBLEM_MESSAGES[status];
  // One face in view, or a face check that couldn't load (the other checks still run).
  const faceOk = face === 'one' || face === 'unavailable';
  const canJoin =
    status === 'ready' && cameraLive && faceOk && Boolean(consentedAt) && fullscreenSupported === true && !secondScreen;
  const percent = Math.min(100, Math.round(level * LEVEL_TO_PERCENT));

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center gap-3">
        <div className={ICON_TILE}>
          <Bot size={18} />
        </div>
        <span className={KICKER}>{config.label} Round</span>
      </header>

      <main className="flex-1 flex items-start sm:items-center justify-center p-4 sm:p-6">
        <div className={`${CARD} w-full max-w-5xl space-y-5`}>
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">Ready to Join?</h2>
            <p className="flex items-start gap-1.5 text-xs text-slate-500 mt-1 leading-relaxed">
              <ShieldCheck size={14} className="text-[#0284C7] shrink-0 mt-0.5" />
              <span>{needsMic ? PRIVACY_SPOKEN : PRIVACY_CODING}</span>
            </p>
          </div>

          {/* Side by side from md up: the device check on the left, the rules and Join on the right. */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6 items-start">
            <div className="space-y-4 min-w-0">
              {stream ? (
                <div className="aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-700">
                  <video ref={videoRef} className="w-full h-full object-cover -scale-x-100" autoPlay muted playsInline />
                </div>
              ) : (
                // Same size as the preview, so the columns don't jump when the camera starts.
                <div className="aspect-video rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-center text-xs font-medium text-slate-400">
                  {status === 'requesting' ? 'Starting your camera...' : 'Camera preview'}
                </div>
              )}

              {status === 'ready' && face === 'loading' && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500" role="status">
                  <Loader2 size={14} className="animate-spin text-[#0284C7]" />
                  <span>{FACE_TEXT.loading}</span>
                </p>
              )}
              {status === 'ready' && face === 'one' && (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700" role="status">
                  <CheckCircle2 size={14} />
                  <span>{FACE_TEXT.one}</span>
                </p>
              )}
              {status === 'ready' && (face === 'none' || face === 'multiple') && (
                <p className={NOTICE_ERROR} role="alert">
                  {FACE_TEXT[face]}
                </p>
              )}
              {status === 'ready' && face === 'unavailable' && (
                <p className="p-3 rounded-xl bg-amber-50 border border-amber-100 text-xs text-amber-800" role="status">
                  {FACE_TEXT.unavailable}
                </p>
              )}

              {needsMic && status === 'ready' && (
                <div className="space-y-1.5">
                  <span className={`${LABEL} flex items-center gap-1.5`}>
                    <Mic size={14} className="text-[#0284C7]" />
                    <span>Microphone Level</span>
                  </span>
                  <div
                    className="h-2 rounded-full bg-slate-100 overflow-hidden"
                    role="meter"
                    aria-label="Microphone level"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                  >
                    <span className="block h-full rounded-full bg-[#0284C7] transition-[width] duration-75" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              )}

              {problem && (
                <div className={`${NOTICE_ERROR} flex flex-wrap items-center justify-between gap-2`} role="alert">
                  <span>{problem}</span>
                  <button type="button" onClick={() => void request({ audio: needsMic })} className="font-bold underline cursor-pointer">
                    Try Again
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-4 min-w-0">
              <section className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200" aria-labelledby="integrity-rules">
                <span id="integrity-rules" className={`${LABEL} flex items-center gap-1.5`}>
                  <ShieldCheck size={14} className="text-[#0284C7]" />
                  <span>Interview Rules</span>
                </span>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 leading-relaxed">
                  {INTEGRITY_RULES.map(rule => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
                <label className="flex items-start gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-[#0284C7] cursor-pointer"
                    checked={consentedAt !== null}
                    onChange={event => setConsentedAt(event.target.checked ? new Date().toISOString() : null)}
                  />
                  <span>I understand and agree to these rules.</span>
                </label>
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-[#0284C7] cursor-pointer"
                    checked={strictMode}
                    onChange={event => setStrictMode(event.target.checked)}
                  />
                  <span>
                    <span className="font-semibold">Strict mode:</span> end the interview after {STRICT_STRIKE_LIMIT} strikes
                    (leaving the tab, fullscreen or the camera, another person in view, or a second screen).
                  </span>
                </label>
              </section>

              {fullscreenSupported === false && (
                <p className={NOTICE_ERROR} role="alert">
                  {NO_FULLSCREEN}
                </p>
              )}
              {secondScreen && (
                <p className={NOTICE_ERROR} role="alert">
                  {SECOND_SCREEN}
                </p>
              )}
              {joinError && (
                <p className={NOTICE_ERROR} role="alert">
                  {joinError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Link href="/mockmate-ai" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors">
                  <ArrowLeft size={14} />
                  <span>Back to MockMate</span>
                </Link>
                <button type="button" className={BTN_PRIMARY} disabled={!canJoin} onClick={() => void join()}>
                  Join Interview
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
