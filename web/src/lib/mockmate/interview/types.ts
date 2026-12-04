export type InterviewType = "technical" | "hr" | "star" | "coding";

export interface InterviewTypeConfig {
  label: string;
  kicker: string;
  blurb: string;
  start: string;
  /** Spoken types only. */
  submit?: (id: string) => string;
  next: (id: string) => string;
  /** Spoken types only. */
  feedback?: (id: string) => string;
  end: (id: string) => string;
}

export const INTERVIEW_TYPES: Record<InterviewType, InterviewTypeConfig> = {
  technical: {
    label: "Technical",
    kicker: "Skills & systems",
    blurb: "Deep-dive questions from your resume stack.",
    start: "/api/v1/interview/technical/start",
    submit: (id) => `/api/v1/interview/technical/${id}/submit-answer`,
    next: (id) => `/api/v1/interview/technical/${id}/next-question`,
    feedback: (id) => `/api/v1/interview/technical/${id}/feedback`,
    end: (id) => `/api/v1/interview/technical/${id}/end`,
  },
  hr: {
    label: "HR",
    kicker: "Fit & communication",
    blurb: "Warm-up plus workplace and motivation questions.",
    start: "/api/v1/interview/hr/start",
    submit: (id) => `/api/v1/interview/hr/${id}/submit-answer`,
    next: (id) => `/api/v1/interview/hr/${id}/next-question`,
    feedback: (id) => `/api/v1/interview/hr/${id}/feedback`,
    end: (id) => `/api/v1/interview/hr/${id}/end`,
  },
  star: {
    label: "STAR",
    kicker: "Behavioral stories",
    blurb: "Situation, Task, Action, Result — structured stories.",
    start: "/api/v1/interview/star/start",
    submit: (id) => `/api/v1/interview/star/${id}/submit-answer`,
    next: (id) => `/api/v1/interview/star/${id}/next-question`,
    feedback: (id) => `/api/v1/interview/star/${id}/feedback`,
    end: (id) => `/api/v1/interview/star/${id}/end`,
  },
  coding: {
    label: "Coding",
    kicker: "Write & run",
    blurb: "Problems tailored to your languages. Run code, then submit.",
    start: "/api/v1/interview/coding/start",
    next: (id) => `/api/v1/interview/coding/${id}/next-question`,
    end: (id) => `/api/v1/interview/coding/${id}/end`,
  },
};

export function isInterviewType(value: string | undefined): value is InterviewType {
  return !!value && Object.hasOwn(INTERVIEW_TYPES, value);
}
