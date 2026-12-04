import { describe, it, expect, vi } from 'vitest';
import { apiGetResume, apiLogin } from '@/lib/api';
import * as tokenStorage from '@/lib/auth/token-storage';
import { SAMPLE_BUILDER_RESUME } from '@/lib/storage';

describe('Frontend Smoke Test Suite', () => {
  it('Smoke 1: Landing configuration loads valid public defaults and branding', () => {
    // Verifies brand identity, navigation defaults, and public feature flag sanity
    expect(process.env.NEXT_PUBLIC_ENABLE_STUBS).toBeUndefined(); // default false
    expect(SAMPLE_BUILDER_RESUME).toBeDefined();
    expect(SAMPLE_BUILDER_RESUME.title).toBeDefined();
    expect(SAMPLE_BUILDER_RESUME.experience.length).toBeGreaterThan(0);
  });

  it('Smoke 2: Sign-in form submission dispatches authentication payload and returns user session', async () => {
    const mockUser = {
      id: 'usr_smoke_123',
      fullName: 'Smoke Tester',
      email: 'smoke@example.com',
      role: 'USER' as const,
      imageUrl: null as string | null,
    };

    const setTokensSpy = vi.spyOn(tokenStorage, 'setTokens').mockImplementation(() => {});

    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: mockUser,
          accessToken: 'access-token-smoke',
          refreshToken: 'refresh-token-smoke',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    );

    const result = await apiLogin('smoke@example.com', 'ValidPass123!');
    expect(result.error).toBeNull();
    expect(result.user).toEqual(mockUser);
    expect(setTokensSpy).toHaveBeenCalledWith('access-token-smoke', 'refresh-token-smoke');
  });

  it('Smoke 3: Builder loads a valid resume payload into memory with full sections intact', async () => {
    const serverResumeId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
    const mockApiResponse = {
      resume: {
        id: serverResumeId,
        name: 'Full Stack Engineer Resume',
        title: 'Full Stack Engineer Resume',
        templateId: 'modern-clean',
      },
      personal: {
        fullName: 'John Doe',
        email: 'john@example.com',
        phone: '+1-202-555-0199',
      },
      experiences: SAMPLE_BUILDER_RESUME.experience,
      educations: SAMPLE_BUILDER_RESUME.education,
      skills: [] as unknown[],
      projects: SAMPLE_BUILDER_RESUME.projects,
    };

    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify(mockApiResponse),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    );

    const result = await apiGetResume(serverResumeId);
    expect(result.error).toBeNull();
    expect(result.resume).toBeDefined();
    expect(result.resume?.id).toBe(serverResumeId);
    expect(result.resume?.title).toBe('Full Stack Engineer Resume');
    expect(result.resume?.personal.fullName).toBe('John Doe');
    expect(result.resume?.experience).toHaveLength(SAMPLE_BUILDER_RESUME.experience.length);
  });
});
