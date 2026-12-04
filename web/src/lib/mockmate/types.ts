import type { ProjectLike } from "./format";
import type { ServerIntegrity } from "./proctor/types";

/** Shared API response types. Each page adds only the fields it reads. */

/** A project is a plain string or an object `formatProject` can describe. */
export type ProfileProject = string | ProjectLike;

/** The profile's summary: a string, or an object holding the text and projects. */
export interface ProfileSummary {
  resume_summary?: string | null;
  summary?: string | null;
  projects_summary?: ProfileProject[] | null;
}

export interface Profile {
  name?: string | null;
  email?: string | null;
  experience_level?: string | null;
  years_of_experience?: number | string | null;
  skills?: string[];
  summary?: string | ProfileSummary | null;
  projects?: ProfileProject[] | null;
  keywords?: { tools?: string[] | null; job_titles?: string[] | null } | null;
}

export interface RecentInterview {
  session_id: string;
  interview_type?: string | null;
  role?: string | null;
  completed_at?: string | number | null;
  overall_score?: number | null;
  answered_questions?: number | null;
  total_questions?: number | null;
  session_status?: string | null;
  /** True when the integrity check flagged the session; null when it has no integrity data. */
  integrity_flagged?: boolean | null;
}

export interface SkillAnalysis {
  strong_skills?: string[] | null;
  weak_areas?: string[] | null;
}

/** Average score for one interview type, over that type's scored sessions. */
export interface TypeScore {
  average?: number | null;
  sessions?: number | null;
}

export interface Dashboard {
  total_interviews?: number;
  average_score?: number;
  completion_rate?: number;
  /** Keyed by interview type (technical, hr, star, coding). */
  type_scores?: Record<string, TypeScore | null> | null;
  skill_analysis?: SkillAnalysis | null;
  recent_interviews?: (RecentInterview | null)[] | null;
  /** All scored sessions, not only this page's; the dashboard page counts pages from it. */
  recent_interviews_total?: number;
}

/** The sub-scores a report may carry; the report page labels each one. */
export interface ReportScores {
  communication_score?: number | string | null;
  cultural_fit_score?: number | string | null;
  motivation_score?: number | string | null;
  clarity_score?: number | string | null;
  situation_score?: number | string | null;
  task_score?: number | string | null;
  action_score?: number | string | null;
  result_score?: number | string | null;
  star_structure_score?: number | string | null;
}

/** An AI report, stored on the session detail or returned by a feedback endpoint. */
export interface Report extends ReportScores {
  overall_score?: number | string | null;
  feedback_summary?: string | null;
  strengths?: string[] | null;
  areas_for_improvement?: string[] | null;
  recommendations?: string[] | null;
}

/** One question of a session, with its answer and evaluation. */
export interface SessionQuestion {
  question_number?: number | string | null;
  question?: string | null;
  answer?: string | null;
  overall_score?: number | string | null;
  scores?: Record<string, number | string | null> | null;
  feedback?: string | null;
  improvement_suggestions?: string | null;
  star_guidance?: string | null;
  /** Coding questions only. */
  difficulty?: string | null;
  language?: string | null;
  correct?: boolean | null;
  output?: string | null;
  reference_solution?: string | null;
}

/** GET /api/v1/dashboard/session/<id>. */
export interface SessionDetail {
  interview_type?: string | null;
  role?: string | null;
  created_at?: string | number | null;
  completed_at?: string | number | null;
  experience_level?: string | null;
  overall_score?: number | string | null;
  report?: Report | null;
  questions?: (SessionQuestion | null)[] | null;
  /** The integrity check's summary and events; null for a session without proctoring. */
  integrity?: ServerIntegrity | null;
}
