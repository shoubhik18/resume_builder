'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { AlertTriangle, Bot, CheckCircle2, Clock, Loader2, MinusCircle, Play, Send, XCircle } from 'lucide-react';
import { GlideSelect } from '@/components/common/GlideSelect';
import {
  constraintLines,
  fetchLanguageAvailability,
  parseSqlResults,
  parseTableSetup,
  problemExamples,
  problemText,
  questionLanguage,
  runCode,
  submitCode,
  tableSetup,
  type LanguageAvailability,
  type SqlResult,
} from '@/lib/mockmate/coding/codingApi';
import { CODING_LANGUAGES, LANGUAGE_LABELS, type CodingLanguage } from '@/lib/mockmate/coding/languages';
import { runExamples, type CaseResult, type CaseStatus } from '@/lib/mockmate/coding/runExamples';
import { endInterview, startInterview, synthesize, type CodingQuestion } from '@/lib/mockmate/interview/interviewApi';
import { useMediaSession } from '@/lib/mockmate/interview/MediaSession';
import { createSpeaker, type Speaker } from '@/lib/mockmate/interview/speaker';
import { INTERVIEW_TYPES } from '@/lib/mockmate/interview/types';
import { useBackGuard } from '@/lib/mockmate/interview/useBackGuard';
import { useEndOnPageClose } from '@/lib/mockmate/interview/useEndOnPageClose';
import { proctoringStart } from '@/lib/mockmate/proctor/integrityApi';
import type { EndReason, ProctorSettings } from '@/lib/mockmate/proctor/types';
import { useProctor } from '@/lib/mockmate/proctor/useProctor';
import { CodeEditor } from './CodeEditor';
import { toAppPath } from './InterviewRoom';
import { LeaveConfirmDialog } from './LeaveConfirmDialog';
import { CameraTile, InterviewerTile } from './ParticipantTiles';
import { ProctorOverlay } from './ProctorOverlay';
import { BTN_PRIMARY, BTN_SECONDARY, BTN_TEXT, CARD, CHIP, ICON_TILE, INPUT, LABEL, NOTICE_ERROR, NOTICE_INFO, TD, TH } from './ui';

const CAMERA_OFF = 'Your camera is off. Turn it back on to continue.';
const FACE_MISSING = "We can't see your face. Sit in front of the camera to continue.";

interface Problem {
  id: string;
  question: CodingQuestion;
  number: number;
  total: number;
}

interface RunView {
  text: string;
  isError: boolean;
  /** Seconds. */
  time: number | null;
  /** A SQL run's answer, read so it can be shown as tables. Left out when it could not be read. */
  sql?: SqlResult[];
}

const DataTable: React.FC<{ columns: string[]; rows: string[][] }> = ({ columns, rows }) => (
  <div className="overflow-x-auto rounded-xl border border-slate-200">
    <table className="w-full">
      <thead className="bg-slate-50">
        <tr>
          {columns.map((column, index) => (
            <th key={index} className={TH}>
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex} className="border-t border-slate-100">
            {row.map((cell, cellIndex) => (
              <td key={cellIndex} className={TD}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const OUTPUT = 'p-3 bg-slate-900 text-slate-100 rounded-xl text-xs font-mono overflow-x-auto whitespace-pre-wrap';

/** One example's row while the examples run: waiting for its turn, then its result. */
type CaseRow = Omit<CaseResult, 'status'> & { status: CaseStatus | 'pending' };

const CASE_LOOK: Record<CaseRow['status'], { label: string; className: string; icon: React.ReactNode }> = {
  pending: { label: 'Running...', className: 'text-slate-500', icon: <Loader2 size={14} className="animate-spin text-[#0284C7]" /> },
  passed: { label: 'Passed', className: 'text-emerald-700', icon: <CheckCircle2 size={14} /> },
  failed: { label: 'Failed', className: 'text-rose-700', icon: <XCircle size={14} /> },
  error: { label: 'Error', className: 'text-rose-700', icon: <AlertTriangle size={14} /> },
  skipped: { label: 'Skipped: fix the error above first', className: 'text-slate-400', icon: <MinusCircle size={14} /> },
};

function pendingCase(example: { input: string; output: string }): CaseRow {
  return { index: 0, input: example.input, expected: example.output, output: '', status: 'pending', time: null };
}

/** Every example's result after Run, with the details only where something went wrong. */
const CaseList: React.FC<{ cases: CaseRow[] }> = ({ cases }) => {
  const done = cases.every(row => row.status !== 'pending');
  const passed = cases.filter(row => row.status === 'passed').length;
  return (
    <div className="space-y-2" data-testid="case-results">
      {done && (
        <p className={`text-xs font-bold ${passed === cases.length ? 'text-emerald-700' : 'text-slate-800'}`} role="status">
          {passed} of {cases.length} {cases.length === 1 ? 'example' : 'examples'} passed
        </p>
      )}
      {cases.map(row => {
        const look = CASE_LOOK[row.status];
        const showDetails = row.status === 'failed' || row.status === 'error';
        return (
          <div key={row.index} className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={LABEL}>Example {row.index + 1}</span>
              <span className={`inline-flex items-center gap-1 text-xs font-semibold ${look.className}`}>
                {look.icon}
                {look.label}
                {row.time !== null && row.status === 'passed' && <span className="text-slate-400 font-medium"> · {row.time.toFixed(2)} s</span>}
              </span>
            </div>
            {showDetails && (
              <>
                <div className="text-[11px] text-slate-500">Input</div>
                <pre className={OUTPUT}>{row.input}</pre>
                {row.status === 'failed' && (
                  <>
                    <div className="text-[11px] text-slate-500">Expected</div>
                    <pre className={OUTPUT}>{row.expected}</pre>
                  </>
                )}
                <div className="text-[11px] text-slate-500">{row.status === 'error' ? 'Error' : 'Your Output'}</div>
                <pre className={`${OUTPUT} ${row.status === 'error' ? 'text-rose-300' : ''}`}>{row.output || '(no output)'}</pre>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
};

type Phase = 'starting' | 'ready' | 'submitting' | 'finished';
type Tab = 'input' | 'output';

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * The language to start a problem in: SQL for a SQL problem, otherwise the one the student already uses.
 * Coming back from a SQL problem, that is Python.
 */
function startingLanguage(question: CodingQuestion, current: CodingLanguage): CodingLanguage {
  return questionLanguage(question) ?? (current === 'sql' ? 'python' : current);
}

/** The coding round: a problem, an editor, run and submit. */
export const CodingRoom: React.FC<{ settings: ProctorSettings }> = ({ settings }) => {
  const { stream, audioContext, cameraLive } = useMediaSession();
  const router = useRouter();

  const [problem, setProblem] = useState<Problem | null>(null);
  const [phase, setPhase] = useState<Phase>('starting');
  const [language, setLanguage] = useState<CodingLanguage>('python');
  // Languages the server cannot run. Until it has answered, or if it cannot, every language counts as runnable.
  const [runnable, setRunnable] = useState<LanguageAvailability>({});
  const [drafts, setDrafts] = useState<Partial<Record<CodingLanguage, string>>>({});
  const [input, setInput] = useState('');
  const [tab, setTab] = useState<Tab>('input');
  const [result, setResult] = useState<RunView | null>(null);
  // The examples' results from the last Run; null until Run is pressed, or for a problem without examples.
  const [cases, setCases] = useState<CaseRow[] | null>(null);
  const [expected, setExpected] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [confirmingEnd, setConfirmingEnd] = useState(false);

  const alive = useRef(false);
  const started = useRef(false);
  const ending = useRef(false);
  const speaker = useRef<Speaker | null>(null);
  const problemKey = useRef<string | null>(null);

  const code = drafts[language] ?? '';
  const reviewOnly = runnable[language] === false;
  const key = problem ? `${problem.id}:${problem.number}` : null;
  problemKey.current = key;

  const goTo = (path: string) => router.push(toAppPath(path));

  const speak = useCallback(
    (first: boolean) => {
      if (!audioContext) return;
      speaker.current ??= createSpeaker({ ctx: audioContext, synthesize });
      // If the voice fails nothing is said about it: the problem is on the screen.
      void speaker.current.speak(
        `Here's your ${first ? 'first' : 'next'} problem. Read it carefully, then write and run your solution.`,
      );
    },
    [audioContext],
  );

  useEffect(() => {
    // StrictMode runs this effect, its clean-up and the effect again. `started` survives that, so the
    // interview is started once; `alive` is set again by the second run, so the result is kept.
    alive.current = true;
    if (!started.current) {
      started.current = true;
      // Which languages can run is only a hint for the dropdown: if it cannot be had, nothing is marked.
      fetchLanguageAvailability().then(
        result => {
          if (alive.current) setRunnable(result);
        },
        () => {},
      );
      void (async () => {
        try {
          const response = await startInterview('coding', { proctoring: proctoringStart(settings) });
          if (!alive.current) return;
          setProblem({
            id: response.session_id,
            question: response.question,
            number: response.question_number,
            total: response.total_questions,
          });
          setLanguage(startingLanguage(response.question, 'python'));
          setPhase('ready');
          speak(true);
        } catch (error) {
          if (!alive.current) return;
          toast.error(message(error));
          goTo('/home');
        }
      })();
    }
    return () => {
      alive.current = false;
      speaker.current?.stop();
    };
    // The room starts once, for the devices it was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A count-up timer for each problem.
  const finished = phase === 'finished';
  useEffect(() => {
    if (!key || finished) return;
    setElapsed(0);
    const timer = setInterval(() => setElapsed(seconds => seconds + 1), 1000);
    return () => clearInterval(timer);
  }, [key, finished]);

  // Warn before the tab is closed or reloaded while the round is still going.
  useEffect(() => {
    if (finished) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [finished]);

  const proctor = useProctor({
    settings,
    active: !finished,
    sessionId: problem?.id ?? null,
    questionNumber: problem?.number ?? null,
    stream,
    type: 'coding',
    onTerminate: () => void endRound('terminated_for_violations'),
  });
  const faceMissing = proctor.state.faceMissing;

  // The browser's Back asks first; leaving ends the interview like "End Interview".
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  useBackGuard(!finished, () => setConfirmingLeave(true));
  // Closing or reloading the tab mid-round ends it on the server, so it doesn't stay "active".
  useEndOnPageClose('coding', problem?.id ?? null, !finished);

  // Run and Submit wait while the camera is off or the face check can't see the student.
  const canAct = Boolean(problem) && phase === 'ready' && cameraLive && !faceMissing;

  async function run() {
    if (!problem || !canAct || running) return;
    if (reviewOnly) {
      toast.error(`${LANGUAGE_LABELS[language]} can't be run on this server. You can still submit it for review.`);
      return;
    }
    if (!code.trim()) {
      toast.error('Write some code first');
      return;
    }
    const runKey = key;
    const stale = () => !alive.current || problemKey.current !== runKey;
    // The visible examples are run first, one by one (a SQL problem shows none, so it runs as before).
    const examples = sqlProblem ? [] : problemExamples(problem.question);
    const customInput = input.trim() !== '';
    setRunning(true);
    setTab('output');
    setResult(null);
    setCases(examples.length > 0 ? examples.map((example, index) => ({ ...pendingCase(example), index })) : null);

    let exampleErrored = false;
    if (examples.length > 0) {
      const results = await runExamples(
        examples,
        caseInput => runCode({ session_id: problem.id, code, language, input: caseInput }),
        finished => {
          if (!stale()) setCases(rows => rows?.map(row => (row.index === finished.index ? finished : row)) ?? rows);
        },
      );
      if (stale()) return;
      exampleErrored = results.some(row => row.status === 'error');
    }

    // Then the student's own input, if any; with no examples it is the only run, even when empty.
    // After an example errored it is skipped: it would fail the same way, and it spares the run service.
    if ((customInput || examples.length === 0) && !exampleErrored) {
      setResult({ text: 'Running...', isError: false, time: null });
      let view: RunView;
      try {
        const tables = language === 'sql' ? tableSetup(problem.question) : '';
        const data = await runCode({
          session_id: problem.id,
          code,
          language,
          input,
          ...(tables ? { sql_setup: tables } : {}),
        });
        const text = data.error
          ? `${data.error}${data.output ? '\n' + data.output : ''}`
          : (data.output && String(data.output).trim()) || '(no output)';
        const sql = language === 'sql' && !data.error ? parseSqlResults(String(data.output ?? '')) : null;
        view = {
          text,
          isError: Boolean(data.error),
          time: typeof data.execution_time === 'number' ? data.execution_time : null,
          ...(sql ? { sql } : {}),
        };
      } catch (error) {
        view = { text: message(error), isError: true, time: null };
        if (alive.current) toast.error(view.text);
      }
      if (stale()) return;
      setResult(view);
    }
    setRunning(false);
  }

  async function submit() {
    if (!problem || !canAct || running) return;
    if (!code.trim()) {
      toast.error('Write a solution before submitting');
      return;
    }
    setPhase('submitting');
    try {
      const data = await submitCode(problem.id, {
        solution: code,
        programming_language: language,
        previous_question: problem.question,
      });
      if (!alive.current) return;
      if (data.interview_completed) {
        setPhase('finished');
        try {
          await endInterview('coding', problem.id, 'completed');
        } catch {
          // The report is opened either way.
        }
        if (alive.current) goTo(`/report/${encodeURIComponent(problem.id)}`);
        return;
      }
      setProblem({
        id: problem.id,
        question: data.question ?? {},
        number: data.question_number ?? problem.number + 1,
        total: data.total_questions ?? problem.total,
      });
      setLanguage(current => startingLanguage(data.question ?? {}, current));
      setDrafts({});
      setInput('');
      setResult(null);
      setCases(null);
      setExpected(null);
      setTab('input');
      setPhase('ready');
      speak(false);
    } catch (error) {
      if (!alive.current) return;
      toast.error(message(error));
      setPhase('ready');
    }
  }

  /** "End Interview", the Leave dialog, or strict mode's last strike. */
  async function endRound(reason: EndReason = 'ended_by_user') {
    if (ending.current) return;
    ending.current = true;
    speaker.current?.stop();
    if (!problem) {
      goTo('/home');
      return;
    }
    setPhase('finished');
    try {
      await endInterview('coding', problem.id, reason);
    } catch {
      // The report is opened either way.
    }
    if (alive.current) goTo(`/report/${encodeURIComponent(problem.id)}`);
  }

  const fillFromExample = (example: { input: string; output: string }) => {
    setInput(example.input);
    setExpected(example.output);
    setTab('input');
  };

  const sqlProblem = problem ? questionLanguage(problem.question) === 'sql' : false;
  // A SQL problem shows its question and its tables only: its example queries and answers would give the solution away.
  const examples = problem && !sqlProblem ? problemExamples(problem.question) : [];
  const constraints = problem ? constraintLines(problem.question) : [];
  const difficulty = problem?.question.difficulty;
  const tables = problem ? tableSetup(problem.question) : '';
  const sqlTables = tables ? parseTableSetup(tables) : [];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center gap-3">
        <div className={ICON_TILE}>
          <Bot size={18} />
        </div>
        <span className="text-xs font-bold text-slate-800">
          {INTERVIEW_TYPES.coding.label}
          {problem && <span className="text-slate-500 font-semibold"> · Problem {problem.number} of {problem.total}</span>}
        </span>
        {problem && (
          <span
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200"
            aria-label="Time on this problem"
          >
            <Clock size={14} className="text-[#0284C7]" />
            {clock(elapsed)}
          </span>
        )}
        <div className="flex-1" />
        {confirmingEnd ? (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">End interview?</span>
            <button type="button" className={BTN_SECONDARY} onClick={() => void endRound()}>
              Yes, End
            </button>
            <button type="button" className={BTN_PRIMARY} onClick={() => setConfirmingEnd(false)}>
              Keep Going
            </button>
          </div>
        ) : (
          <button type="button" className={BTN_TEXT} onClick={() => setConfirmingEnd(true)}>
            End Interview
          </button>
        )}
      </header>

      {(!cameraLive || faceMissing) && (
        <div className="px-4 sm:px-6 pt-4 max-w-[1400px] w-full mx-auto">
          <p className={NOTICE_ERROR} role="alert">
            {cameraLive ? FACE_MISSING : CAMERA_OFF}
          </p>
        </div>
      )}

      <div className="flex-1 w-full max-w-[1400px] mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-[minmax(300px,420px)_1fr] gap-5 items-start">
        <aside className="space-y-4">
          <div className={`${CARD} space-y-4 lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto`} data-proctor="question">
            {!problem && (
              <div className="flex items-center gap-2 py-6 text-xs font-medium text-slate-500" role="status">
                <Loader2 size={16} className="animate-spin text-[#0284C7]" />
                <span>Starting {INTERVIEW_TYPES.coding.label} interview...</span>
              </div>
            )}
            {problem && (
              <>
                {difficulty && <span className={CHIP}>{difficulty}</span>}
                <p className="text-sm font-bold text-slate-900 leading-snug whitespace-pre-line">{problemText(problem.question)}</p>
                {tables && (
                  <div className="space-y-2">
                    <span className={LABEL}>Tables</span>
                    {sqlTables.length > 0 ? (
                      sqlTables.map(table => (
                        <div key={table.name} className="space-y-1">
                          <div className="text-[11px] font-semibold text-slate-500">{table.name}</div>
                          <DataTable columns={table.columns} rows={table.rows} />
                        </div>
                      ))
                    ) : (
                      // Setup the room cannot read as tables is shown as written rather than hidden.
                      <pre className={OUTPUT}>{tables}</pre>
                    )}
                  </div>
                )}
                {examples.map((example, index) => (
                  <div key={index} className="space-y-1.5 p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                    <span className={LABEL}>Example {index + 1}</span>
                    <div className="text-[11px] text-slate-500">{sqlProblem ? 'Example query' : 'Input'}</div>
                    <pre className={OUTPUT}>{example.input}</pre>
                    <div className="text-[11px] text-slate-500">Output</div>
                    <pre className={OUTPUT}>{example.output}</pre>
                    {example.explanation && <p className="text-xs text-slate-600">{example.explanation}</p>}
                    {!sqlProblem && (
                      <button type="button" className={BTN_TEXT} onClick={() => fillFromExample(example)}>
                        Use as Input
                      </button>
                    )}
                  </div>
                ))}
                {constraints.length > 0 && (
                  <div className="space-y-1">
                    <span className={LABEL}>Constraints</span>
                    {constraints.map((line, index) => (
                      <p key={index} className="text-xs text-slate-600">
                        {line}
                      </p>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <CameraTile stream={stream} />
            <InterviewerTile speaking={false} />
          </div>
        </aside>

        {problem && (
          <section className="space-y-4 min-w-0">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5 w-52">
                <label className={LABEL}>Language</label>
                <GlideSelect
                  // A language the server cannot run is tagged, but can still be picked: the solution can be
                  // submitted and is reviewed by reading it. A SQL question is answered in SQL only.
                  options={CODING_LANGUAGES.map(value => ({
                    value,
                    label: LANGUAGE_LABELS[value],
                    tag: runnable[value] === false ? 'Review only' : undefined,
                  }))}
                  showTags
                  value={language}
                  onChange={value => setLanguage(value as CodingLanguage)}
                  disabled={sqlProblem}
                  className="w-full"
                  menuWidth="100%"
                  size="md"
                />
              </div>
              <div className="flex-1" />
              <button type="button" className={BTN_SECONDARY} disabled={!canAct || running || reviewOnly} onClick={() => void run()}>
                <Play size={14} className="text-[#0284C7]" />
                <span>Run</span>
              </button>
              <button type="button" className={BTN_PRIMARY} disabled={!canAct || running} onClick={() => void submit()}>
                <span>Submit</span>
                <Send size={14} />
              </button>
            </div>
            {sqlProblem && <p className={NOTICE_INFO}>This question is answered in SQL.</p>}
            {reviewOnly && (
              <p className="p-3 rounded-xl bg-amber-50 border border-amber-100 text-xs text-amber-800" role="status">
                {LANGUAGE_LABELS[language]} can&apos;t be run on this server. You can still submit it for review.
              </p>
            )}

            <div className="h-[420px] rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-2xs">
              <CodeEditor
                value={code}
                language={language}
                onChange={value => setDrafts(current => ({ ...current, [language]: value }))}
                onRun={() => void run()}
              />
            </div>

            <div className={`${CARD} space-y-3`}>
              <div role="tablist" className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl w-fit">
                {(['input', 'output'] as const).map(name => (
                  <button
                    key={name}
                    type="button"
                    role="tab"
                    id={`tab-${name}`}
                    aria-selected={tab === name}
                    aria-controls="io-panel"
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      tab === name ? 'bg-white text-[#0284C7] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                    onClick={() => setTab(name)}
                  >
                    {name === 'input' ? 'Input' : 'Output'}
                  </button>
                ))}
              </div>
              <div role="tabpanel" id="io-panel" aria-labelledby={`tab-${tab}`} className="space-y-3">
                {tab === 'input' ? (
                  <div className="space-y-1.5">
                    <label htmlFor="coding-input" className={LABEL}>
                      Custom Input
                    </label>
                    {examples.length > 0 && (
                      <p className="text-[11px] text-slate-500">
                        Run checks your code against every example. Add input here to try your own case as well.
                      </p>
                    )}
                    <textarea
                      id="coding-input"
                      rows={4}
                      value={input}
                      placeholder="Optional input for your program (stdin)"
                      onChange={event => {
                        setInput(event.target.value);
                        setExpected(null);
                      }}
                      className={`${INPUT} resize-none font-mono`}
                    />
                  </div>
                ) : !result && !cases ? (
                  <p className="text-xs text-slate-500">Run your code to see the output here.</p>
                ) : (
                  <>
                    {cases && <CaseList cases={cases} />}
                    {result && cases && <span className={`${LABEL} block pt-1`}>Custom Input</span>}
                    {!result ? null : result.sql ? (
                      <div data-testid="run-output" className="space-y-2">
                        {result.sql.map((part, index) =>
                          part.kind === 'rows' ? (
                            <div key={index} className="space-y-1">
                              <DataTable columns={part.columns} rows={part.rows} />
                              {part.rows.length === 0 && <p className="text-xs text-slate-500">No rows.</p>}
                            </div>
                          ) : (
                            <pre key={index} className={`${OUTPUT} ${part.kind === 'error' ? 'text-rose-300' : ''}`}>
                              {part.text}
                            </pre>
                          ),
                        )}
                      </div>
                    ) : (
                      <pre className={`${OUTPUT} ${result.isError ? 'text-rose-300' : ''}`} data-testid="run-output">
                        {result.text}
                      </pre>
                    )}
                    {result && result.time !== null && !running && <p className="text-xs text-slate-500">Ran in {result.time.toFixed(2)} s</p>}
                    {result && expected !== null && !running && (
                      <div className="space-y-1.5">
                        <span className={LABEL}>Expected Output</span>
                        <pre className={OUTPUT} data-testid="expected-output">
                          {expected}
                        </pre>
                      </div>
                    )}
                  </>
                )}
              </div>
              {phase === 'submitting' && (
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500" role="status">
                  <Loader2 size={16} className="animate-spin text-[#0284C7]" />
                  <span>Reviewing your solution...</span>
                </div>
              )}
              {phase === 'finished' && (
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500" role="status">
                  <Loader2 size={16} className="animate-spin text-[#0284C7]" />
                  <span>Opening your report...</span>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
      {confirmingLeave && !finished && (
        <LeaveConfirmDialog
          onStay={() => setConfirmingLeave(false)}
          onLeave={() => {
            setConfirmingLeave(false);
            void endRound();
          }}
        />
      )}
      <ProctorOverlay state={proctor.state} onReturnToFullscreen={() => void proctor.returnToFullscreen()} onDismissNotice={proctor.dismissNotice} />
    </div>
  );
};
