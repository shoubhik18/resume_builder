'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Bot, Loader2, MessageSquare } from 'lucide-react';
import { startAnswerRecording } from '@/lib/mockmate/interview/answerRecorder';
import {
  endInterview,
  nextQuestion,
  startInterview,
  submitAnswer,
  synthesize,
  transcribe,
  type SpokenInterviewType,
} from '@/lib/mockmate/interview/interviewApi';
import { createLevelMeter } from '@/lib/mockmate/interview/levelMeter';
import { createLiveCaptions } from '@/lib/mockmate/interview/liveCaptions';
import { useMediaSession } from '@/lib/mockmate/interview/MediaSession';
import { createSilenceDetector } from '@/lib/mockmate/interview/silenceDetector';
import { createSpeaker } from '@/lib/mockmate/interview/speaker';
import { createTurnController, type TurnController } from '@/lib/mockmate/interview/turnController';
import { INTERVIEW_TYPES } from '@/lib/mockmate/interview/types';
import { useBackGuard } from '@/lib/mockmate/interview/useBackGuard';
import { useEndOnPageClose } from '@/lib/mockmate/interview/useEndOnPageClose';
import { proctoringStart } from '@/lib/mockmate/proctor/integrityApi';
import type { ProctorSettings } from '@/lib/mockmate/proctor/types';
import { useProctor } from '@/lib/mockmate/proctor/useProctor';
import { LeaveConfirmDialog } from './LeaveConfirmDialog';
import { CameraTile, InterviewerTile } from './ParticipantTiles';
import { ProctorOverlay } from './ProctorOverlay';
import { BTN_PRIMARY, BTN_SECONDARY, CARD, ICON_TILE, INPUT, KICKER, LABEL, NOTICE_ERROR } from './ui';

/** The words the student reads in the room. */
const TEXT = {
  silenceHint: 'Still listening. Keep going, or pause to finish.',
  noSpeechPrompt: "Take your time. Start whenever you're ready.",
  notHeard: "We didn't catch that.",
  sendFailed: "We couldn't send your answer.",
  cameraOff: 'Your camera is off. Turn it back on to continue.',
  faceMissing: "We can't see your face. Sit in front of the camera to continue.",
  voiceUnavailable: "Voice is unavailable. Read the question, then start when you're ready.",
  readyToStart: 'Ready when you are.',
  noCaptions: "Live captions aren't available in this browser. Your answer will appear when you finish.",
  waitingForWords: 'Your words will appear here as you speak.',
  listenFirst: 'Listen to the question. You can start answering when it ends.',
  answerPlaceholder: 'Your answer will appear here. Press Start Answering and speak, or choose Type Instead.',
} as const;

/** The turn controller speaks in the standalone app's paths; the module lives under /mockmate-ai. */
export function toAppPath(path: string): string {
  if (path === '/home') return '/mockmate-ai';
  if (path.startsWith('/report/')) return `/mockmate-ai${path}`;
  return path;
}

const Status: React.FC<{ children: ReactNode }> = ({ children }) => (
  <div className="flex items-center gap-2 py-6 text-xs font-medium text-slate-500" role="status">
    <Loader2 size={16} className="animate-spin text-[#0284C7]" />
    <span>{children}</span>
  </div>
);

const Placeholder: React.FC<{ children: ReactNode }> = ({ children }) => (
  <div className="p-4 text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300 leading-relaxed">{children}</div>
);

export interface InterviewRoomViewProps {
  type: SpokenInterviewType;
  controller: TurnController;
  stream: MediaStream | null;
  /** Why a paused round is paused: the camera is off, or the face check can't see the student. */
  pauseReason?: 'camera' | 'face';
}

/** The room as the student sees it. It only renders the controller's state and forwards clicks. */
export const InterviewRoomView: React.FC<InterviewRoomViewProps> = ({ type, controller, stream, pauseReason = 'camera' }) => {
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  const { label } = INTERVIEW_TYPES[type];
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const [typed, setTyped] = useState('');
  const active = state.phase !== 'finished';

  useEffect(() => {
    if (state.phase !== 'typing') setTyped('');
  }, [state.phase]);

  // Warn before the tab is closed or reloaded while the round is still going.
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);

  const percent = state.totalQuestions > 0 ? Math.min(100, Math.round((state.questionNumber / state.totalQuestions) * 100)) : 0;
  const hasWords = Boolean(state.finalText || state.interimText);

  const repeat = (
    <button type="button" className={BTN_SECONDARY} onClick={() => controller.repeatQuestion()}>
      Repeat Question
    </button>
  );
  const typeInstead = (
    <button type="button" className={BTN_SECONDARY} onClick={() => controller.typeInstead()}>
      Type Instead
    </button>
  );

  // The answer card has a middle area (status, live transcript, typed answer) and a bottom row of buttons.
  let content: ReactNode = null;
  let actions: ReactNode = null;
  switch (state.phase) {
    case 'starting':
      content = <Status>Starting {label} interview...</Status>;
      break;
    case 'speaking':
      content = <Placeholder>{TEXT.listenFirst}</Placeholder>;
      break;
    case 'awaitingStart':
      content = (
        <>
          <p className={state.voiceUnavailable ? NOTICE_ERROR : 'text-xs text-slate-500'} role="status">
            {state.voiceUnavailable ? TEXT.voiceUnavailable : TEXT.readyToStart}
          </p>
          <Placeholder>{TEXT.answerPlaceholder}</Placeholder>
        </>
      );
      actions = (
        <>
          <button type="button" className={BTN_PRIMARY} onClick={() => controller.startAnswer()}>
            Start Answering
          </button>
          {repeat}
          {typeInstead}
        </>
      );
      break;
    case 'listening':
      content = (
        <>
          {state.hint === 'silence' && (
            <p className="text-xs text-slate-500" role="status">
              {TEXT.silenceHint}
            </p>
          )}
          {state.hint === 'noSpeech' && (
            <p className="text-xs text-slate-500" role="status">
              {TEXT.noSpeechPrompt}
            </p>
          )}
          <section className="space-y-1.5">
            <span className={LABEL}>Live Transcript</span>
            {state.captionsUnavailable ? (
              <p className="text-xs text-slate-500">{TEXT.noCaptions}</p>
            ) : hasWords ? (
              <p className="text-sm text-slate-900 leading-relaxed">
                <span>{state.finalText}</span>
                {state.interimText && <span className="text-slate-400"> {state.interimText}</span>}
              </p>
            ) : (
              <p className="text-xs text-slate-500">{TEXT.waitingForWords}</p>
            )}
          </section>
        </>
      );
      actions = (
        <>
          <button type="button" className={BTN_PRIMARY} onClick={() => controller.finishAnswer()}>
            I&apos;m Done
          </button>
          {repeat}
          {typeInstead}
        </>
      );
      break;
    case 'transcribing':
      content = <Status>Processing your answer...</Status>;
      break;
    case 'submitting':
      content = <Status>Sending your answer...</Status>;
      break;
    case 'retry':
      content = (
        <p className={NOTICE_ERROR} role="alert">
          {TEXT.notHeard}
        </p>
      );
      actions = (
        <>
          <button type="button" className={BTN_PRIMARY} onClick={() => controller.answerAgain()}>
            Answer Again
          </button>
          {typeInstead}
        </>
      );
      break;
    case 'typing':
      content = (
        <div className="space-y-2">
          <label htmlFor="typed-answer" className={`${LABEL} flex items-center gap-1.5`}>
            <MessageSquare size={15} className="text-[#0284C7]" />
            <span>Your Answer</span>
          </label>
          <textarea
            id="typed-answer"
            data-proctor="answer"
            rows={6}
            value={typed}
            placeholder="Type your answer..."
            onChange={event => setTyped(event.target.value)}
            className={`${INPUT} resize-none leading-relaxed`}
          />
        </div>
      );
      actions = (
        <>
          <button type="button" className={BTN_PRIMARY} disabled={!typed.trim()} onClick={() => controller.submitTyped(typed)}>
            Send Answer
          </button>
          {repeat}
        </>
      );
      break;
    case 'submitFailed':
      content = (
        <p className={NOTICE_ERROR} role="alert">
          {TEXT.sendFailed}
        </p>
      );
      actions = (
        <button type="button" className={BTN_PRIMARY} onClick={() => controller.retrySubmit()}>
          Retry
        </button>
      );
      break;
    case 'cameraPaused':
      content = (
        <p className={NOTICE_ERROR} role="alert">
          {pauseReason === 'face' ? TEXT.faceMissing : TEXT.cameraOff}
        </p>
      );
      break;
    case 'finished':
      content = <Status>Opening your report...</Status>;
      break;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center gap-3">
        <div className={ICON_TILE}>
          <Bot size={18} />
        </div>
        <span className="text-xs font-bold text-slate-800">
          {label}
          {state.questionNumber > 0 && (
            <span className="text-slate-500 font-semibold"> · Question {state.questionNumber} of {state.totalQuestions}</span>
          )}
        </span>
        <div className="flex-1 min-w-[120px] h-1.5 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
          <span className="block h-full rounded-full bg-[#0284C7] transition-[width] duration-300" style={{ width: `${percent}%` }} />
        </div>
        {confirmingEnd ? (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">End interview?</span>
            <button type="button" className={BTN_SECONDARY} onClick={() => void controller.end()}>
              Yes, End
            </button>
            <button type="button" className={BTN_PRIMARY} onClick={() => setConfirmingEnd(false)}>
              Keep Going
            </button>
          </div>
        ) : (
          <button type="button" className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-1 transition-colors cursor-pointer" onClick={() => setConfirmingEnd(true)}>
            End Interview
          </button>
        )}
      </header>

      <div className="flex-1 w-full max-w-[1240px] mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-[minmax(260px,340px)_1fr] gap-5 items-start">
        {/* The student first, then the interviewer. */}
        <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
          <CameraTile stream={stream} />
          <InterviewerTile speaking={state.phase === 'speaking'} />
        </div>

        <div className="space-y-5">
          {state.question && (
            <section className={`${CARD} border-sky-200 space-y-3`} data-proctor="question">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-sky-50 text-[#0284C7] flex items-center justify-center">
                  <Bot size={18} />
                </div>
                <h3 className="text-xs font-bold text-[#0284C7] uppercase tracking-wider">MockMate AI Interviewer</h3>
              </div>
              <p className="p-4 sm:p-5 bg-sky-50/40 rounded-xl border border-sky-100 text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {state.question}
              </p>
            </section>
          )}
          <section className={`${CARD} space-y-4`}>
            <span className={`${KICKER} block`}>Your Response</span>
            <div className="space-y-3">{content}</div>
            {actions && <div className="flex flex-wrap items-center gap-3 pt-1">{actions}</div>}
          </section>
        </div>
      </div>
    </div>
  );
};

/** Builds the controller with the real browser pieces. */
function createLiveController(args: {
  type: SpokenInterviewType;
  stream: MediaStream;
  audioContext: AudioContext;
  settings: ProctorSettings;
  navigate: (path: string) => void;
  onStartFailed: (message: string) => void;
}): TurnController {
  const { type, stream, audioContext } = args;
  return createTurnController({
    api: {
      start: () => startInterview(type, { proctoring: proctoringStart(args.settings) }),
      submit: (id, body) => submitAnswer(type, id, body),
      next: (id, body) => nextQuestion(type, id, body),
      end: (id, reason) => endInterview(type, id, reason),
      transcribe,
    },
    speaker: createSpeaker({ ctx: audioContext, synthesize }),
    createCaptions: handlers => createLiveCaptions(handlers),
    createDetector: () => createSilenceDetector(),
    startMeter: onLevel => createLevelMeter(audioContext, stream, onLevel),
    startRecording: () => startAnswerRecording(stream),
    navigate: args.navigate,
    onStartFailed: args.onStartFailed,
  });
}

/** The room with the integrity check on top: warnings, the fullscreen overlay and strict mode's end. */
const ProctoredRoom: React.FC<InterviewRoomViewProps & { settings: ProctorSettings; cameraLive: boolean }> = ({
  type,
  controller,
  stream,
  settings,
  cameraLive,
}) => {
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  const active = state.phase !== 'finished';
  // The browser's Back asks first; leaving ends the interview like "End Interview".
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  useBackGuard(active, () => setConfirmingLeave(true));
  // Closing or reloading the tab mid-round ends it on the server, so it doesn't stay "active".
  useEndOnPageClose(type, controller.getSessionId(), active);
  const proctor = useProctor({
    settings,
    active,
    sessionId: controller.getSessionId(),
    questionNumber: state.questionNumber > 0 ? state.questionNumber : null,
    stream,
    type,
    // Ends on the server and opens the report, as "End Interview" does.
    onTerminate: () => void controller.end('terminated_for_violations'),
  });
  const faceMissing = proctor.state.faceMissing;

  // A camera that is off and a face that can't be seen both pause the round the same way.
  useEffect(() => {
    controller.cameraChanged(cameraLive && !faceMissing);
  }, [controller, cameraLive, faceMissing]);

  return (
    <>
      <InterviewRoomView type={type} controller={controller} stream={stream} pauseReason={cameraLive ? 'face' : 'camera'} />
      {confirmingLeave && active && (
        <LeaveConfirmDialog
          onStay={() => setConfirmingLeave(false)}
          onLeave={() => {
            setConfirmingLeave(false);
            void controller.end();
          }}
        />
      )}
      <ProctorOverlay state={proctor.state} onReturnToFullscreen={() => void proctor.returnToFullscreen()} onDismissNotice={proctor.dismissNotice} />
    </>
  );
};

/** The room for a spoken round: starts the interview once, and stops everything when it unmounts. */
export const InterviewRoom: React.FC<{ type: SpokenInterviewType; settings: ProctorSettings }> = ({ type, settings }) => {
  const { stream, audioContext, cameraLive } = useMediaSession();
  const router = useRouter();
  const [controller, setController] = useState<TurnController | null>(null);
  const live = useRef<TurnController | null>(null);
  const pendingDispose = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // React StrictMode runs this effect, its clean-up and the effect again straight away. The clean-up
    // only schedules the disposal, and running the effect again cancels it, so one interview is started
    // and a real unmount still stops everything.
    if (pendingDispose.current !== null) {
      clearTimeout(pendingDispose.current);
      pendingDispose.current = null;
    }
    if (!live.current && stream && audioContext) {
      const created = createLiveController({
        type,
        stream,
        audioContext,
        settings,
        navigate: path => router.push(toAppPath(path)),
        onStartFailed: message => {
          toast.error(message);
          router.push('/mockmate-ai');
        },
      });
      live.current = created;
      setController(created);
      void created.start();
    }
    return () => {
      pendingDispose.current = setTimeout(() => {
        live.current?.dispose();
        live.current = null;
        pendingDispose.current = null;
      }, 0);
    };
    // The room is created once for the devices it was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!controller) return null;
  return <ProctoredRoom type={type} controller={controller} stream={stream} settings={settings} cameraLive={cameraLive} />;
};
