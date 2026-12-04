import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  apiGetSession,
  apiLogin,
  apiLogout,
  ApiUserDto,
  apiGetJobRecommendations,
  apiGetJobDescriptionMatches,
  apiGetJobs,
  apiGetJobDetail,
} from './api.service';
import * as tokenStorage from '@/lib/auth/token-storage';
import type { RecommendationJob } from '@/types/resume';

describe('api.service typed endpoints', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('apiGetSession returns null user when no tokens are stored', async () => {
    vi.spyOn(tokenStorage, 'getAccessToken').mockReturnValue(null);
    vi.spyOn(tokenStorage, 'getRefreshToken').mockReturnValue(null);

    const result = await apiGetSession();
    expect(result.user).toBeNull();
    expect(result.error).toBeNull();
  });

  it('apiGetSession returns typed ApiUserDto on valid session response', async () => {
    vi.spyOn(tokenStorage, 'getAccessToken').mockReturnValue('mock-access-token');

    const mockUser: ApiUserDto = {
      id: 'usr_1',
      fullName: 'Alex Test',
      email: 'alex@example.com',
      role: 'USER',
      imageUrl: null,
    };

    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ user: mockUser }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const result = await apiGetSession();
    expect(result.user).toEqual(mockUser);
    expect(result.user?.role).toBe('USER');
    expect(result.error).toBeNull();
  });

  it('apiLogin returns typed ApiUserDto and stores bearer tokens', async () => {
    const mockUser: ApiUserDto = {
      id: 'usr_2',
      fullName: 'Jane Recruiter',
      email: 'jane@example.com',
      role: 'RECRUITER',
      imageUrl: 'https://example.com/avatar.jpg',
    };

    const setTokensSpy = vi.spyOn(tokenStorage, 'setTokens').mockImplementation(() => {});

    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: mockUser,
          accessToken: 'access-jwt-123',
          refreshToken: 'refresh-jwt-456',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    );

    const result = await apiLogin('jane@example.com', 'SecureP@ss123');
    expect(result.user).toEqual(mockUser);
    expect(setTokensSpy).toHaveBeenCalledWith('access-jwt-123', 'refresh-jwt-456');
    expect(result.error).toBeNull();
  });

  it('apiLogout dispatches revoke call and clears client auth tokens', async () => {
    vi.spyOn(tokenStorage, 'getRefreshToken').mockReturnValue('refresh-123');
    const clearSpy = vi.spyOn(tokenStorage, 'clearTokens').mockImplementation(() => {});

    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const result = await apiLogout();
    expect(result.success).toBe(true);
    expect(clearSpy).toHaveBeenCalled();
  });
});

const RESUME_ID = '3f1c2a9e-7b4d-4e8a-9c21-5d6f7a8b9c0d';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockFetch(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  global.fetch = fetchMock;
  return fetchMock;
}

const recommendation: RecommendationJob = {
  id: 'job-1',
  jobId: 'job-1',
  title: 'Backend Engineer',
  company: 'Acme',
  location: 'Berlin, Germany',
  matchScore: 82,
  employmentType: 'Full-time',
  jobType: 'Full-time',
  workMode: 'Hybrid',
  url: 'https://example.com/jobs/1',
  matchedSkills: ['Go', 'PostgreSQL'],
  missingSkills: ['Kafka'],
  matchReasons: ['Matches 2 of 3 listed skills'],
  breakdown: { band: 'skills_matched', skillCoverage: 0.67, semanticFit: 0.7, requiredSkills: 3 },
  postedDate: '2026-11-20T10:00:00.000Z',
};

describe('jobs API', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(tokenStorage, 'getAccessToken').mockReturnValue('access-token');
  });

  describe('apiGetJobRecommendations', () => {
    it('reads scraped-job recommendations for the resume', async () => {
      const fetchMock = mockFetch(jsonResponse({ jobs: [recommendation], total: 1 }));

      const result = await apiGetJobRecommendations(RESUME_ID);

      expect(fetchMock.mock.calls[0][0]).toBe(`/api/jobs/recommendations/${RESUME_ID}`);
      expect(result).toEqual({ jobs: [recommendation], total: 1, error: null });
    });

    it('asks for confirmation on 409 EXPERIENCE_LEVEL_REQUIRED', async () => {
      mockFetch(jsonResponse({ error: 'EXPERIENCE_LEVEL_REQUIRED', scoreStatus: 'awaiting_confirmation', score: null }, 409));

      const result = await apiGetJobRecommendations(RESUME_ID);

      expect(result.confirmationRequired).toBe(true);
      expect(result.error).toBe('EXPERIENCE_LEVEL_REQUIRED');
      expect(result.jobs).toEqual([]);
    });

    it('flags the matching service as unavailable on 503', async () => {
      mockFetch(jsonResponse({ error: 'RECOMMENDATIONS_UNAVAILABLE', message: 'Try again in a minute.' }, 503));

      const result = await apiGetJobRecommendations(RESUME_ID);

      expect(result.unavailable).toBe(true);
      expect(result.confirmationRequired).toBeUndefined();
      expect(result.jobs).toEqual([]);
    });

    it('returns other errors without the unavailable or confirmation flags', async () => {
      mockFetch(jsonResponse({ error: 'NOT_FOUND', message: 'Resume not found.' }, 404));

      const result = await apiGetJobRecommendations(RESUME_ID);

      expect(result.error).toBe('Resume not found.');
      expect(result.unavailable).toBeUndefined();
      expect(result.confirmationRequired).toBeUndefined();
    });

    it('does not call the API for a resume that is not saved on the server', async () => {
      const fetchMock = mockFetch(jsonResponse({}));

      const result = await apiGetJobRecommendations('local-draft-1');

      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.confirmationRequired).toBe(true);
    });
  });

  describe('apiGetJobDescriptionMatches', () => {
    it('maps pasted job-description matches to RecommendationJob', async () => {
      const fetchMock = mockFetch(
        jsonResponse({
          matches: [
            {
              match: {
                id: 'match-1',
                overallMatchScore: 71,
                matchingTechnicalSkills: ['React'],
                missingTechnicalSkills: ['GraphQL'],
              },
              jobDescription: { id: 'jd-1', title: 'Frontend Dev', company: 'Beta', location: 'Remote', content: 'Build UIs' },
            },
            { match: { id: 'match-2' }, jobDescription: { id: 'jd-2' } },
          ],
        })
      );

      const result = await apiGetJobDescriptionMatches(RESUME_ID);

      expect(fetchMock.mock.calls[0][0]).toBe(`/api/resumes/${RESUME_ID}/job-matches`);
      expect(result.jobs).toEqual([
        {
          id: 'match-1',
          title: 'Frontend Dev',
          company: 'Beta',
          location: 'Remote',
          matchScore: 71,
          matchedSkills: ['React'],
          missingSkills: ['GraphQL'],
          summary: 'Build UIs',
        },
      ]);
      expect(result.total).toBe(1);
    });

    it('asks for confirmation on 409', async () => {
      mockFetch(jsonResponse({ error: 'EXPERIENCE_LEVEL_REQUIRED' }, 409));

      const result = await apiGetJobDescriptionMatches(RESUME_ID);

      expect(result.confirmationRequired).toBe(true);
    });
  });

  describe('apiGetJobs', () => {
    it('requests one page with limit and offset', async () => {
      const job = { id: 'job-1', title: 'Backend Engineer', company: 'Acme', platform: 'Google Careers', skills: ['Go'] };
      const fetchMock = mockFetch(jsonResponse({ jobs: [job], total: 41, limit: 20, offset: 20 }));

      const result = await apiGetJobs({ limit: 20, offset: 20 });

      expect(fetchMock.mock.calls[0][0]).toBe('/api/jobs?limit=20&offset=20');
      expect(result).toEqual({ jobs: [job], total: 41, limit: 20, offset: 20, error: null });
    });

    it('returns an empty page with the error when the request fails', async () => {
      mockFetch(jsonResponse({ error: 'FORBIDDEN', message: 'Not allowed.' }, 403));

      const result = await apiGetJobs();

      expect(result.jobs).toEqual([]);
      expect(result.total).toBe(0);
      expect(result.error).toBe('Not allowed.');
    });
  });

  describe('apiGetJobDetail', () => {
    it('returns the canonical job', async () => {
      const detail = {
        id: 'job-1',
        job: { title: 'Backend Engineer', summary: 'Build services' },
        compensation: { currency: 'EUR', minimumSalary: 60000, maximumSalary: 80000, salaryPeriod: 'Yearly', bonus: true, equity: false },
        jobUrl: 'https://example.com/jobs/1',
      };
      const fetchMock = mockFetch(jsonResponse(detail));

      const result = await apiGetJobDetail('job-1');

      expect(fetchMock.mock.calls[0][0]).toBe('/api/jobs/job-1');
      expect(result).toEqual({ job: detail, error: null, notFound: false });
    });

    it('reports a missing job as notFound', async () => {
      mockFetch(jsonResponse({ error: 'NOT_FOUND', message: 'Job not found' }, 404));

      const result = await apiGetJobDetail('gone');

      expect(result.notFound).toBe(true);
      expect(result.job).toBeNull();
    });

    it('reports other failures without notFound', async () => {
      mockFetch(new Response('down', { status: 502, statusText: 'Bad Gateway' }));

      const result = await apiGetJobDetail('job-1');

      expect(result.notFound).toBe(false);
      expect(result.job).toBeNull();
      expect(result.error).toContain('502');
    });
  });
});
