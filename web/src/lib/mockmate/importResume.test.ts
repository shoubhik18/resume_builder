import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { BuilderResume } from '@/types/resume';

vi.mock('@/lib/api/api.service', () => ({
  apiGetResume: vi.fn(),
  apiListResumes: vi.fn(),
  isServerResumeId: (id: string) => /^[0-9a-f-]{36}$/i.test(id),
}));

vi.mock('@/lib/mockmate/api', () => ({
  api: vi.fn(),
}));

import { apiGetResume } from '@/lib/api/api.service';
import { api } from '@/lib/mockmate/api';
import { importGetHiredResumeToMockMate } from './importResume';

const resumeId = '11111111-2222-3333-4444-555555555555';

describe('importGetHiredResumeToMockMate', () => {
  beforeEach(() => {
    vi.mocked(apiGetResume).mockReset();
    vi.mocked(api).mockReset();
  });

  it('posts mapped payload to import-from-parent', async () => {
    vi.mocked(apiGetResume).mockResolvedValue({
      resume: {
        id: resumeId,
        title: 'CV',
        experienceLevel: 'fresher',
        personal: { fullName: 'Sam', jobTitle: 'Dev', email: 's@x.com', phone: '', location: '', website: '', linkedin: '', github: '' },
        summary: 'Hi',
        skills: [{ id: '1', name: 'Tools', skills: ['Git'] }],
        experience: [],
        projects: [],
        education: [],
        certifications: [],
        languages: [],
        achievements: [],
        interests: '',
        references: [],
        theme: {} as BuilderResume['theme'],
        sectionOrder: [],
        hiddenSections: [],
        createdAt: 1,
        updatedAt: 2,
        templateId: 'modern',
      } as BuilderResume,
      error: null,
    });
    vi.mocked(api).mockResolvedValue({ message: 'ok' });

    const result = await importGetHiredResumeToMockMate(resumeId, 's@x.com');
    expect(result.message).toBe('ok');
    expect(api).toHaveBeenCalledWith(
      '/api/v1/profile/import-from-parent',
      expect.objectContaining({
        method: 'POST',
        body: expect.objectContaining({
          source_resume_id: resumeId,
          skills: ['Git'],
          experience_level: 'Entry',
        }),
      }),
    );
  });
});