import { apiGetResume, apiListResumes, isServerResumeId } from '@/lib/api/api.service';
import { api } from '@/lib/mockmate/api';
import {
  builderResumeToMockMateImport,
  type MockMateParentImportPayload,
} from '@/lib/mockmate/canonicalToMockmateProfile';

export interface ParentImportResult {
  payload: MockMateParentImportPayload;
  message: string;
}

export async function importGetHiredResumeToMockMate(
  resumeId: string,
  userEmail?: string,
): Promise<ParentImportResult> {
  if (!isServerResumeId(resumeId)) {
    throw new Error('Only saved GetHired resumes can be linked to MockMate.');
  }
  const { resume, error } = await apiGetResume(resumeId);
  if (error || !resume) {
    throw new Error(error || 'Could not load that resume.');
  }
  const payload = builderResumeToMockMateImport(resume, {
    sourceResumeId: resumeId,
    email: userEmail || resume.personal?.email,
  });
  const result = await api<{ message?: string }>('/api/v1/profile/import-from-parent', {
    method: 'POST',
    body: payload,
  });
  return { payload, message: result.message || 'Resume linked to MockMate' };
}

export { apiListResumes };