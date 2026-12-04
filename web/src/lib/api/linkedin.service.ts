import {
  LinkedinProfile,
  ScoreReport,
  ProfileOptimizationMakeover,
} from '@/types/linkedin';
import { fetchApi } from '@/lib/api/api.service';
import { DEFAULT_LINKEDIN_CAREER_LEVEL } from '@/lib/linkedin/career-level';

function throwOnError<T>(data: T | null, error: string | null, status: number): T {
  if (error || data === null) {
    throw new Error(error || `Request failed (${status})`);
  }
  return data;
}

export interface ScrapeLinkedInResponse {
  success: boolean;
  jobId?: number;
  runId?: string;
  profile?: LinkedinProfile;
  scoreReport?: ScoreReport;
  error?: string;
}

export async function apiScrapeLinkedInProfile(
  profileUrl: string,
  targetJobRole = 'Full Stack Developer',
  careerLevel: string = DEFAULT_LINKEDIN_CAREER_LEVEL,
  scoringProfile = 'general',
  resumeId?: string
): Promise<ScrapeLinkedInResponse> {
  const body: Record<string, string> = {
    profileUrl,
    targetJobRole,
    careerLevel,
    scoringProfile,
  };
  if (resumeId) body.resumeId = resumeId;

  const { data, error, status } = await fetchApi<ScrapeLinkedInResponse>('/linkedin/scrape', {
    method: 'POST',
    body: JSON.stringify(body),
  });

  const parsed = throwOnError(data, error, status);
  if (parsed.success === false) {
    throw new Error(parsed.error || 'Failed to scrape and evaluate LinkedIn profile.');
  }
  return parsed;
}

export async function apiEvaluateLinkedInProfile(
  profileId: number,
  targetJobRole = 'Full Stack Developer',
  careerLevel: string = DEFAULT_LINKEDIN_CAREER_LEVEL,
  scoringProfile = 'general'
): Promise<ScoreReport> {
  const { data, error, status } = await fetchApi<{ success: boolean; data: ScoreReport; error?: string }>(
    `/linkedin/${profileId}/score`,
    {
      method: 'POST',
      body: JSON.stringify({
        targetJobRole,
        careerLevel,
        scoringProfile,
      }),
    }
  );

  const json = throwOnError(data, error, status);
  if (!json.success) {
    throw new Error(json.error || 'Failed to evaluate profile score.');
  }
  return json.data;
}

export async function apiGetLinkedInProfileReports(profileId: number): Promise<ScoreReport[]> {
  const { data, error, status } = await fetchApi<{ success: boolean; data: ScoreReport[]; error?: string }>(
    `/linkedin/${profileId}/reports`
  );

  const json = throwOnError(data, error, status);
  if (!json.success) {
    throw new Error(json.error || 'Failed to fetch score reports.');
  }
  return json.data;
}

export async function apiGetLinkedInOptimizations(
  profileId: number,
  targetJobRole = 'Full Stack Developer',
  careerLevel: string = DEFAULT_LINKEDIN_CAREER_LEVEL
): Promise<ProfileOptimizationMakeover> {
  const { data, error, status } = await fetchApi<{
    success: boolean;
    data: ProfileOptimizationMakeover;
    error?: string;
  }>(`/linkedin/${profileId}/optimize`, {
    method: 'POST',
    body: JSON.stringify({
      targetJobRole,
      careerLevel,
    }),
  });

  const json = throwOnError(data, error, status);
  if (!json.success) {
    throw new Error(json.error || 'Failed to generate profile optimizations.');
  }
  return json.data;
}

export async function apiDeleteLinkedInProfile(profileId: number): Promise<void> {
  const { data, error, status } = await fetchApi<{ success: boolean; error?: string }>(
    `/linkedin/profiles/${profileId}`,
    { method: 'DELETE' }
  );

  const json = throwOnError(data, error, status);
  if (json.success === false) {
    throw new Error(json.error || 'Failed to delete saved profile.');
  }
}

export async function apiGetLinkedInProfiles(): Promise<LinkedinProfile[]> {
  const { data, error, status } = await fetchApi<LinkedinProfile[] | { error?: string }>(
    '/linkedin/profiles'
  );

  const payload = throwOnError(data, error, status);
  if (!Array.isArray(payload)) {
    throw new Error((payload as { error?: string }).error || 'Failed to fetch profiles.');
  }
  return payload;
}