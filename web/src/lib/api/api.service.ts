import { BuilderResume, CanonicalResume, CurrentUserProfile, RecommendationJob, JobDetail, JobListItem, JobListPage, JobIngestionStatus, AdminOverview, AdminSource, AdminRecentJob, AdminUserItem, AdminUserDetail } from '@/types/resume';
import { hydrateResumesAtsScores, applyOfficialAtsScore, fetchOfficialAtsScore } from '@/lib/ats/official-ats-score';
import { mapStoredAtsFields } from '@/lib/ats/stored-score';
import { saveBuilderResume } from '../storage';
import {
  dedupeDescriptionBullets,
  emptySkillBuckets,
  formatResumeDate,
  normalizeExtractionSkillCategory,
  skillGroupsFromCategorized,
  skillGroupsFromRows,
  sortExperienceNewestFirst,
} from '@/lib/resume/skill-categories';
import { buildEducationDetailsLine } from '@/lib/resume/pdf/shared';
import { normalizeExperienceContent } from '@/lib/resume/experience-content';
import { isInternshipEntry } from '@/lib/resume/internship';
import {
  builderLayoutSection,
  isBuilderLayoutSection,
  parseBuilderLayoutContent,
  resolveSectionOrder,
} from '@/lib/resume/builder-layout';

import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from '@/lib/auth/token-storage';

const API_BASE = '/api';

export interface ApiUserDto {
  id: string;
  fullName: string;
  email: string;
  role?: string;
  imageUrl?: string | null;
  [key: string]: any;
}

type AuthTokenPayload = {
  accessToken?: string;
  refreshToken?: string;
  token?: string;
};

function persistAuthTokens(payload: AuthTokenPayload | null | undefined): void {
  const access = payload?.accessToken || payload?.token;
  const refresh = payload?.refreshToken;
  if (access && refresh) {
    setTokens(access, refresh);
  }
}

function bearerHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  const access = getAccessToken();
  if (access) headers.Authorization = `Bearer ${access}`;
  return headers;
}

/** Single-flight refresh so parallel 401s share one /auth/refresh call. */
let refreshInFlight: Promise<boolean> | null = null;

export async function refreshAccessToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      clearTokens();
      return false;
    }
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        clearTokens();
        return false;
      }
      const json = (await res.json()) as AuthTokenPayload;
      const access = json.accessToken || json.token;
      const nextRefresh = json.refreshToken;
      if (!access || !nextRefresh) {
        clearTokens();
        return false;
      }
      setTokens(access, nextRefresh);
      return true;
    } catch {
      // Network blip — keep refresh token so the user can retry without re-login
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Standard fetch wrapper with Bearer access token and silent refresh on 401.
 */
export async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {},
  retried = false
): Promise<{ data: T | null; error: string | null; status: number }> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    const access = getAccessToken();
    if (access && !headers.Authorization) {
      headers.Authorization = `Bearer ${access}`;
    }

    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      credentials: 'include',
      headers,
    });

    // Attempt silent refresh once on unauthorized (skip auth endpoints that manage tokens themselves)
    const skipRefresh =
      endpoint.startsWith('/auth/login') ||
      endpoint.startsWith('/auth/signup') ||
      endpoint.startsWith('/auth/refresh') ||
      endpoint.startsWith('/auth/logout') ||
      endpoint.startsWith('/auth/google');

    if (res.status === 401 && !retried && !skipRefresh) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        return fetchApi<T>(endpoint, options, true);
      }
    }

    if (res.status === 204) {
      return { data: null, error: null, status: res.status };
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json();
      if (!res.ok) {
        return { data: null, error: json.message || json.error || `HTTP ${res.status}`, status: res.status };
      }
      return { data: json, error: null, status: res.status };
    }

    if (!res.ok) {
      if (res.status === 500) {
        return {
          data: null,
          error: 'Backend server unavailable (HTTP 500). Please ensure your backend server is running on port 4000 and the database is connected.',
          status: res.status,
        };
      }
      return { data: null, error: `HTTP ${res.status}: ${res.statusText}`, status: res.status };
    }

    return { data: null, error: null, status: res.status };
  } catch (err: any) {
    return { data: null, error: err?.message || 'Network error connecting to backend', status: 0 };
  }
}

// ================= AUTH API =================

export async function apiGetAuthConfig(): Promise<{ googleConfigured: boolean; googleClientId: string | null }> {
  const { data } = await fetchApi<{ googleConfigured: boolean; googleClientId: string | null }>('/auth/config');
  return {
    googleConfigured: Boolean(data?.googleConfigured),
    googleClientId: data?.googleClientId || null,
  };
}

export async function apiGetSession(): Promise<{ user: any | null; error: string | null }> {
  if (!getAccessToken() && getRefreshToken()) {
    const ok = await refreshAccessToken();
    if (!ok) return { user: null, error: 'Session expired' };
  }
  if (!getAccessToken()) return { user: null, error: null };

  const { data, error } = await fetchApi<{ user: any }>('/auth/session');
  if (error || !data?.user) return { user: null, error };
  return { user: data.user, error: null };
}

export async function apiLoginDemo(): Promise<{ user: any | null; error: string | null }> {
  const { data, error } = await fetchApi<{ user: any } & AuthTokenPayload>('/auth/google/demo', {
    method: 'POST',
  });
  if (error || !data?.user) return { user: null, error };
  persistAuthTokens(data);
  return { user: data.user, error: null };
}

export async function apiLogin(email: string, password: string): Promise<{ user: any | null; error: string | null }> {
  const { data, error } = await fetchApi<{ user: any } & AuthTokenPayload>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (error || !data?.user) return { user: null, error };
  persistAuthTokens(data);
  return { user: data.user, error: null };
}

export async function apiSignup(
  fullName: string,
  email: string,
  password: string,
  confirmPassword: string
): Promise<{ user: any | null; error: string | null }> {
  const { data, error } = await fetchApi<{ user: any } & AuthTokenPayload>('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ fullName, email, password, confirmPassword }),
  });
  if (error || !data?.user) return { user: null, error };
  persistAuthTokens(data);
  return { user: data.user, error: null };
}

export async function apiLogout(): Promise<{ success: boolean }> {
  const refreshToken = getRefreshToken();
  const { status } = await fetchApi('/auth/logout', {
    method: 'POST',
    body: JSON.stringify(refreshToken ? { refreshToken } : {}),
  });
  clearTokens();
  return { success: status === 200 || status === 204 };
}

export async function apiDeleteAccount(password: string): Promise<{ success: boolean; error: string | null }> {
  const { error } = await fetchApi('/auth/account', {
    method: 'DELETE',
    body: JSON.stringify({ password })
  });
  if (!error) {
    clearTokens();
  }
  return { success: !error, error };
}

export async function apiChangePassword(
  currentPassword: string,
  newPassword: string,
  confirmNewPassword: string
): Promise<{ success: boolean; message?: string; error: string | null }> {
  const { data, error } = await fetchApi<{ message: string }>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword, confirmNewPassword }),
  });
  if (error) return { success: false, error };
  return { success: true, message: data?.message || 'Password updated successfully.', error: null };
}

export async function apiUpdateProfile(data: {
  fullName?: string;
  imageUrl?: string | null;
}): Promise<{ user: any | null; error: string | null }> {
  const { data: resData, error } = await fetchApi<{ user: any; message: string }>('/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (error || !resData?.user) return { user: null, error };
  return { user: resData.user, error: null };
}

/** Upload profile photo to S3 via API; returns user with browser-usable imageUrl. */
export async function apiUploadProfileAvatar(
  file: File
): Promise<{ user: any | null; imageUrl?: string | null; error: string | null }> {
  try {
    if (!getAccessToken() && getRefreshToken()) {
      await refreshAccessToken();
    }
    const formData = new FormData();
    formData.append('file', file);
    let res = await fetch(`${API_BASE}/auth/profile/avatar`, {
      method: 'POST',
      credentials: 'include',
      headers: bearerHeaders(),
      body: formData,
    });
    if (res.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        res = await fetch(`${API_BASE}/auth/profile/avatar`, {
          method: 'POST',
          credentials: 'include',
          headers: bearerHeaders(),
          body: formData,
        });
      }
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        user: null,
        imageUrl: null,
        error: json.message || json.error || `Upload failed (${res.status})`,
      };
    }
    const imageUrl = json.user?.imageUrl || json.imageUrl || null;
    return { user: json.user || null, imageUrl, error: null };
  } catch (err: any) {
    return { user: null, imageUrl: null, error: err?.message || 'Failed to upload profile photo' };
  }
}

/** Backward-compatible alias for apiUploadProfileAvatar */
export const apiUploadAvatar = apiUploadProfileAvatar;

/** Profile avatars are served from an auth-gated API path — plain <img src> cannot send Bearer headers. */
export function isProtectedAvatarUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const path = url.split('?')[0] ?? url;
  return path.startsWith('/api/auth/users/') && path.endsWith('/avatar');
}

/** Fetch avatar bytes with Bearer token; returns a blob: URL for use in <img src>. */
export async function fetchAuthenticatedImageBlobUrl(
  url: string,
  options?: { cacheBust?: boolean }
): Promise<string | null> {
  if (!url) return null;
  if (!isProtectedAvatarUrl(url)) return url;

  const base = url.split('?')[0] ?? url;
  const fetchUrl = options?.cacheBust ? `${base}?v=${Date.now()}` : url;

  const doFetch = () =>
    fetch(fetchUrl, {
      credentials: 'include',
      headers: bearerHeaders(),
    });

  let res = await doFetch();
  if (res.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) res = await doFetch();
  }
  if (!res.ok) return null;

  const blob = await res.blob();
  if (!blob.size) return null;
  return URL.createObjectURL(blob);
}

export async function apiDeleteProfileAvatar(): Promise<{ user: any | null; error: string | null }> {
  const { data, error } = await fetchApi<{ user: any; message: string }>('/auth/profile/avatar', {
    method: 'DELETE',
  });
  if (error) return { user: null, error };
  return { user: data?.user || null, error: null };
}

export async function apiForgotPassword(email: string): Promise<{ success: boolean; message: string; error: string | null }> {
  const { data, error } = await fetchApi<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  if (error) return { success: false, message: '', error };
  return { success: true, message: data?.message || 'Password reset link sent to your email.', error: null };
}

export async function apiResetPassword(data: {
  token: string;
  newPassword: string;
  confirmNewPassword: string;
}): Promise<{ success: boolean; message: string; error: string | null }> {
  const { data: resData, error } = await fetchApi<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (error) return { success: false, message: '', error };
  return { success: true, message: resData?.message || 'Password has been successfully reset.', error: null };
}

// ================= RESUMES CRUD API =================

/** Prefer API sourceType (upload-backed). Never use canonicalResume alone — blank drafts have one too. */
function resolveResumeSourceType(r: any): 'built' | 'uploaded' {
  if (r?.sourceType === 'uploaded' || r?.sourceType === 'built') return r.sourceType;
  if (r?.hasUpload === true) return 'uploaded';
  if (r?.hasUpload === false) return 'built';
  // Legacy fallback only when list API has not been upgraded yet
  return 'built';
}

export interface BackendResumeItem {
  id: string;
  name: string;
  targetRole?: string | null;
  template?: string | null;
  atsScore?: number | null;
  createdAt: string;
  updatedAt: string;
  canonicalResume?: any;
}

/**
 * Maps a backend resume record + snapshot into the frontend BuilderResume interface
 */
export function mapBackendToBuilderResume(data: any): BuilderResume {
  const r = data.resume || data;
  const personal = data.personal || {};
  const experiences = data.experiences || data.workExperiences || [];
  const education = data.education || data.educations || [];
  const skills = data.skills || [];
  const projects = data.projects || [];
  const certifications = data.certifications || [];
  const achievements = data.achievements || [];

  const canonical = r.canonicalResume || {};
  const skillGroupsFromDb = Array.isArray(skills) && skills.length > 0
    ? skillGroupsFromRows(skills)
    : skillGroupsFromCategorized(canonical?.skills?.categorized);
  const skillGroups = skillGroupsFromDb.length > 0
    ? skillGroupsFromDb
    : skillGroupsFromRows(
        Array.isArray(canonical?.skills?.evidence)
          ? canonical.skills.evidence.map((item: any) => ({
              name: item.skill || item.normalized_skill,
              category: item.category,
            }))
          : []
      );

  const customSections = Array.isArray(r.customSections) && r.customSections.length > 0
    ? r.customSections
    : Array.isArray(canonical.custom_sections) ? canonical.custom_sections : [];
  const interestsSection = customSections.find((section: any) =>
    section?.id === 'section-interests' || /^interests?/i.test(String(section?.title || ''))
  );
  const referencesSection = customSections.find((section: any) =>
    section?.id === 'section-references' || /^references?/i.test(String(section?.title || ''))
  );
  const languagesSection = customSections.find((section: any) =>
    section?.id === 'custom-sec-languages' || /^languages?$/i.test(String(section?.title || ''))
  );
  const layoutSection = customSections.find((section: any) => isBuilderLayoutSection(section));
  const savedLayout = parseBuilderLayoutContent(layoutSection?.content);
  const visibleCustomSections = customSections.filter((section: any) =>
    !isBuilderLayoutSection(section) &&
    section?.id !== 'section-interests' &&
    section?.id !== 'section-references' &&
    section?.id !== 'custom-sec-languages' &&
    section?.id !== 'custom-sec-soft-skills' &&
    !/^interests?/i.test(String(section?.title || '')) &&
    !/^references?/i.test(String(section?.title || ''))
  );
  let references: BuilderResume['references'] = [];
  if (referencesSection?.content) {
    try {
      const parsed = JSON.parse(referencesSection.content);
      if (Array.isArray(parsed)) references = parsed;
    } catch {
      references = [];
    }
  }

  const mappedExperience = (experiences || []).map((exp: any, i: number) => {
      const rawBullets = Array.isArray(exp.bulletPoints) && exp.bulletPoints.length
        ? exp.bulletPoints
        : Array.isArray(exp.bullets) && exp.bullets.length
          ? exp.bullets
          : [];
      const { description, bullets } = normalizeExperienceContent(
        rawBullets.length ? '' : (exp.description || ''),
        rawBullets
      );
      return {
        id: exp.id || `exp-${i}`,
        jobTitle: exp.jobTitle || '',
        company: exp.company || '',
        location: exp.location || '',
        startDate: formatResumeDate(exp.startDate),
        endDate: exp.currentlyWorking || exp.isCurrent ? 'Present' : formatResumeDate(exp.endDate),
        isCurrent: Boolean(exp.currentlyWorking || exp.isCurrent),
        employmentType: exp.employmentType || '',
        description,
        bullets,
      };
    }) as BuilderResume['experience'];

  const professional = mappedExperience.filter((exp) => !isInternshipEntry(exp));
  const internships = mappedExperience.filter((exp) => isInternshipEntry(exp));
  const hasProfessionalExperience = professional.length > 0;

  let languages: BuilderResume['languages'] = Array.isArray(canonical.languages)
    ? canonical.languages.map((item: any, index: number) => ({
        id: item.id || `lang-${index}`,
        language: item.language || '',
        proficiency: item.proficiency || '',
      }))
    : Array.isArray(r.languages)
      ? r.languages.map((item: any, index: number) => ({
          id: item.id || `lang-${index}`,
          language: item.language || '',
          proficiency: item.proficiency || '',
        }))
      : [];
  if (languages.length === 0 && Array.isArray(languagesSection?.items)) {
    languages = languagesSection.items.map((item: string, index: number) => {
      const match = String(item).match(/^(.+?)\s*\((.+)\)\s*$/);
      return {
        id: `lang-${index}`,
        language: match ? match[1].trim() : String(item).trim(),
        proficiency: match ? match[2].trim() : '',
      };
    });
  }

  const experienceLevel = (r.experienceLevel || r.confirmedExperienceLevel || null) as BuilderResume['experienceLevel'];
  const customIds = visibleCustomSections.map((section: any, index: number) => section.id || `custom-${index}`);
  const fallbackSectionOrder = defaultSectionOrderForLevel(experienceLevel, {
    hasProfessionalExperience,
    hasInternships: internships.length > 0,
    hasCertifications: (certifications || []).length > 0,
    hasAchievements: (achievements || []).length > 0,
    hasLanguages: languages.length > 0,
    hasInterests: Boolean(interestsSection?.content),
    hasReferences: references.length > 0,
    customIds,
  });
  const sectionOrder = resolveSectionOrder(savedLayout, fallbackSectionOrder, customIds, r.detectedOrder);

  return {
    id: r.id || '',
    title: r.name || 'Untitled Resume',
    templateId: r.template || 'modern',
    createdAt: new Date(r.createdAt || Date.now()).getTime(),
    updatedAt: new Date(r.updatedAt || Date.now()).getTime(),
    sourceType: resolveResumeSourceType(r),
    experienceLevel,
    ...mapStoredAtsFields(r),
    theme: {
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 14,
      lineHeight: 1.45,
      primaryColor: '#0284c7',
      sectionSpacing: 16,
      margin: 36
    },
    sectionOrder,
    hiddenSections: (savedLayout?.hiddenSections || []) as BuilderResume['hiddenSections'],
    sectionTitles: savedLayout?.sectionTitles || {},
    personal: {
      fullName: personal.fullName || r.fullName || r.name || '',
      jobTitle: personal.professionalTitle || r.professionalTitle || r.targetRole || '',
      email: personal.email || r.email || '',
      phone: personal.phone || r.phone || '',
      location: personal.location || r.location || '',
      website: personal.portfolio || r.portfolio || '',
      linkedin: personal.linkedin || r.linkedin || '',
      github: personal.github || r.github || ''
    },
    summary: r.summary || r.professionalSummary || '',
    experience: [...professional, ...internships],
    education: (education || []).map((edu: any, i: number) => ({
      id: edu.id || `edu-${i}`,
      institution: edu.institution || '',
      degree: edu.degree || '',
      fieldOfStudy: edu.fieldOfStudy || '',
      startDate: formatResumeDate(edu.startDate),
      endDate: formatResumeDate(edu.endDate),
      isCurrent: Boolean(edu.isCurrentlyStudying),
      details: buildEducationDetailsLine({
        grade: edu.grade,
        honors: edu.honors,
        details: edu.details,
      }),
    })),
    projects: (projects || []).map((p: any, i: number) => {
      const tech = Array.isArray(p.technologies)
        ? p.technologies
        : typeof p.technologies === 'string' && p.technologies
          ? p.technologies.split(',').map((item: string) => item.trim()).filter(Boolean)
          : [];
      const rawBullets = Array.isArray(p.bulletPoints) && p.bulletPoints.length
        ? p.bulletPoints
        : Array.isArray(p.bullets) && p.bullets.length
          ? p.bullets
          : [];
      const { description, bullets } = rawBullets.length
        ? { description: '', bullets: rawBullets.map((item: unknown) => String(item)) }
        : dedupeDescriptionBullets(p.description || '', []);
      return {
        id: p.id || `proj-${i}`,
        title: p.name || p.title || '',
        role: p.role || p.organization || '',
        organization: p.organization || '',
        link: p.projectUrl || p.githubUrl || p.link || '',
        startDate: formatResumeDate(p.startDate),
        endDate: formatResumeDate(p.endDate),
        isOngoing: Boolean(p.isOngoing),
        description,
        bullets,
        technologies: tech,
      };
    }),
    skills: skillGroups,
    certifications: (certifications || []).map((c: any, i: number) => ({
      id: c.id || `cert-${i}`,
      name: c.name || c.certificationName || c.title || '',
      issuer: c.issuer || c.issuingOrganization || '',
      date: formatResumeDate(c.issueDate || c.date),
      link: c.credentialUrl || c.link || ''
    })),
    languages,
    achievements: (achievements || []).map((a: any, i: number) => ({
      id: a.id || `ach-${i}`,
      title: a.title || '',
      date: formatResumeDate(a.achievementDate || a.date),
      description: a.description || ''
    })),
    interests: interestsSection?.content || '',
    references,
    customSections: visibleCustomSections.map((section: any, index: number) => ({
      id: section.id || `custom-${index}`,
      title: section.title || 'Custom section',
      content: section.content || '',
      items: Array.isArray(section.items) ? section.items : []
    }))
  };
}

function defaultSectionOrderForLevel(
  level: BuilderResume['experienceLevel'],
  flags: {
    hasProfessionalExperience: boolean;
    hasInternships: boolean;
    hasCertifications: boolean;
    hasAchievements: boolean;
    hasLanguages: boolean;
    hasInterests: boolean;
    hasReferences: boolean;
    customIds: string[];
  }
): BuilderResume['sectionOrder'] {
  const fresherCore: BuilderResume['sectionOrder'] = flags.hasProfessionalExperience
    ? ['personal', 'education', 'skills', 'projects', 'experience', 'internships', 'summary']
    : ['personal', 'education', 'skills', 'projects', 'internships', 'summary'];
  const coreByLevel: Record<string, BuilderResume['sectionOrder']> = {
    fresher: fresherCore,
    entry: ['personal', 'summary', 'experience', 'internships', 'projects', 'skills', 'education'],
    experienced: ['personal', 'summary', 'experience', 'skills', 'projects', 'education'],
    senior: ['personal', 'summary', 'experience', 'skills', 'projects', 'education'],
  };
  const order = [...(coreByLevel[level || ''] || ['personal', 'summary', 'experience', 'education', 'projects', 'skills'])];
  if (flags.hasInternships && !order.includes('internships')) {
    const expIdx = order.indexOf('experience');
    order.splice(expIdx >= 0 ? expIdx + 1 : Math.min(3, order.length), 0, 'internships');
  }
  const optionals: BuilderResume['sectionOrder'] = [];
  if (flags.hasCertifications) optionals.push('certifications');
  if (flags.hasAchievements) optionals.push('achievements');
  if (flags.hasLanguages) optionals.push('languages');
  if (flags.hasInterests) optionals.push('interests');
  if (flags.hasReferences) optionals.push('references');
  optionals.push(...flags.customIds);
  for (const key of optionals) {
    if (!order.includes(key)) order.push(key);
  }
  return order;
}

export async function apiListResumes(): Promise<{ resumes: BuilderResume[]; error: string | null }> {
  const { data, error } = await fetchApi<{ resumes: any[] }>('/resumes');
  if (error || !data?.resumes) {
    return { resumes: [], error: error || 'Resume list is unavailable.' };
  }

  const mapped = data.resumes.map(r => ({
    id: r.id,
    title: r.name || 'Untitled Resume',
    templateId: r.template || 'modern',
    createdAt: new Date(r.createdAt).getTime(),
    updatedAt: new Date(r.updatedAt).getTime(),
    sourceType: resolveResumeSourceType(r),
    experienceLevel: r.experienceLevel ?? undefined,
    ...mapStoredAtsFields(r),
    theme: {
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 14,
      lineHeight: 1.45,
      primaryColor: '#0284c7',
      sectionSpacing: 16,
      margin: 36
    },
    sectionOrder: ['personal', 'summary', 'experience', 'education', 'projects', 'skills'],
    hiddenSections: [],
    personal: {
      fullName: r.name || 'Untitled',
      jobTitle: r.targetRole || '',
      email: '',
      phone: '',
      location: '',
      website: '',
      linkedin: '',
      github: ''
    },
    summary: r.professionalSummary || '',
    experience: [],
    education: [],
    projects: [],
    skills: [],
    certifications: [],
    languages: [],
    achievements: [],
    interests: '',
    references: []
  } as BuilderResume));

  const resumes = await hydrateResumesAtsScores(mapped);
  return { resumes, error: null };
}

const SERVER_RESUME_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isServerResumeId(id: string | null | undefined): id is string {
  return Boolean(id && SERVER_RESUME_ID.test(id));
}

export async function apiGetResume(id: string): Promise<{ resume: BuilderResume | null; error: string | null }> {
  if (!isServerResumeId(id)) {
    return {
      resume: null,
      error: 'This resume id is a local draft, not a backend resume. Create a blank resume or upload a PDF to continue.',
    };
  }
  const { data, error } = await fetchApi<any>(`/resumes/${id}`);
  if (error || !data) {
    return { resume: null, error: error || 'This resume could not be loaded.' };
  }

  const builderResume = mapBackendToBuilderResume(data);
  const official = await fetchOfficialAtsScore(id, true);
  const resume = applyOfficialAtsScore(builderResume, official);
  return { resume, error: null };
}

export async function apiCreateResume(
  name: string,
  template: string,
  experienceLevel: 'fresher' | 'entry' | 'experienced' | 'senior'
): Promise<{ resume: BuilderResume | null; error: string | null }> {
  const { data, error } = await fetchApi<{ resume: any }>('/resumes', {
    method: 'POST',
    body: JSON.stringify({ name, template, experienceLevel })
  });

  if (error || !data?.resume?.id) {
    return { resume: null, error: error || 'The blank resume was not created.' };
  }

  const { resume } = await apiGetResume(data.resume.id);
  return { resume, error: resume ? null : 'The blank resume was created but could not be loaded.' };
}

function isServerId(id: string | undefined): id is string {
  return isServerResumeId(id);
}

function storedDate(value: string | undefined): string | undefined {
  if (!value || value.toLowerCase() === 'present') return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : value;
}

function validUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}

function stableJson(value: unknown): string {
  try {
    return JSON.stringify(value ?? null);
  } catch {
    return '';
  }
}

async function syncCollection(
  resumeId: string,
  collection: string,
  current: Array<{ id?: string; body: Record<string, unknown> }>,
  serverIds: string[],
  /** Optional map of serverId -> last known body; unchanged PUTs are skipped. */
  existingBodies: Record<string, unknown> = {}
): Promise<{ error: string | null; replacements: Array<{ from: string; to: string }>; mutated: boolean }> {
  const replacements: Array<{ from: string; to: string }> = [];
  const kept = new Set<string>();
  let mutated = false;
  for (const item of current) {
    if (isServerId(item.id)) {
      kept.add(item.id);
      const prev = existingBodies[item.id];
      if (prev !== undefined && stableJson(prev) === stableJson(item.body)) {
        continue;
      }
      const { error } = await fetchApi(`/resumes/${resumeId}/${collection}/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify(item.body),
      });
      if (error) return { error, replacements, mutated };
      mutated = true;
    } else {
      const { data, error } = await fetchApi<any>(`/resumes/${resumeId}/${collection}`, {
        method: 'POST',
        body: JSON.stringify(item.body),
      });
      if (error) return { error, replacements, mutated };
      mutated = true;
      const created = data?.experience || data?.education || data?.skill || data?.project || data?.certification || data?.achievement || data?.entry;
      if (item.id && created?.id) replacements.push({ from: item.id, to: created.id });
    }
  }
  for (const serverId of serverIds) {
    if (!kept.has(serverId)) {
      if (collection === 'experiences' && current.length === 0 && serverIds.length > 0) {
        continue;
      }
      const { error } = await fetchApi(`/resumes/${resumeId}/${collection}/${serverId}`, { method: 'DELETE' });
      if (error) return { error, replacements, mutated };
      mutated = true;
    }
  }
  return { error: null, replacements, mutated };
}

export async function apiApplyTemplate(resumeId: string, template: string): Promise<{ success: boolean; error: string | null }> {
  const { error } = await fetchApi(`/resumes/${resumeId}`, {
    method: 'PUT',
    body: JSON.stringify({ template }),
  });
  return { success: !error, error };
}

export function applyCreatedIds(
  resume: BuilderResume,
  replacements: Array<{ from: string; to: string }>
): BuilderResume {
  if (!replacements.length) return resume;
  const ids = new Map(replacements.map((item) => [item.from, item.to]));
  const nextId = (id?: string) => (id && ids.get(id)) || id;
  const mapItems = <T extends { id?: string }>(items: T[]): T[] => {
    let changed = false;
    const next = items.map((item) => {
      const id = nextId(item.id);
      if (!id || id === item.id) return item;
      changed = true;
      return { ...item, id };
    });
    return changed ? next : items;
  };
  const experience = mapItems(resume.experience);
  const education = mapItems(resume.education);
  const projects = mapItems(resume.projects);
  const certifications = mapItems(resume.certifications);
  const achievements = mapItems(resume.achievements);
  if (
    experience === resume.experience &&
    education === resume.education &&
    projects === resume.projects &&
    certifications === resume.certifications &&
    achievements === resume.achievements
  ) {
    return resume;
  }
  return { ...resume, experience, education, projects, certifications, achievements };
}

export async function apiUpdateResume(id: string, resume: BuilderResume): Promise<{ success: boolean; error: string | null; resume: BuilderResume | null; replacements?: Array<{ from: string; to: string }> }> {
  const existing = await apiGetResume(id);
  if (!existing.resume) return { success: false, error: existing.error || 'This resume could not be loaded.', resume: null };

  const prev = existing.resume;
  const createdIds: Array<{ from: string; to: string }> = [];

  const nextLanguages = resume.languages.map((item) => ({
    id: item.id,
    language: item.language,
    proficiency: item.proficiency,
  }));
  const prevLanguages = (prev.languages || []).map((item) => ({
    id: item.id,
    language: item.language,
    proficiency: item.proficiency,
  }));
  const orderChanged = stableJson(resume.sectionOrder) !== stableJson(prev.sectionOrder);
  const metaChanged =
    resume.title !== prev.title ||
    (resume.personal.jobTitle || '') !== (prev.personal.jobTitle || '') ||
    (resume.templateId || 'classic') !== (prev.templateId || 'classic') ||
    stableJson(nextLanguages) !== stableJson(prevLanguages) ||
    orderChanged;

  if (metaChanged) {
    const meta = await fetchApi(`/resumes/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: resume.title,
        targetRole: resume.personal.jobTitle || null,
        template: resume.templateId || 'classic',
        languages: nextLanguages,
        ...(orderChanged ? { detectedOrder: resume.sectionOrder } : {}),
      }),
    });
    if (meta.error) return { success: false, error: meta.error, resume: null };
  }

  const nextPersonal = {
    fullName: resume.personal.fullName || null,
    professionalTitle: resume.personal.jobTitle || null,
    email: resume.personal.email || null,
    phone: resume.personal.phone || null,
    location: resume.personal.location || null,
    portfolio: resume.personal.website || null,
    linkedin: resume.personal.linkedin || null,
    github: resume.personal.github || null,
  };
  const prevPersonal = {
    fullName: prev.personal.fullName || null,
    professionalTitle: prev.personal.jobTitle || null,
    email: prev.personal.email || null,
    phone: prev.personal.phone || null,
    location: prev.personal.location || null,
    portfolio: prev.personal.website || null,
    linkedin: prev.personal.linkedin || null,
    github: prev.personal.github || null,
  };
  if (stableJson(nextPersonal) !== stableJson(prevPersonal)) {
    const personal = await fetchApi(`/resumes/${id}/personal`, {
      method: 'PUT',
      body: JSON.stringify(nextPersonal),
    });
    if (personal.error) return { success: false, error: personal.error, resume: null };
  }

  if ((resume.summary || '') !== (prev.summary || '')) {
    const summary = await fetchApi(`/resumes/${id}/summary`, {
      method: 'PUT',
      body: JSON.stringify({ professionalSummary: resume.summary || '' }),
    });
    if (summary.error) return { success: false, error: summary.error, resume: null };
  }

  const experienceRows = resume.experience
    .filter((item) => item.jobTitle.trim() && item.company.trim())
    .map((item, index) => ({
      id: item.id,
      body: {
        jobTitle: item.jobTitle,
        company: item.company,
        location: item.location,
        startDate: storedDate(item.startDate),
        endDate: item.isCurrent ? undefined : storedDate(item.endDate),
        currentlyWorking: item.isCurrent,
        description: item.description,
        bulletPoints: item.bullets.filter(Boolean),
        employmentType: item.employmentType || (isInternshipEntry(item) ? 'Internship' : 'Full-time'),
        displayOrder: index,
      },
    }));
  const experienceBodies: Record<string, unknown> = {};
  prev.experience.filter((item) => item.jobTitle.trim() && item.company.trim()).forEach((item, index) => {
    if (!isServerId(item.id)) return;
    experienceBodies[item.id] = {
      jobTitle: item.jobTitle,
      company: item.company,
      location: item.location,
      startDate: storedDate(item.startDate),
      endDate: item.isCurrent ? undefined : storedDate(item.endDate),
      currentlyWorking: item.isCurrent,
      description: item.description,
      bulletPoints: item.bullets.filter(Boolean),
      employmentType: item.employmentType || (isInternshipEntry(item) ? 'Internship' : 'Full-time'),
      displayOrder: index,
    };
  });
  const experience = await syncCollection(
    id,
    'experiences',
    experienceRows,
    prev.experience.map((item) => item.id).filter(isServerId),
    experienceBodies
  );
  if (experience.error) return { success: false, error: experience.error, resume: null };
  createdIds.push(...experience.replacements);

  const educationRows = resume.education
    .filter((item) => item.degree.trim() && item.institution.trim())
    .map((item) => ({
      id: item.id,
      body: {
        degree: item.degree,
        fieldOfStudy: item.fieldOfStudy,
        institution: item.institution,
        startDate: storedDate(item.startDate),
        endDate: storedDate(item.endDate),
        honors: item.details,
      },
    }));
  const educationBodies: Record<string, unknown> = {};
  for (const item of prev.education) {
    if (!isServerId(item.id)) continue;
    educationBodies[item.id] = {
      degree: item.degree,
      fieldOfStudy: item.fieldOfStudy,
      institution: item.institution,
      startDate: storedDate(item.startDate),
      endDate: storedDate(item.endDate),
      honors: item.details,
    };
  }
  const education = await syncCollection(
    id,
    'education',
    educationRows,
    prev.education.map((item) => item.id).filter(isServerId),
    educationBodies
  );
  if (education.error) return { success: false, error: education.error, resume: null };
  createdIds.push(...education.replacements);

  const skillRows = resume.skills.flatMap((group) =>
    group.skills.filter(Boolean).map((name) => ({
      name,
      category: normalizeExtractionSkillCategory(group.name || group.id || 'miscellaneous'),
    }))
  );
  const prevSkillRows = prev.skills.flatMap((group) =>
    group.skills.filter(Boolean).map((name) => ({
      name,
      category: normalizeExtractionSkillCategory(group.name || group.id || 'miscellaneous'),
    }))
  );
  if (stableJson(skillRows) !== stableJson(prevSkillRows)) {
    const serverSkills = await fetchApi<{ skills: Array<{ id: string; name: string; category: string }> }>(
      `/resumes/${id}/skills`
    );
    const skillBodies: Record<string, unknown> = {};
    for (const row of serverSkills.data?.skills || []) {
      if (!isServerId(row.id)) continue;
      skillBodies[row.id] = { name: row.name, category: row.category };
    }
    const skills = await syncCollection(
      id,
      'skills',
      skillRows.map((item) => {
        const match = (serverSkills.data?.skills || []).find(
          (row) => row.name === item.name && row.category === item.category
        );
        return { id: match?.id, body: item };
      }),
      (serverSkills.data?.skills || []).map((item) => item.id).filter(isServerId),
      skillBodies
    );
    if (skills.error) return { success: false, error: skills.error, resume: null };
    createdIds.push(...skills.replacements);
  }

  const projectRows = resume.projects
    .filter((item) => item.title.trim())
    .map((item, index) => ({
      id: item.id,
      body: {
        name: item.title,
        organization: item.organization || undefined,
        description: item.description,
        technologies: item.technologies.join(', '),
        bulletPoints: (item.bullets || []).filter(Boolean),
        projectUrl: validUrl(item.link),
        displayOrder: index,
      },
    }));
  const projectBodies: Record<string, unknown> = {};
  prev.projects.filter((item) => item.title.trim()).forEach((item, index) => {
    if (!isServerId(item.id)) return;
    projectBodies[item.id] = {
      name: item.title,
      organization: item.organization || undefined,
      description: item.description,
      technologies: item.technologies.join(', '),
      bulletPoints: (item.bullets || []).filter(Boolean),
      projectUrl: validUrl(item.link),
      displayOrder: index,
    };
  });
  const projects = await syncCollection(
    id,
    'projects',
    projectRows,
    prev.projects.map((item) => item.id).filter(isServerId),
    projectBodies
  );
  if (projects.error) return { success: false, error: projects.error, resume: null };
  createdIds.push(...projects.replacements);

  const certificationRows = resume.certifications
    .filter((item) => item.name.trim())
    .map((item) => ({
      id: item.id,
      body: {
        name: item.name,
        issuer: item.issuer,
        issueDate: storedDate(item.date),
        credentialUrl: validUrl(item.link),
      },
    }));
  const certificationBodies: Record<string, unknown> = {};
  for (const item of prev.certifications) {
    if (!isServerId(item.id)) continue;
    certificationBodies[item.id] = {
      name: item.name,
      issuer: item.issuer,
      issueDate: storedDate(item.date),
      credentialUrl: validUrl(item.link),
    };
  }
  const certifications = await syncCollection(
    id,
    'certifications',
    certificationRows,
    prev.certifications.map((item) => item.id).filter(isServerId),
    certificationBodies
  );
  if (certifications.error) return { success: false, error: certifications.error, resume: null };
  createdIds.push(...certifications.replacements);

  const achievementRows = resume.achievements
    .filter((item) => item.title.trim())
    .map((item) => ({
      id: item.id,
      body: {
        type: 'other',
        title: item.title,
        description: item.description,
        achievementDate: storedDate(item.date),
      },
    }));
  const achievementBodies: Record<string, unknown> = {};
  for (const item of prev.achievements) {
    if (!isServerId(item.id)) continue;
    achievementBodies[item.id] = {
      type: 'other',
      title: item.title,
      description: item.description,
      achievementDate: storedDate(item.date),
    };
  }
  const achievements = await syncCollection(
    id,
    'achievements',
    achievementRows,
    prev.achievements.map((item) => item.id).filter(isServerId),
    achievementBodies
  );
  if (achievements.error) return { success: false, error: achievements.error, resume: null };
  createdIds.push(...achievements.replacements);

  const customSections = [
    ...(resume.customSections || []).filter((section) => !isBuilderLayoutSection(section)).map((section) => ({
      id: section.id,
      title: section.title,
      content: section.content || '',
      items: section.items || [],
    })),
    { id: 'section-interests', title: 'Interests', content: resume.interests || '', items: [] },
    { id: 'section-references', title: 'References', content: JSON.stringify(resume.references || []), items: [] },
    builderLayoutSection(resume),
  ];
  const prevCustomSections = [
    ...(prev.customSections || []).filter((section) => !isBuilderLayoutSection(section)).map((section) => ({
      id: section.id,
      title: section.title,
      content: section.content || '',
      items: section.items || [],
    })),
    { id: 'section-interests', title: 'Interests', content: prev.interests || '', items: [] },
    { id: 'section-references', title: 'References', content: JSON.stringify(prev.references || []), items: [] },
    builderLayoutSection(prev),
  ];
  if (stableJson(customSections) !== stableJson(prevCustomSections)) {
    const existingCustom = await fetchApi<{ customSections?: Array<{ id?: string }> }>(`/resumes/${id}/custom-sections`);
    const managedIds = new Set(customSections.map((section) => section.id));
    const preserved = (existingCustom.data?.customSections || []).filter((section) => {
      const sectionId = section?.id;
      if (!sectionId || managedIds.has(sectionId) || isBuilderLayoutSection(section)) return false;
      return sectionId !== 'section-interests' && sectionId !== 'section-references';
    });
    const custom = await fetchApi(`/resumes/${id}/custom-sections`, {
      method: 'PUT',
      body: JSON.stringify({ customSections: [...preserved, ...customSections] }),
    });
    if (custom.error) return { success: false, error: custom.error, resume: null };
  }

  const saved = applyCreatedIds(resume, createdIds);
  saveBuilderResume(saved);
  return { success: true, error: null, resume: saved, replacements: createdIds };
}

export async function apiDuplicateResume(id: string): Promise<{ resume: BuilderResume | null; error: string | null }> {
  const { data, error } = await fetchApi<{ resume: any }>(`/resumes/${id}/duplicate`, {
    method: 'POST'
  });
  if (error || !data?.resume) {
    return { resume: null, error };
  }
  return { resume: mapBackendToBuilderResume(data), error: null };
}

export async function apiDeleteResume(id: string): Promise<{ success: boolean; error: string | null }> {
  const { error } = await fetchApi(`/resumes/${id}`, {
    method: 'DELETE'
  });
  return { success: !error, error };
}

// ================= UPLOAD & PARSER API =================

function asStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : [];
}

function splitStoredDates(dates: unknown, startDate?: unknown, endDate?: unknown): { startDate: string; endDate: string } {
  const start = typeof startDate === 'string' ? startDate.trim() : '';
  const end = typeof endDate === 'string' ? endDate.trim() : '';
  if (start || end) return { startDate: start, endDate: end };
  const text = typeof dates === 'string' ? dates.trim() : '';
  if (!text) return { startDate: '', endDate: '' };
  const parts = text.split(/\s+(?:-|–|—|to)\s+/i);
  if (parts.length >= 2) return { startDate: parts[0].trim(), endDate: parts.slice(1).join(' ').trim() };
  return { startDate: text, endDate: '' };
}

function mapEmploymentType(value: unknown, internship: boolean): CanonicalResume['experience'][number]['employmentType'] {
  if (internship) return 'Internship';
  const text = String(value || '').toLowerCase();
  if (text.includes('intern')) return 'Internship';
  if (text.includes('part')) return 'Part-time';
  if (text.includes('contract')) return 'Contract';
  if (text.includes('freelance')) return 'Freelance';
  if (text.includes('temporary')) return 'Temporary';
  if (text.includes('apprentice')) return 'Apprenticeship';
  if (text.includes('volunteer')) return 'Volunteer';
  if (text.includes('self')) return 'Self-employed';
  if (text.includes('full')) return 'Full-time';
  return 'Full-time';
}

export function mapBackendCanonicalToFrontend(rawCanonical: any, fileName: string = 'resume.pdf'): CanonicalResume {
  const contact = rawCanonical?.contact_information || {};
  const personal = rawCanonical?.personal || {};
  const fullName = contact.full_name?.value || personal.fullName || rawCanonical?.name || '';
  const nameParts = fullName.split(' ').filter(Boolean);
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ');

  const summary = rawCanonical?.professional_summary?.raw_text || rawCanonical?.summary || '';
  const skillsRaw = rawCanonical?.skills?.categorized || rawCanonical?.skills || {};
  const mappedSkills = emptySkillBuckets();
  const seenSkills = new Set<string>();
  const pushSkill = (category: string, skill: string) => {
    const name = String(skill || '').trim();
    if (!name) return;
    const dedupe = name.toLowerCase();
    if (seenSkills.has(dedupe)) return;
    seenSkills.add(dedupe);
    mappedSkills[normalizeExtractionSkillCategory(category)].push(name);
  };
  if (skillsRaw && typeof skillsRaw === 'object' && !Array.isArray(skillsRaw)) {
    for (const [key, list] of Object.entries(skillsRaw)) {
      if (!Array.isArray(list)) continue;
      for (const skill of list) pushSkill(key, String(skill));
    }
  }
  if (Array.isArray(rawCanonical?.skills?.evidence)) {
    for (const item of rawCanonical.skills.evidence) {
      pushSkill(item.category || 'miscellaneous', item.skill || item.normalized_skill || '');
    }
  }
  if (seenSkills.size === 0 && Array.isArray(rawCanonical?.skills?.normalized)) {
    for (const skill of rawCanonical.skills.normalized) pushSkill('miscellaneous', String(skill));
  }

  const mapJob = (entry: any, idx: number, internship: boolean) => {
    const dates = splitStoredDates(entry?.dates, entry?.startDate || entry?.start_date, entry?.endDate || entry?.end_date);
    const responsibilities = asStringList(entry?.responsibilities);
    const achievementLines = asStringList(entry?.achievements);
    const description = typeof entry?.description === 'string' ? entry.description : '';
    const bulletSource = responsibilities.length > 0
      ? [...responsibilities, ...achievementLines]
      : (description
          ? description.split('\n').map((line: string) => line.replace(/^[•●\-]\s*/, '').trim()).filter(Boolean)
          : achievementLines);
    const { description: cleanDescription, bullets } = dedupeDescriptionBullets(description, bulletSource);
    return {
      id: entry?.id || `${internship ? 'intern' : 'exp'}-${idx}`,
      company: entry?.company || '',
      jobTitle: entry?.job_title || entry?.jobTitle || entry?.role || '',
      employmentType: mapEmploymentType(entry?.employment_type || entry?.employmentType, internship),
      location: { city: typeof entry?.location === 'string' ? entry.location : '' },
      startDate: formatResumeDate(dates.startDate),
      endDate: /present|current/i.test(dates.endDate) ? 'Present' : formatResumeDate(dates.endDate),
      isCurrent: Boolean(entry?.current_status || entry?.isCurrent) || /present|current/i.test(dates.endDate),
      description: cleanDescription,
      responsibilities: bullets,
      achievements: [],
      technologies: asStringList(entry?.technologies),
      domain: []
    };
  };

  const professional = Array.isArray(rawCanonical?.professional_experience) ? rawCanonical.professional_experience : [];
  const internships = Array.isArray(rawCanonical?.internship_experience) ? rawCanonical.internship_experience : [];
  const fallbackExperience = professional.length === 0 && internships.length === 0 && Array.isArray(rawCanonical?.experience) ? rawCanonical.experience : [];
  const mappedExp = sortExperienceNewestFirst([
    ...professional.map((entry: any, idx: number) => mapJob(entry, idx, false)),
    ...internships.map((entry: any, idx: number) => mapJob(entry, idx, true)),
    ...fallbackExperience.map((entry: any, idx: number) => mapJob(entry, idx, /intern/i.test(`${entry?.jobTitle || entry?.job_title || ''} ${entry?.employmentType || entry?.employment_type || ''}`)))
  ]);

  const eduRaw = rawCanonical?.education || [];
  const mappedEdu = Array.isArray(eduRaw) ? eduRaw.map((ed: any, idx: number) => ({
    id: ed.id || `edu-${idx}`,
    institution: ed.institution || ed.university || '',
    degree: ed.degree || '',
    fieldOfStudy: ed.field_of_study || ed.specialization || '',
    educationLevel: 'Other' as const,
    startDate: formatResumeDate(ed.start_date || ed.startDate),
    endDate: formatResumeDate(ed.end_date || ed.endDate || ed.graduation_year),
    isCurrentlyStudying: false,
    grade: ed.cgpa ? { value: String(ed.cgpa), type: 'CGPA' as const } : undefined,
    achievements: asStringList(ed.academic_achievements),
    coursework: asStringList(ed.relevant_coursework)
  })) : [];

  const projRaw = rawCanonical?.projects || [];
  const mappedProj = Array.isArray(projRaw) ? projRaw.map((p: any, idx: number) => {
    const responsibilities = asStringList(p.responsibilities);
    const implementation = typeof p.implementation_details === 'string'
      ? p.implementation_details.split('\n').map((line: string) => line.trim()).filter(Boolean)
      : [];
    const narrativeBullets = responsibilities.length > 0 ? responsibilities : implementation;
    const rawDescription = String(p.original_description || p.description || '').trim();
    // ReviewWizard only edits description — surface narrative bullets there when description is empty
    const description = rawDescription || (narrativeBullets.length > 0 ? narrativeBullets.join('\n') : '');
    return {
      id: p.id || `proj-${idx}`,
      title: p.title || p.name || '',
      description,
      role: p.role || '',
      isOngoing: false,
      technologies: asStringList(p.technologies),
      domain: [],
      responsibilities: narrativeBullets,
      achievements: asStringList(p.achievements),
      githubUrl: p.github_url || p.githubUrl || '',
      liveUrl: p.link || p.liveUrl || p.url || ''
    };
  }) : [];

  const parserMeta = rawCanonical?.parser_metadata || {};
  return {
    personal: {
      fullName,
      firstName,
      lastName,
      jobTitle: contact.target_role?.value || rawCanonical?.targetRole || rawCanonical?.professional_summary?.target_role || '',
      email: contact.email?.value || personal.email || '',
      phone: contact.phone?.value || personal.phone || '',
      location: { city: contact.location?.value || '' },
      linkedIn: contact.linkedin?.value || personal.linkedin || '',
      github: contact.github?.value || personal.github || '',
      portfolio: contact.portfolio?.value || contact.website?.value || personal.portfolio || '',
      website: contact.website?.value || personal.website || ''
    },
    summary,
    skills: mappedSkills,
    experience: mappedExp,
    education: mappedEdu,
    projects: mappedProj,
    certifications: Array.isArray(rawCanonical?.certifications) ? rawCanonical.certifications.map((item: any, index: number) => ({
      id: item.id || `cert-${index}`,
      name: item.name || '',
      issuingOrganization: item.issuer || item.issuingOrganization || '',
      issueDate: item.date || item.issueDate || '',
      credentialId: item.credential_id || item.credentialId || '',
      credentialUrl: item.credential_url || item.credentialUrl || '',
      skills: Array.isArray(item.related_skills) ? item.related_skills : []
    })) : [],
    languages: Array.isArray(rawCanonical?.languages) ? rawCanonical.languages.map((item: any, index: number) => ({
      id: item.id || `lang-${index}`,
      language: item.language || '',
      proficiency: item.proficiency || 'Professional'
    })) : [],
    achievements: Array.isArray(rawCanonical?.achievements) ? rawCanonical.achievements.map((item: any, index: number) => ({
      id: item.id || `ach-${index}`,
      title: item.title || '',
      description: item.description || '',
      date: item.date || '',
      organization: item.organization || ''
    })) : [],
    customSections: Array.isArray(rawCanonical?.custom_sections)
      ? rawCanonical.custom_sections.map((section: any, index: number) => ({
          id: section.id || `custom-${index}`,
          title: section.title || 'Additional Section',
          content: section.content || '',
          items: Array.isArray(section.items) ? section.items.map((item: unknown) => String(item)) : [],
        }))
      : [],
    metadata: {
      parserVersion: parserMeta.parser || parserMeta.parser_used || 'unknown',
      extractedAt: new Date().toISOString(),
      sourceFileName: fileName,
      extractionStatus: parserMeta.extraction_status,
      needsReview: Boolean(rawCanonical?.needsReview),
      warnings: Array.isArray(parserMeta.warnings) ? parserMeta.warnings : [],
      recommendedExperienceLevel: undefined,
      recommendedExperienceYears: undefined,
      datesMissing: undefined,
    }
  };
}

/** Review wizard: prefer relational experience rows when canonical is stale or thinner. */
export function mapReviewResumeFromGetResponse(data: any): CanonicalResume {
  const mapped = mapBackendCanonicalToFrontend(data.resume?.canonicalResume, data.resume?.name);
  const builder = mapBackendToBuilderResume(data);
  const recommended = data.recommendedExperienceLevel || data.resume?.recommendedExperienceLevel || null;
  const years = data.recommendedExperienceYears ?? data.resume?.recommendedExperienceYears;
  const analysis = data.resume?.atsAnalysis || data.atsAnalysis;
  if (recommended) mapped.metadata.recommendedExperienceLevel = recommended;
  if (typeof years === 'number') mapped.metadata.recommendedExperienceYears = years;
  if (analysis?.years?.missingDates) mapped.metadata.datesMissing = true;

  if (builder.experience.length > mapped.experience.length) {
    mapped.experience = builder.experience.map((exp, idx) => {
      const intern = isInternshipEntry(exp);
      return {
        id: exp.id || `exp-${idx}`,
        company: exp.company || '',
        jobTitle: exp.jobTitle || '',
        employmentType: mapEmploymentType(exp.employmentType, intern),
        location: { city: exp.location || '' },
        startDate: formatResumeDate(exp.startDate),
        endDate: exp.isCurrent ? 'Present' : formatResumeDate(exp.endDate),
        isCurrent: Boolean(exp.isCurrent),
        description: exp.description || '',
        responsibilities: (exp.bullets || []).filter(Boolean),
        achievements: [],
        technologies: [],
        domain: [],
      };
    });
  }
  return mapped;
}

export async function apiUploadResume(file: File): Promise<{
  resumeId: string | null;
  canonical: CanonicalResume | null;
  error: string | null;
  scoreStatus: string | null;
  recommendedExperienceLevel: string | null;
  recommendedExperienceYears: number | null;
  datesMissing: boolean;
  extractionWarnings?: string[];
  fileType?: string | null;
}> {
  try {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(`${API_BASE}/resumes/upload`, {
      method: 'POST',
      credentials: 'include',
      headers: bearerHeaders(),
      body: formData
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return {
        resumeId: null,
        canonical: null,
        error: data.message || data.error || `Upload failed with status ${res.status}`,
        scoreStatus: null,
        recommendedExperienceLevel: null,
        recommendedExperienceYears: null,
        datesMissing: false
      };
    }

    const resumeId = data.resume?.id || data.id || null;
    const rawCanonical = data.resume?.canonicalResume || data.canonicalResume || data.canonical || null;
    const canonical = rawCanonical ? mapBackendCanonicalToFrontend(rawCanonical, file.name) : null;
    if (canonical) {
      canonical.metadata = {
        ...canonical.metadata,
        scoreStatus: data.scoreStatus || 'awaiting_confirmation',
        recommendedExperienceLevel: data.recommendedExperienceLevel || null,
        recommendedExperienceYears: typeof data.recommendedExperienceYears === 'number' ? data.recommendedExperienceYears : null,
        datesMissing: Boolean(data.datesMissing)
      };
    }

    return {
      resumeId,
      canonical,
      error: null,
      scoreStatus: data.scoreStatus || null,
      recommendedExperienceLevel: data.recommendedExperienceLevel || null,
      recommendedExperienceYears: typeof data.recommendedExperienceYears === 'number' ? data.recommendedExperienceYears : null,
      datesMissing: Boolean(data.datesMissing),
      extractionWarnings: Array.isArray(data.extractionWarnings) ? data.extractionWarnings : [],
      fileType: data.fileType || null,
    };
  } catch (err: any) {
    return {
      resumeId: null,
      canonical: null,
      error: err?.message || 'Failed to upload resume file',
      scoreStatus: null,
      recommendedExperienceLevel: null,
      recommendedExperienceYears: null,
      datesMissing: false
    };
  }
}

export function reviewPayload(resume: CanonicalResume) {
  return {
    personal: resume.personal,
    summary: resume.summary,
    skills: resume.skills,
    experience: resume.experience.map((job) => {
      const responsibilities = [...(job.responsibilities || [])];
      for (const line of job.achievements || []) {
        if (line && !responsibilities.includes(line)) responsibilities.push(line);
      }
      return { ...job, responsibilities };
    }),
    education: resume.education,
    projects: resume.projects,
    certifications: resume.certifications,
    achievements: resume.achievements,
    languages: resume.languages,
    customSections: (resume.customSections || []).map((section) => ({
      id: section.id,
      title: section.title,
      section_type: section.content && (!section.items || section.items.length === 0) ? 'text' : 'bullets',
      items: section.items || [],
      content: section.content || null,
    })),
  };
}

export async function apiSaveReviewedResume(resumeId: string, resume: CanonicalResume): Promise<{ success: boolean; error: string | null }> {
  const { error } = await fetchApi(`/resumes/${resumeId}/reviewed-canonical`, {
    method: 'PUT',
    body: JSON.stringify(reviewPayload(resume))
  });
  return { success: !error, error };
}

export async function apiConfirmExperienceLevel(
  resumeId: string,
  experienceLevel: string,
  resume: CanonicalResume
): Promise<{ success: boolean; error: string | null; score: number | null; scoreStatus: string | null; analysis: any | null }> {
  const { data, error } = await fetchApi<any>(`/resumes/${resumeId}/experience-level`, {
    method: 'POST',
    body: JSON.stringify({ experienceLevel, review: reviewPayload(resume) })
  });
  return {
    success: !error,
    error,
    score: typeof data?.score === 'number' ? data.score : null,
    scoreStatus: data?.scoreStatus || null,
    analysis: data?.analysis || null
  };
}

// ================= ATS SCORING & AI =================

export interface AtsReadabilityReport {
  hasSelectableText: boolean;
  datedJobsFraction: number;
  datedEducationFraction: number;
  standardSectionCount: number;
  contactComplete: boolean;
  parserConfidence: number | null;
  needsReview: boolean;
}

export interface StoredAnalysis {
  score: number | null;
  scoreStatus: 'confirmed' | 'awaiting_confirmation' | 'unavailable';
  sectionScores: Array<{ section: string; score: number; weight?: number; optional?: boolean; recommendation?: string }>;
  issues: Array<{ code?: string; section?: string; title?: string; recommendation?: string; description?: string }>;
  error: string | null;
  qualitativePending?: boolean;
  scoringVersion?: number;
  readability?: AtsReadabilityReport | null;
}

function mapStoredAnalysis(data: any, error: string | null): StoredAnalysis {
  if (error || !data) {
    return { score: null, scoreStatus: 'unavailable', sectionScores: [], issues: [], error: error || 'Score unavailable', qualitativePending: false, scoringVersion: 1, readability: null };
  }
  const confirmed = data.scoreStatus === 'confirmed' && typeof data.score === 'number';
  const sectionScores = confirmed && data.sectionScores && typeof data.sectionScores === 'object'
    ? Object.entries(data.sectionScores).map(([section, value]) => {
        const row = value && typeof value === 'object' ? value as { score?: number; weight?: number; optional?: boolean } : null;
        const score = row && 'score' in row ? Number(row.score) : Number(value);
        return {
          section,
          score: Number.isFinite(score) ? score : 0,
          weight: row && Number.isFinite(Number(row.weight)) ? Number(row.weight) : undefined,
          optional: Boolean(row?.optional),
        };
      })
    : [];
  return {
    score: confirmed ? data.score : null,
    scoreStatus: confirmed ? 'confirmed' : 'awaiting_confirmation',
    sectionScores,
    issues: confirmed && Array.isArray(data.issues) ? data.issues : [],
    error: null,
    qualitativePending: Boolean(data.qualitativePending),
    scoringVersion: typeof data.scoringVersion === 'number' ? data.scoringVersion : 1,
    readability: data.readability ?? null,
  };
}

export async function apiGetStoredAnalysis(resumeId: string): Promise<StoredAnalysis> {
  const { data, error } = await fetchApi<any>(`/resumes/${resumeId}/analysis`);
  return mapStoredAnalysis(data, error);
}

export async function apiRecalculateStoredAnalysis(resumeId: string): Promise<StoredAnalysis> {
  const { data, error } = await fetchApi<any>(`/resumes/${resumeId}/analysis?recalculate=true`);
  return mapStoredAnalysis(data, error);
}

export async function apiAnalyzeAts(resumeId: string): Promise<{
  score: number | null;
  breakdown: any;
  issues: any[];
  error: string | null;
}> {
  const analysis = await apiGetStoredAnalysis(resumeId);
  return {
    score: analysis.score,
    breakdown: {},
    issues: analysis.issues,
    error: analysis.error,
  };
}

export async function apiGetAiSuggestion(resumeId: string, field: string, currentValue: string): Promise<{
  suggestion: string;
  error: string | null;
}> {
  const { data, error } = await fetchApi<{ suggestion: string }>(`/resumes/${resumeId}/ai/suggestion`, {
    method: 'POST',
    body: JSON.stringify({ field, currentValue })
  });

  return {
    suggestion: data?.suggestion || '',
    error
  };
}

export type AtsRewriteSection = 'summary' | 'experience' | 'internships' | 'projects';

export interface AtsRewriteRequest {
  section: AtsRewriteSection;
  targetRole?: string;
  skills?: string[];
  issues?: string[];
  context?: string;
  jobDescription?: string;
  items: Array<{ id: string; label?: string; lines: string[] }>;
}

export interface AtsRewrite {
  id: string;
  original: string[];
  suggested: string[];
  rationale: string;
}

export async function apiSyncBuilderResume(resumeId: string): Promise<{
  ok: boolean;
  score: number | null;
  scoreStatus: string | null;
  error: string | null;
}> {
  const { data, error } = await fetchApi<{ ok: boolean; score: number | null; scoreStatus: string }>(
    `/resumes/${resumeId}/builder/sync`,
    { method: 'POST', signal: AbortSignal.timeout(120_000) }
  );
  return {
    ok: Boolean(data?.ok),
    score: data?.score ?? null,
    scoreStatus: data?.scoreStatus ?? null,
    error,
  };
}

export async function apiSuggestAtsRewrites(resumeId: string, body: AtsRewriteRequest): Promise<{
  rewrites: AtsRewrite[];
  skipped: Array<{ id: string; reason: string }>;
  error: string | null;
}> {
  const { data, error } = await fetchApi<{ rewrites: AtsRewrite[]; skipped: Array<{ id: string; reason: string }> }>(
    `/resumes/${resumeId}/ats-rewrites`,
    { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) }
  );
  const timedOut = error && /abort|timed? ?out/i.test(error);
  return {
    rewrites: data?.rewrites || [],
    skipped: data?.skipped || [],
    error: timedOut ? 'The AI took too long to respond. Please try again.' : error,
  };
}

export async function apiExtractJdFile(file: File): Promise<{ text: string | null; title: string | null; error: string | null }> {
  try {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_BASE}/resumes/extract-jd-file`, {
      method: 'POST',
      credentials: 'include',
      headers: bearerHeaders(),
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { text: null, title: null, error: data.message || data.error || 'Failed to extract JD file' };
    }
    return { text: data.text || null, title: data.title || null, error: null };
  } catch (err: any) {
    return { text: null, title: null, error: err?.message || 'Error uploading JD file' };
  }
}

// ================= PDF EXPORT =================

export function getResumePdfDownloadUrl(resumeId: string): string {
  return `${API_BASE}/resumes/${resumeId}/pdf`;
}

function parseContentDispositionFileName(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const utfMatch = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim().replace(/^"|"$/g, ''));
    } catch {
      // fall through
    }
  }
  const plainMatch = header.match(/filename\s*=\s*"?([^";]+)"?/i);
  if (plainMatch?.[1]) return plainMatch[1].trim();
  return fallback;
}

/** Authenticated blob download of the server-generated PDF (PDFKit). */
export async function apiDownloadResumePdf(resumeId: string): Promise<{
  blob: Blob | null;
  fileName: string | null;
  error: string | null;
}> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(`${API_BASE}/resumes/${resumeId}/pdf`, {
      method: 'GET',
      signal: controller.signal,
      headers: bearerHeaders({ Accept: 'application/pdf' }),
    });

    if (!res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await res.json().catch(() => ({}));
        return {
          blob: null,
          fileName: null,
          error: json.message || json.error || `Failed to generate PDF (HTTP ${res.status})`,
        };
      }
      return {
        blob: null,
        fileName: null,
        error: `Failed to generate PDF (HTTP ${res.status})`,
      };
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/pdf') && !contentType.includes('application/octet-stream')) {
      return {
        blob: null,
        fileName: null,
        error: `Expected a PDF response, got ${contentType || 'unknown type'}.`,
      };
    }

    const blob = await res.blob();
    if (!blob || blob.size === 0) {
      return { blob: null, fileName: null, error: 'PDF response was empty.' };
    }

    const fileName = parseContentDispositionFileName(
      res.headers.get('content-disposition'),
      `resume-${resumeId}.pdf`
    );

    return { blob, fileName, error: null };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { blob: null, fileName: null, error: 'PDF download timed out. Try again.' };
    }
    return {
      blob: null,
      fileName: null,
      error: err?.message || 'Network error downloading PDF',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

/** Authenticated download of server-generated DOCX (ATS-friendly Word layout). */
export async function apiDownloadResumeDocx(resumeId: string): Promise<{
  blob: Blob | null;
  fileName: string | null;
  error: string | null;
}> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(`${API_BASE}/resumes/${resumeId}/docx`, {
      method: 'GET',
      signal: controller.signal,
      headers: bearerHeaders({
        Accept: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
    });

    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      return {
        blob: null,
        fileName: null,
        error: json.message || json.error || `Failed to generate DOCX (HTTP ${res.status})`,
      };
    }

    const blob = await res.blob();
    if (!blob || blob.size === 0) {
      return { blob: null, fileName: null, error: 'DOCX response was empty.' };
    }

    const fileName = parseContentDispositionFileName(
      res.headers.get('content-disposition'),
      `resume-${resumeId}.docx`
    );

    return { blob, fileName, error: null };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { blob: null, fileName: null, error: 'DOCX download timed out. Try again.' };
    }
    return {
      blob: null,
      fileName: null,
      error: err?.message || 'Network error downloading DOCX',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

// ================= JOBS & RECOMMENDATIONS API =================

const EXPERIENCE_LEVEL_REQUIRED = 'EXPERIENCE_LEVEL_REQUIRED';
const NO_CONFIRMED_RESUME = 'Choose a confirmed resume before viewing matched jobs.';

/**
 * Scraped jobs recommended for one of the user's resumes, best first.
 * 409 means the experience level is not confirmed yet (confirmationRequired);
 * 503 means the matching service is down (unavailable).
 */
export async function apiGetJobRecommendations(resumeId?: string): Promise<{
  jobs: RecommendationJob[];
  total: number;
  error: string | null;
  confirmationRequired?: boolean;
  unavailable?: boolean;
  ingestionStatus?: JobIngestionStatus;
  publishersUsed?: string[];
}> {
  if (!isServerResumeId(resumeId)) {
    return { jobs: [], total: 0, error: NO_CONFIRMED_RESUME, confirmationRequired: true };
  }

  const { data, error, status } = await fetchApi<{
    jobs: RecommendationJob[];
    total: number;
    ingestionStatus?: JobIngestionStatus;
    publishersUsed?: string[];
  }>(`/jobs/recommendations/${resumeId}`);
  if (status === 409 || error === EXPERIENCE_LEVEL_REQUIRED) {
    return { jobs: [], total: 0, error: EXPERIENCE_LEVEL_REQUIRED, confirmationRequired: true };
  }
  if (status === 503) {
    return { jobs: [], total: 0, error: error || 'RECOMMENDATIONS_UNAVAILABLE', unavailable: true };
  }
  if (error) {
    return { jobs: [], total: 0, error };
  }
  const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
  return {
    jobs,
    total: data?.total ?? jobs.length,
    error: null,
    ingestionStatus: data?.ingestionStatus,
    publishersUsed: data?.publishersUsed,
  };
}

/**
 * Matches between a resume and job descriptions the user pasted in
 * (/resumes/:id/job-matches). The web app has no screen that creates these yet.
 */
export async function apiGetJobDescriptionMatches(resumeId?: string): Promise<{
  jobs: RecommendationJob[];
  total: number;
  error: string | null;
  confirmationRequired?: boolean;
}> {
  if (!resumeId) {
    return { jobs: [], total: 0, error: NO_CONFIRMED_RESUME, confirmationRequired: true };
  }

  const { data: matchesData, error: matchError, status } = await fetchApi<any>(`/resumes/${resumeId}/job-matches`);
  if (status === 409 || matchError === EXPERIENCE_LEVEL_REQUIRED) {
    return { jobs: [], total: 0, error: EXPERIENCE_LEVEL_REQUIRED, confirmationRequired: true };
  }
  if (matchError) {
    return { jobs: [], total: 0, error: matchError };
  }
  const mappedJobs: RecommendationJob[] = (matchesData?.matches || []).flatMap((entry: any) => {
    const match = entry.match || entry;
    const job = entry.jobDescription || {};
    if (typeof match.overallMatchScore !== 'number') return [];
    return [{
      id: match.id || job.id,
      title: job.title || '',
      company: job.company || '',
      location: job.location || '',
      matchScore: match.overallMatchScore,
      matchedSkills: Array.isArray(match.matchingTechnicalSkills) ? match.matchingTechnicalSkills : [],
      missingSkills: Array.isArray(match.missingTechnicalSkills) ? match.missingTechnicalSkills : [],
      summary: job.content || '',
    }];
  });
  return { jobs: mappedJobs, total: mappedJobs.length, error: null };
}

/** One page of scraped jobs, newest first. */
export async function apiGetJobs(params: { limit?: number; offset?: number } = {}): Promise<{
  jobs: JobListItem[];
  total: number;
  limit: number;
  offset: number;
  error: string | null;
}> {
  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  const { data, error } = await fetchApi<JobListPage>(`/jobs?${query.toString()}`);
  return {
    jobs: Array.isArray(data?.jobs) ? data.jobs : [],
    total: data?.total ?? 0,
    limit: data?.limit ?? limit,
    offset: data?.offset ?? offset,
    error,
  };
}

/** The full canonical job. notFound is true when the job no longer exists. */
export async function apiGetJobDetail(id: string): Promise<{
  job: JobDetail | null;
  error: string | null;
  notFound: boolean;
}> {
  const { data, error, status } = await fetchApi<JobDetail>(`/jobs/${encodeURIComponent(id)}`);
  if (status === 404) {
    return { job: null, error: error || 'Job not found', notFound: true };
  }
  return { job: error ? null : data, error, notFound: false };
}

// ================= ADMIN DASHBOARD API =================

export async function apiGetAdminOverview(): Promise<{
  overview: AdminOverview | null;
  error: string | null;
}> {
  const { data, error } = await fetchApi<AdminOverview>('/admin/overview');
  return { overview: data, error };
}

export async function apiGetAdminSources(): Promise<{
  sources: AdminSource[];
  error: string | null;
}> {
  const { data, error } = await fetchApi<{ sources: AdminSource[] }>('/admin/sources');
  return { sources: data?.sources || [], error };
}

export async function apiGetAdminRecentJobs(): Promise<{
  recentJobs: AdminRecentJob[];
  error: string | null;
}> {
  const { data, error } = await fetchApi<{ recentJobs: AdminRecentJob[] }>('/admin/recent-jobs');
  return { recentJobs: data?.recentJobs || [], error };
}

export async function apiGetAdminUsers(params: { search?: string; role?: string; limit?: number; offset?: number } = {}): Promise<{
  users: AdminUserItem[];
  total: number;
  error: string | null;
}> {
  const query = new URLSearchParams();
  if (params.search) query.set('search', params.search);
  if (params.role) query.set('role', params.role);
  if (params.limit) query.set('limit', String(params.limit));
  if (params.offset) query.set('offset', String(params.offset));

  const qs = query.toString();
  const endpoint = `/admin/users${qs ? `?${qs}` : ''}`;
  const { data, error } = await fetchApi<{ users: AdminUserItem[]; total: number }>(endpoint);
  return { users: data?.users || [], total: data?.total || 0, error };
}

export async function apiGetAdminUserById(id: string): Promise<{
  user: AdminUserDetail | null;
  error: string | null;
}> {
  const { data, error } = await fetchApi<{ user: AdminUserDetail }>(`/admin/users/${id}`);
  return { user: data?.user || null, error };
}

export async function apiCreateAdminUser(payload: {
  fullName: string;
  email: string;
  password: string;
  role: 'USER' | 'ADMIN';
}): Promise<{
  user: AdminUserItem | null;
  error: string | null;
}> {
  const { data, error } = await fetchApi<{ user: AdminUserItem; message: string }>('/admin/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return { user: data?.user || null, error };
}

export async function apiUpdateAdminUser(
  id: string,
  payload: {
    fullName?: string;
    email?: string;
    password?: string;
    role?: 'USER' | 'ADMIN';
  }
): Promise<{
  user: AdminUserItem | null;
  error: string | null;
}> {
  const { data, error } = await fetchApi<{ user: AdminUserItem; message: string }>(`/admin/users/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return { user: data?.user || null, error };
}

export async function apiDeleteAdminUser(id: string): Promise<{
  success: boolean;
  error: string | null;
}> {
  const { error } = await fetchApi(`/admin/users/${id}`, {
    method: 'DELETE',
  });
  return { success: !error, error };
}

/** Full optimization payload (headline, about, skills, experience, projects, etc.). */
export type LinkedInResumeOptimization = {
  targetRole?: string;
  overallScore?: number;
  headline?: Record<string, unknown>;
  about?: Record<string, unknown>;
  skills?: Record<string, unknown>;
  experience?: Record<string, unknown>;
  projects?: Record<string, unknown>;
  certifications?: Record<string, unknown>;
  education?: Record<string, unknown>;
  model?: string;
};

export type LinkedInRecommendationItem = {
  recommendationId?: string;
  section?: string;
  priority?: 'HIGH' | 'MEDIUM' | 'LOW' | string;
  issue?: string;
  reason?: string;
  suggestedAction?: string;
  proposedContent?: string;
  requiresUserConfirmation?: boolean;
};

export type LinkedInScoreSection = {
  sectionId?: string;
  sectionName?: string;
  sectionScore?: number;
  status?: string;
  strengths?: string[];
  weaknesses?: string[];
  missingInformation?: string[];
};

export type LinkedInScoreReport = {
  reportId?: string;
  targetJobRole?: string;
  careerLevel?: string;
  overallScore?: number;
  dataCoverageScore?: number;
  scoreCategory?: string;
  sections?: LinkedInScoreSection[];
  topPriorities?: LinkedInRecommendationItem[];
  optimizationMakeover?: Record<string, unknown>;
};

export async function apiGetLinkedInResumeOptimization(resumeId: string): Promise<{
  optimization: LinkedInResumeOptimization | null;
  error: string | null;
}> {
  const { data, error } = await fetchApi<{ success: boolean; data: Record<string, unknown> }>(
    `/linkedin/resumes/${encodeURIComponent(resumeId)}/optimization`
  );
  if (error) return { optimization: null, error };
  const row = data?.data;
  if (!row) return { optimization: null, error: 'No optimization found.' };
  return {
    optimization: {
      targetRole: (row.targetRole as string) || undefined,
      overallScore: row.overallScore as number | undefined,
      headline: row.headline as Record<string, unknown>,
      about: row.about as Record<string, unknown>,
      skills: row.skills as Record<string, unknown>,
      experience: row.experience as Record<string, unknown>,
      projects: row.projects as Record<string, unknown>,
      certifications: row.certifications as Record<string, unknown>,
      education: row.education as Record<string, unknown>,
      model: row.model as string | undefined,
    },
    error: null,
  };
}

export async function apiGenerateLinkedInResumeOptimization(
  resumeId: string,
  targetRole?: string
): Promise<{ optimization: LinkedInResumeOptimization | null; error: string | null }> {
  const { data, error } = await fetchApi<{ success: boolean; data: LinkedInResumeOptimization }>(
    `/linkedin/resumes/${encodeURIComponent(resumeId)}/optimization`,
    {
      method: 'POST',
      body: JSON.stringify({ targetRole: targetRole || undefined }),
    }
  );
  if (error) return { optimization: null, error };
  return { optimization: data?.data || null, error: null };
}

export async function apiRegenerateLinkedInAbout(
  resumeId: string,
  targetRole?: string
): Promise<{ optimization: Record<string, unknown> | null; error: string | null }> {
  const { data, error } = await fetchApi<{ success: boolean; data: Record<string, unknown> }>(
    `/linkedin/resumes/${encodeURIComponent(resumeId)}/optimization/about/regenerate`,
    {
      method: 'POST',
      body: JSON.stringify({ targetRole: targetRole || undefined }),
    }
  );
  if (error) return { optimization: null, error };
  return { optimization: data?.data || null, error: null };
}

export async function apiLinkedInScrapeProfile(payload: {
  profileUrl: string;
  targetJobRole?: string;
  careerLevel?: string;
  resumeId?: string;
}): Promise<{
  profile: Record<string, unknown> | null;
  scoreReport: LinkedInScoreReport | null;
  error: string | null;
}> {
  const { data, error } = await fetchApi<{
    success: boolean;
    profile?: Record<string, unknown>;
    scoreReport?: LinkedInScoreReport;
    error?: string;
  }>('/linkedin/scrape', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (error) return { profile: null, scoreReport: null, error };
  if (data && data.success === false) {
    return { profile: null, scoreReport: null, error: data.error || 'Scrape failed.' };
  }
  return {
    profile: data?.profile || null,
    scoreReport: data?.scoreReport || null,
    error: null,
  };
}

