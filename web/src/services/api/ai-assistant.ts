'use client';

import { getAccessToken, getRefreshToken, setTokens } from '@/lib/auth/token-storage';
import type { AiChatMessage, AiJobSearchResult, AiJobSuggestions, AiNavigationAction, AiProposal, JdTailorAnalysis } from '@/lib/ai/assistant-types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(response.status, body?.message || body?.error || `HTTP ${response.status}`);
  }
  return body as T;
}

function authHeaders(): HeadersInit {
  const token = getAccessToken();
  return token
    ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    : { 'Content-Type': 'application/json' };
}

async function refreshAccessToken(): Promise<boolean> {
  const refresh = getRefreshToken();
  if (!refresh) return false;
  const response = await fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ refreshToken: refresh }),
  });
  if (!response.ok) return false;
  const body = await response.json().catch(() => ({}));
  if (!body?.accessToken || !body?.refreshToken) return false;
  setTokens(body.accessToken, body.refreshToken);
  return true;
}

export async function apiGetAiHistory(resumeId: string, conversationId?: string | null): Promise<{
  conversationId: string | null;
  provider?: string;
  model?: string;
  messages: AiChatMessage[];
  proposals: AiProposal[];
}> {
  const query = conversationId ? `?conversationId=${encodeURIComponent(conversationId)}` : '';
  const response = await fetch(`/api/resumes/${resumeId}/ai/chat${query}`, { headers: authHeaders(), credentials: 'include' });
  const body = await readJson<{
    conversationId?: string | null;
    provider?: string;
    model?: string;
    messages?: AiChatMessage[];
    proposals?: AiProposal[];
  }>(response);
  return {
    conversationId: body.conversationId || null,
    provider: body.provider,
    model: body.model,
    messages: body.messages || [],
    proposals: body.proposals || [],
  };
}

export async function apiClearAiHistory(resumeId: string, conversationId?: string | null): Promise<{ cleared: boolean }> {
  const query = conversationId ? `?conversationId=${encodeURIComponent(conversationId)}` : '';
  const response = await fetch(`/api/resumes/${resumeId}/ai/chat${query}`, {
    method: 'DELETE',
    headers: authHeaders(),
    credentials: 'include',
  });
  return readJson(response);
}

export async function apiListAiProposals(resumeId: string): Promise<AiProposal[]> {
  const response = await fetch(`/api/resumes/${resumeId}/ai/proposals`, { headers: authHeaders(), credentials: 'include' });
  const body = await readJson<{ proposals?: AiProposal[] }>(response);
  return body.proposals || [];
}

export async function apiDecideProposal(
  resumeId: string,
  proposalId: string,
  decision: 'accept' | 'decline',
  force = false
): Promise<{ conflict?: boolean }> {
  const send = () =>
    fetch(`/api/resumes/${resumeId}/ai/proposals/${proposalId}/${decision === 'accept' ? 'accept' : 'decline'}`, {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'include',
      body: JSON.stringify({ force }),
    });
  let response = await send();
  if (response.status === 401 && (await refreshAccessToken())) {
    response = await send();
  }
  if (response.status === 409) return { conflict: true };
  await readJson(response);
  return {};
}

export async function apiRestoreResumeVersion(resumeId: string, versionId: string): Promise<void> {
  const response = await fetch(`/api/resumes/${resumeId}/versions/${versionId}/restore`, {
    method: 'POST',
    headers: authHeaders(),
    credentials: 'include',
    body: JSON.stringify({}),
  });
  await readJson(response);
}

export interface AiStreamHandlers {
  onMeta?: (meta: { conversationId?: string; provider?: string; model?: string }) => void;
  onTextDelta?: (delta: string) => void;
  onToolCall?: (data: { toolName: string }) => void;
  onToolResult?: (data: { toolName: string; output?: unknown }) => void;
  onProposal?: (proposal: AiProposal) => void;
  onNavigation?: (action: AiNavigationAction) => void;
  onJobSuggestions?: (data: AiJobSuggestions) => void;
  onJobSearch?: (data: AiJobSearchResult) => void;
  onDone?: (data: {
    conversationId: string;
    message: string;
    proposals: AiProposal[];
    actions?: AiNavigationAction[];
    jobSuggestions?: AiJobSuggestions | null;
    jobSearch?: AiJobSearchResult | null;
    createdAt?: string;
  }) => void;
  onError?: (message: string) => void;
}

export async function streamAiChat(
  resumeId: string,
  payload: { message: string; conversationId?: string; jobDescription?: string; mode?: 'chat' | 'tailor' },
  handlers: AiStreamHandlers,
  signal?: AbortSignal
): Promise<void> {
  const request = () =>
    fetch(`/api/resumes/${resumeId}/ai/chat`, {
      method: 'POST',
      headers: { ...authHeaders(), Accept: 'text/event-stream' },
      credentials: 'include',
      body: JSON.stringify(payload),
      signal,
    });

  let response = await request();
  if (response.status === 401 && (await refreshAccessToken())) {
    response = await request();
  }
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(response.status, body?.message || body?.error || `HTTP ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() || '';
    for (const frame of frames) {
      if (!frame.trim()) continue;
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of frame.split(/\r?\n/)) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) continue;
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(dataLines.join('\n'));
      } catch {
        continue;
      }
      if (eventName === 'meta') handlers.onMeta?.(data as { conversationId?: string; provider?: string; model?: string });
      else if (eventName === 'text-delta' && typeof data.delta === 'string') handlers.onTextDelta?.(data.delta);
      else if (eventName === 'tool-call') handlers.onToolCall?.(data as { toolName: string });
      else if (eventName === 'tool-result') handlers.onToolResult?.(data as { toolName: string; output?: unknown });
      else if (eventName === 'proposal') handlers.onProposal?.(data as unknown as AiProposal);
      else if (eventName === 'navigation') handlers.onNavigation?.(data as unknown as AiNavigationAction);
      else if (eventName === 'job-suggestions') handlers.onJobSuggestions?.(data as unknown as AiJobSuggestions);
      else if (eventName === 'job-search') handlers.onJobSearch?.(data as unknown as AiJobSearchResult);
      else if (eventName === 'done') handlers.onDone?.(data as {
        conversationId: string;
        message: string;
        proposals: AiProposal[];
        actions?: AiNavigationAction[];
        jobSuggestions?: AiJobSuggestions | null;
        jobSearch?: AiJobSearchResult | null;
        createdAt?: string;
      });
      else if (eventName === 'error') handlers.onError?.(typeof data.message === 'string' ? data.message : 'Assistant error');
    }
  }
}

export async function apiFetchMoreJobs(params: {
  role: string;
  location: string;
  nextPageToken?: string | null;
}): Promise<AiJobSearchResult> {
  const query = new URLSearchParams({ role: params.role, location: params.location });
  if (params.nextPageToken) query.set('next_page_token', params.nextPageToken);
  const send = () =>
    fetch(`/api/jobs/live-search?${query.toString()}`, { headers: authHeaders(), credentials: 'include' });
  let response = await send();
  if (response.status === 401 && (await refreshAccessToken())) {
    response = await send();
  }
  return readJson<AiJobSearchResult>(response);
}

export async function apiTailorJobDescription(
  resumeId: string,
  payload: { jobDescription: string; targetRole?: string }
): Promise<JdTailorAnalysis> {
  const response = await fetch(`/api/resumes/${resumeId}/ai/tailor`, {
    method: 'POST',
    headers: authHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const body = await readJson<{ analysis: Partial<JdTailorAnalysis> & { note?: string } }>(response);
  const analysis = body.analysis || {};
  return {
    jobDescriptionId: analysis.jobDescriptionId || '',
    matchScore: analysis.matchScore || 0,
    matchedKeywords: analysis.matchedKeywords || [],
    missingKeywords: analysis.missingKeywords || [],
    relevantExperienceIds: analysis.relevantExperienceIds || [],
    manualSkillRecommendations: analysis.manualSkillRecommendations || [],
    guidance: analysis.guidance?.length ? analysis.guidance : analysis.note ? [analysis.note] : [],
  };
}
