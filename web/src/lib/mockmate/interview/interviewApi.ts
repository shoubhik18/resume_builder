import { api } from "../api";
import type { EndReason } from "../proctor/types";
import { INTERVIEW_TYPES, type InterviewType } from "./types";

export type SpokenInterviewType = Exclude<InterviewType, "coding">;

/** A coding problem. Every key is optional and unknown extra keys are kept. */
export interface CodingQuestion {
  problem?: string;
  question?: string;
  difficulty?: string;
  examples?: unknown[];
  test_cases?: unknown[];
  constraints?: unknown[] | string;
  [key: string]: unknown;
}

export interface SpokenStartResponse {
  session_id: string;
  question: string;
  question_number: number;
  total_questions: number;
  interview_completed: boolean;
  is_warmup?: boolean;
}

export interface CodingStartResponse {
  session_id: string;
  question: CodingQuestion;
  question_number: number;
  total_questions: number;
  skills?: string[];
  interview_completed: boolean;
}

/** Spoken types return a string question, coding returns an object. Distributes over a union of types. */
export type StartResponse<T extends InterviewType = InterviewType> = T extends "coding"
  ? CodingStartResponse
  : SpokenStartResponse;

export interface SubmitAnswerBody {
  question: string;
  answer: string;
}

export interface SubmitAnswerResponse {
  scores?: unknown;
  ai_response?: string;
  feedback?: string;
  interview_completed: boolean;
}

export interface NextQuestionBody {
  question: string;
  user_answer?: string;
}

export interface NextQuestionResponse {
  question: string | CodingQuestion;
  question_number: number;
  total_questions: number;
  interview_completed: boolean;
  is_followup?: boolean;
  is_warmup?: boolean;
}

export interface TranscribeResponse {
  text: string;
  language?: string;
  is_silent?: boolean;
}

/** The integrity check's settings, sent when the round starts. */
export interface ProctoringStart {
  consented_at: string;
  strict_mode: boolean;
  face_check_available: boolean;
  client: { user_agent: string; screen_extended: boolean | null };
}

export interface StartBody {
  proctoring?: ProctoringStart;
}

export function startInterview<T extends InterviewType>(type: T, body: StartBody = {}): Promise<StartResponse<T>> {
  return api<StartResponse<T>>(INTERVIEW_TYPES[type].start, { method: "POST", body });
}

export function submitAnswer(
  type: SpokenInterviewType,
  id: string,
  body: SubmitAnswerBody,
): Promise<SubmitAnswerResponse> {
  const submit = INTERVIEW_TYPES[type].submit;
  if (!submit) throw new Error(`The ${type} interview has no submit-answer endpoint.`);
  return api<SubmitAnswerResponse>(submit(id), {
    method: "POST",
    body: { question: body.question, answer: body.answer },
  });
}

export function nextQuestion(
  type: InterviewType,
  id: string,
  body: NextQuestionBody,
): Promise<NextQuestionResponse> {
  const payload: NextQuestionBody = { question: body.question };
  if (body.user_answer !== undefined) payload.user_answer = body.user_answer;
  return api<NextQuestionResponse>(INTERVIEW_TYPES[type].next(id), {
    method: "POST",
    body: payload,
  });
}

/**
 * Ends the round on the server. `reason` is stored with the session; without it the server assumes
 * "completed". `keepalive` lets the request finish while the page is closing.
 */
export async function endInterview(
  type: InterviewType,
  id: string,
  reason?: EndReason,
  options: { keepalive?: boolean } = {},
): Promise<void> {
  await api(INTERVIEW_TYPES[type].end(id), {
    method: "PUT",
    ...(reason ? { body: { reason } } : {}),
    keepalive: options.keepalive,
  });
}

export function transcribe(blob: Blob): Promise<TranscribeResponse> {
  const name = blob.type.includes("mp4") ? "answer.mp4" : "answer.webm";
  const form = new FormData();
  form.append("audio", blob, name);
  return api<TranscribeResponse>("/api/v1/interview/speech-to-text", { method: "POST", body: form });
}

export function synthesize(text: string, signal?: AbortSignal): Promise<Blob> {
  return api<Blob>("/api/v1/interview/text-to-speech", {
    method: "POST",
    body: { text },
    blob: true,
    signal,
  });
}
