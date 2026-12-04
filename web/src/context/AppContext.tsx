'use client';

import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { CurrentUserProfile, AppRole, BuilderResume } from '@/types/resume';
import { DEFAULT_USER_PROFILE, getUserProfile, setUserProfile as persistUserProfile, clearUserProfile, listBuilderResumes, getBuilderResume, deleteBuilderResume } from '@/lib/storage';
import { apiGetResume, apiGetSession, apiLogin, apiSignup, apiLoginDemo, apiLogout, isServerResumeId } from '@/lib/api';
import { setUnauthorizedHandler } from '@/lib/mockmate/api';
import { saveBuilderResume } from '@/lib/storage';
import { clearAuthStorage, hasStoredAuth, setTokens } from '@/lib/auth/token-storage';
import toast from 'react-hot-toast';

export type AppView =
  | 'landing'
  | 'signin'
  | 'signup'
  | 'dashboard'
  | 'resumes'
  | 'templates'
  | 'builder'
  | 'ai-assistant'
  | 'upload'
  | 'review'
  | 'recommendations'
  | 'ats-score'
  | 'linkedin-optimization'
  | 'linkedin-create'
  | 'linkedin-evaluate'
  | 'mockmate-ai'
  | 'admin'
  | 'admin-home'
  | 'admin-users'
  | 'admin-jobs'
  | 'admin-templates'
  | 'settings';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  /** Epoch ms — UI formats relative time live. */
  createdAt: number;
  read: boolean;
}

const NOTIFICATIONS_STORAGE_PREFIX = 'gethired_notifications:';
const MAX_NOTIFICATIONS = 30;

/** Bell inbox keep-list: jobs/matches, strong ATS, LinkedIn score. Everything else is toast-only (errors) or silent. */
const ATS_INBOX_MIN_SCORE = 70;

export function isImportantInboxNotification(title: string, message: string): boolean {
  const text = `${title} ${message}`.toLowerCase();

  // Job matches / postings / recommendations
  if (
    /\b(job match|matched job|matched jobs|new match|job posting|job postings|matched position|top match|new opportunities|job recommendations)\b/.test(
      text
    )
  ) {
    return true;
  }

  // LinkedIn score (module can use these titles when scoring ships)
  if (/\blinkedin\b/.test(text) && /\bscore\b/.test(text)) {
    return true;
  }

  // Strong ATS score only
  if (/\bats\b/.test(text) && /\bscore\b/.test(text)) {
    const scoreMatch = `${title} ${message}`.match(/(\d+(?:\.\d+)?)\s*%?/);
    if (scoreMatch && Number(scoreMatch[1]) >= ATS_INBOX_MIN_SCORE) return true;
    if (/\b(strong|excellent|great|ready for applications)\b/.test(text)) return true;
  }

  return false;
}

function notificationsStorageKey(userId: string | null | undefined): string | null {
  if (!userId || userId === DEFAULT_USER_PROFILE.id) return null;
  return `${NOTIFICATIONS_STORAGE_PREFIX}${userId}`;
}

function loadStoredNotifications(userId: string | null | undefined): AppNotification[] {
  if (typeof window === 'undefined') return [];
  const key = notificationsStorageKey(userId);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed
      .filter(
        (n: any) =>
          n &&
          typeof n.id === 'string' &&
          typeof n.title === 'string' &&
          typeof n.message === 'string' &&
          typeof n.createdAt === 'number' &&
          isImportantInboxNotification(n.title, n.message)
      )
      .map((n: any) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        type: (['info', 'success', 'warning', 'error'].includes(n.type) ? n.type : 'info') as AppNotification['type'],
        createdAt: n.createdAt,
        read: Boolean(n.read),
      }))
      .slice(0, MAX_NOTIFICATIONS);
    // Drop legacy noise that was persisted before the filter
    persistNotifications(userId, cleaned);
    return cleaned;
  } catch {
    return [];
  }
}

function persistNotifications(userId: string | null | undefined, items: AppNotification[]) {
  if (typeof window === 'undefined') return;
  const key = notificationsStorageKey(userId);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(items.slice(0, MAX_NOTIFICATIONS)));
  } catch {
    // ignore quota / private mode
  }
}

export function formatNotificationTime(createdAt: number, now = Date.now()): string {
  const diffMs = Math.max(0, now - createdAt);
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 45) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}

interface AppContextType {
  currentView: AppView;
  activeResumeId: string | null;
  activeResume: BuilderResume | null;
  userProfile: CurrentUserProfile;
  isSidebarCollapsed: boolean;
  isMobileNavOpen: boolean;
  notifications: AppNotification[];
  confirmDialog: ConfirmDialogOptions | null;
  selectedTemplateForBuilder: string | null;
  navigateTo: (view: AppView, params?: { resumeId?: string; templateId?: string }) => void;
  switchRole: (role: AppRole) => void;
  setUserProfile: (profile: CurrentUserProfile) => void;
  login: (email: string, password: string) => Promise<CurrentUserProfile>;
  signup: (fullName: string, email: string, password: string, confirmPassword: string) => Promise<CurrentUserProfile>;
  loginWithGoogleDemo: (asRole?: AppRole) => Promise<CurrentUserProfile>;
  logout: () => Promise<void>;
  toggleSidebar: () => void;
  setIsSidebarCollapsed: (collapsed: boolean) => void;
  toggleMobileNav: () => void;
  closeMobileNav: () => void;
  addNotification: (title: string, message: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
  dismissNotification: (id: string) => void;
  markNotificationsRead: (ids?: string[]) => void;
  clearNotifications: () => void;
  unreadNotificationCount: number;
  showConfirmDialog: (options: ConfirmDialogOptions) => void;
  closeConfirmDialog: () => void;
  refreshActiveResume: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

/** Map URL → view/resume without auth redirects (used during hydrate and after auth is ready). */
function syncViewFromPath(
  path: string,
  setCurrentView: (view: AppView) => void,
  setActiveResumeId: (id: string | null) => void,
  setActiveResume: (resume: BuilderResume | null) => void,
  setIsSidebarCollapsed: (collapsed: boolean) => void,
  router: { replace: (href: string) => void }
) {
  if (path === '/' || path === '' || path === '/landing') {
    setCurrentView('landing');
  } else if (path === '/signin' || path === '/login') {
    setCurrentView('signin');
  } else if (path === '/signup' || path === '/register') {
    setCurrentView('signup');
  } else if (path === '/dashboard') {
    setCurrentView('dashboard');
  } else if (path.startsWith('/builder')) {
    const parts = path.split('/');
    if (parts[2] && isServerResumeId(parts[2])) {
      setActiveResumeId(parts[2]);
      setCurrentView('builder');
      setIsSidebarCollapsed(true);
    } else if (parts[2]) {
      setActiveResumeId(null);
      setActiveResume(null);
      router.replace('/resumes');
      setCurrentView('resumes');
    } else {
      setCurrentView('builder');
      setIsSidebarCollapsed(true);
    }
  } else if (path.startsWith('/ai-assistant')) {
    setIsSidebarCollapsed(false);
    const parts = path.split('/');
    if (parts[2] && isServerResumeId(parts[2])) {
      setActiveResumeId(parts[2]);
      setCurrentView('ai-assistant');
    } else if (parts[2]) {
      setActiveResumeId(null);
      router.replace('/ai-assistant');
      setCurrentView('ai-assistant');
    } else {
      setCurrentView('ai-assistant');
    }
  } else {
    setIsSidebarCollapsed(false);
    if (path.startsWith('/resume/') && path.includes('/edit')) {
      const parts = path.split('/');
      if (parts[2] && isServerResumeId(parts[2])) {
        setActiveResumeId(parts[2]);
        setCurrentView('review');
      } else if (parts[2]) {
        setActiveResumeId(null);
        router.replace('/resume');
        setCurrentView('upload');
      } else {
        setCurrentView('review');
      }
    } else if (path === '/resume') {
      setCurrentView('upload');
    } else if (path.startsWith('/recommendations')) {
      const parts = path.split('/');
      if (parts[2] && isServerResumeId(parts[2])) {
        setActiveResumeId(parts[2]);
      } else if (parts[2]) {
        setActiveResumeId(null);
      }
      setCurrentView('recommendations');
    } else if (path.startsWith('/ats-score')) {
      const parts = path.split('/');
      if (parts[2] && isServerResumeId(parts[2])) {
        setActiveResumeId(parts[2]);
      } else if (parts[2]) {
        setActiveResumeId(null);
      }
      setCurrentView('ats-score');
    } else if (path.startsWith('/templates')) {
      setCurrentView('templates');
    } else if (path.startsWith('/linkedin-optimization/evaluate')) {
      setCurrentView('linkedin-evaluate');
    } else if (path.startsWith('/linkedin-optimization')) {
      setCurrentView('linkedin-create');
    } else if (path.startsWith('/mockmate-ai')) {
      setCurrentView('mockmate-ai');
    } else if (path === '/admin' || path === '/admin/home' || path === '/admin/dashboard') {
      setCurrentView('admin-home');
    } else if (path.startsWith('/admin/users')) {
      setCurrentView('admin-users');
    } else if (path.startsWith('/admin/jobs')) {
      setCurrentView('admin-jobs');
    } else if (path.startsWith('/admin/templates')) {
      setCurrentView('admin-templates');
    } else if (path.startsWith('/admin')) {
      setCurrentView('admin-home');
    } else if (path.startsWith('/resumes')) {
      setCurrentView('resumes');
    } else if (path.startsWith('/settings')) {
      setCurrentView('settings');
    }
  }
}

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const router = useRouter();
  const pathname = usePathname();

  const [currentView, setCurrentView] = useState<AppView>('landing');
  const [activeResumeId, setActiveResumeId] = useState<string | null>(null);
  const [activeResume, setActiveResume] = useState<BuilderResume | null>(null);
  // Default user profile on initial render so SSR HTML matches initial client hydration 100%
  const [userProfile, setUserProfileState] = useState<CurrentUserProfile>(DEFAULT_USER_PROFILE);
  /** False until first token/session check finishes — blocks auth redirects during refresh. */
  const [authReady, setAuthReady] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState<boolean>(false);
  const [selectedTemplateForBuilder, setSelectedTemplateForBuilder] = useState<string | null>('modern');
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogOptions | null>(null);
  // Default empty notifications on initial render so SSR HTML matches initial client hydration 100%
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Hydrate from localStorage tokens + profile; verify with Bearer session (silent refresh if needed)
  useEffect(() => {
    let cancelled = false;

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const accessFromUrl = params.get('accessToken') || params.get('token');
      const refreshFromUrl = params.get('refreshToken');
      if (accessFromUrl && refreshFromUrl) {
        setTokens(accessFromUrl, refreshFromUrl);
        params.delete('accessToken');
        params.delete('refreshToken');
        params.delete('token');
        const clean = `${window.location.pathname}${params.toString() ? `?${params}` : ''}${window.location.hash || ''}`;
        window.history.replaceState({}, '', clean);
      }
    }

    const cached = getUserProfile();
    if (cached && cached.id !== DEFAULT_USER_PROFILE.id && cached.email && hasStoredAuth()) {
      setUserProfileState(cached);
      setNotifications(loadStoredNotifications(cached.id));
    }

    if (!hasStoredAuth()) {
      clearUserProfile();
      setUserProfileState(DEFAULT_USER_PROFILE);
      setNotifications([]);
      if (!cancelled) setAuthReady(true);
      return () => {
        cancelled = true;
      };
    }

    apiGetSession()
      .then(({ user }) => {
        if (cancelled) return;
        if (user && user.email) {
          const role: AppRole = user.role === 'ADMIN' ? 'ADMIN' : 'USER';
          const cached = getUserProfile();
          const profile: CurrentUserProfile = {
            id: user.id,
            clerkUserId: user.id,
            email: user.email,
            firstName: user.fullName ? user.fullName.split(' ')[0] : 'User',
            lastName: user.fullName ? user.fullName.split(' ').slice(1).join(' ') : '',
            imageUrl: user.imageUrl || (cached?.id === user.id ? cached.imageUrl : null) || null,
            role,
          };
          setUserProfileState(profile);
          persistUserProfile(profile);
          setNotifications(loadStoredNotifications(profile.id));
        } else if (!hasStoredAuth()) {
          // Refresh failed or server rejected session — tokens already cleared server-side
          try {
            sessionStorage.setItem('gethired:returnTo', window.location.pathname + window.location.search);
          } catch { }
          clearAuthStorage();
          clearUserProfile();
          setUserProfileState(DEFAULT_USER_PROFILE);
          setNotifications([]);
        }
        // Else: tokens still present (e.g. transient /auth/session error) — keep cached profile
      })
      .catch(() => {
        if (!hasStoredAuth()) {
          clearUserProfile();
          setUserProfileState(DEFAULT_USER_PROFILE);
          setNotifications([]);
        }
      })
      .finally(() => {
        if (!cancelled) setAuthReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Cross-tab logout sync
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'gethired:accessToken' || event.key === 'gethired:refreshToken') {
        if (!hasStoredAuth()) {
          clearUserProfile();
          setUserProfileState(DEFAULT_USER_PROFILE);
          setNotifications([]);
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Ids that 404'd this session. Kept so a stale local copy cannot be selected again.
  const missingResumeIdsRef = React.useRef(new Set<string>());

  // Load active resume when ID changes — only backend UUIDs are valid resume ids
  const refreshActiveResume = () => {
    if (activeResumeId) {
      if (!isServerResumeId(activeResumeId) || missingResumeIdsRef.current.has(activeResumeId)) {
        setActiveResume(null);
        setActiveResumeId(null);
        return;
      }

      // Only attempt remote fetch when authenticated and not on public auth pages
      if (typeof window !== 'undefined') {
        const p = window.location.pathname;
        const isAuthPage =
          p === '/' ||
          p === '' ||
          p === '/landing' ||
          p.startsWith('/signin') ||
          p.startsWith('/signup') ||
          p.startsWith('/login');
        const isAuthenticated = Boolean(userProfile && userProfile.id !== 'guest' && userProfile.email);

        if (!isAuthPage && isAuthenticated) {
          const requestedId = activeResumeId;
          apiGetResume(requestedId)
            .then(({ resume, error }) => {
              if (resume) {
                missingResumeIdsRef.current.delete(requestedId);
                setActiveResume(resume);
                try {
                  saveBuilderResume(resume);
                } catch {
                  /* ignore */
                }
                return;
              }
              // A network or server error must not clear the id: that re-runs this
              // effect, reloads the same local resume, and fetches again forever.
              const missing = Boolean(error && /not found|\b404\b/i.test(error));
              if (!missing) return;
              missingResumeIdsRef.current.add(requestedId);
              deleteBuilderResume(requestedId);
              setActiveResume(null);
              setActiveResumeId((current) => (current === requestedId ? null : current));
            })
            .catch(() => { });
        }
      }
    } else {
      const all = listBuilderResumes().filter(
        (resume) => isServerResumeId(resume.id) && !missingResumeIdsRef.current.has(resume.id)
      );
      if (all.length > 0) {
        setActiveResumeId(all[0].id);
        setActiveResume(all[0]);
      } else {
        setActiveResume(null);
      }
    }
  };

  useEffect(() => {
    refreshActiveResume();
  }, [activeResumeId, pathname]);

  // Keep currentView and activeResumeId in sync with current URL path, with authentication & role protection
  useEffect(() => {
    const path = pathname || (typeof window !== 'undefined' ? window.location.pathname : '/');

    const isPublicRoute =
      path === '/' ||
      path === '' ||
      path === '/landing' ||
      path.startsWith('/signin') ||
      path.startsWith('/login') ||
      path.startsWith('/signup') ||
      path.startsWith('/register');

    const isAuthenticated = Boolean(userProfile && userProfile.id !== 'guest' && userProfile.email);

    // While auth is resolving, only sync view from URL — never bounce to sign-in/home
    if (!authReady) {
      syncViewFromPath(path, setCurrentView, setActiveResumeId, setActiveResume, setIsSidebarCollapsed, router);
      return;
    }

    // Guard 1: Unauthenticated visitors trying to access protected workspace routes
    if (!isPublicRoute && !isAuthenticated) {
      try {
        sessionStorage.setItem('gethired:returnTo', path + (typeof window !== 'undefined' ? window.location.search : ''));
      } catch { }
      setCurrentView('signin');
      if (router && typeof router.replace === 'function') {
        router.replace('/signin');
      }
      return;
    }

    // Guard 2: Logged-in users hitting landing or auth pages → dashboard (or saved return URL)
    const isAuthEntryRoute =
      path === '/' ||
      path === '' ||
      path === '/landing' ||
      path.startsWith('/signin') ||
      path.startsWith('/signup');

    if (isAuthEntryRoute && isAuthenticated) {
      let returnTo: string | null = null;
      try {
        returnTo = sessionStorage.getItem('gethired:returnTo');
        sessionStorage.removeItem('gethired:returnTo');
      } catch { }
      if (returnTo && returnTo.startsWith('/') && !returnTo.startsWith('/signin') && !returnTo.startsWith('/signup')) {
        router.replace(returnTo);
        return;
      }
      if (userProfile.role === 'ADMIN') {
        navigateTo('admin-home');
      } else {
        navigateTo('dashboard');
      }
      return;
    }

    // Guard 3: Candidate role attempting to access admin console
    if (path.startsWith('/admin') && userProfile.role !== 'ADMIN') {
      addNotification(
        'Admin Role Required',
        'Administrator privileges are required to access the Admin Console. Redirecting to Candidate Dashboard.',
        'error'
      );
      navigateTo('dashboard');
      return;
    }

    syncViewFromPath(path, setCurrentView, setActiveResumeId, setActiveResume, setIsSidebarCollapsed, router);
  }, [pathname, userProfile.role, userProfile.id, userProfile.email, authReady]);

  const navigateTo = (view: AppView, params?: { resumeId?: string; templateId?: string }) => {
    if (params?.resumeId) {
      if (!isServerResumeId(params.resumeId)) {
        addNotification(
          'Invalid Resume',
          'Use Upload, create from scratch, or Templates so the resume has a real backend id.',
          'error'
        );
        router.push('/resumes');
        setCurrentView('resumes');
        return;
      }
      setActiveResumeId(params.resumeId);
    }
    if (params?.templateId) {
      setSelectedTemplateForBuilder(params.templateId);
    }

    if (view === 'builder') {
      setIsSidebarCollapsed(true);
    } else {
      setIsSidebarCollapsed(false);
    }

    // Role Guard check for Admin
    const activeRole = userProfile.role === 'ADMIN' ? 'ADMIN' : (getUserProfile()?.role || userProfile.role);
    if ((view === 'admin' || view.startsWith('admin-')) && activeRole !== 'ADMIN') {
      addNotification(
        'Admin Role Required',
        'Administrator privileges are required to access the Admin Console.',
        'error'
      );
      navigateTo('dashboard');
      return;
    }

    setCurrentView(view);
    setIsMobileNavOpen(false);

    // Sync browser URL
    let newPath = '/dashboard';
    switch (view) {
      case 'landing': newPath = '/'; break;
      case 'signin': newPath = '/signin'; break;
      case 'signup': newPath = '/signup'; break;
      case 'dashboard': newPath = '/dashboard'; break;
      case 'resumes': newPath = '/resumes'; break;
      case 'templates': newPath = '/templates'; break;
      case 'builder': newPath = params?.resumeId || activeResumeId ? `/builder/${params?.resumeId || activeResumeId}` : '/resumes'; break;
      case 'ai-assistant': newPath = params?.resumeId ? `/ai-assistant/${params.resumeId}` : '/ai-assistant'; break;
      case 'upload': newPath = '/resume'; break;
      case 'review': newPath = params?.resumeId || activeResumeId ? `/resume/${params?.resumeId || activeResumeId}/edit` : '/resume'; break;
      case 'recommendations': newPath = params?.resumeId || activeResumeId ? `/recommendations/${params?.resumeId || activeResumeId}` : '/recommendations'; break;
      case 'ats-score': newPath = params?.resumeId || activeResumeId ? `/ats-score/${params?.resumeId || activeResumeId}` : '/ats-score'; break;
      case 'linkedin-optimization':
      case 'linkedin-create':
        newPath = '/linkedin-optimization/create';
        break;
      case 'linkedin-evaluate':
        newPath = '/linkedin-optimization/evaluate';
        break;
      case 'mockmate-ai': newPath = '/mockmate-ai'; break;
      case 'admin':
      case 'admin-home': newPath = '/admin/home'; break;
      case 'admin-users': newPath = '/admin/users'; break;
      case 'admin-jobs': newPath = '/admin/jobs'; break;
      case 'admin-templates': newPath = '/admin/templates'; break;
      case 'settings': newPath = '/settings'; break;
    }

    try {
      if (router && typeof router.push === 'function') {
        router.push(newPath);
      } else {
        window.history.pushState({}, '', newPath);
      }
    } catch {
      try {
        window.history.pushState({}, '', newPath);
      } catch {
        // ignore in iframe
      }
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const setUserProfile = (profile: CurrentUserProfile) => {
    setUserProfileState(profile);
    persistUserProfile(profile);
    // Swap inbox to this account's real history (no cross-user leak / no dummy seed)
    setNotifications(loadStoredNotifications(profile.id));
  };

  // Keep inbox durable per signed-in user
  useEffect(() => {
    persistNotifications(userProfile.id, notifications);
  }, [notifications, userProfile.id]);

  const switchRole = (_role: AppRole) => {
    // Deprecated: Roles are strictly governed by backend database authentication credentials
  };

  const login = async (email: string, password: string): Promise<CurrentUserProfile> => {
    const normalizedEmail = email.trim().toLowerCase();

    // Authoritative backend authentication against Express + PostgreSQL
    const { user, error } = await apiLogin(normalizedEmail, password);
    if (error || !user) {
      throw new Error(error || 'Invalid email or password.');
    }

    const role: AppRole = user.role === 'ADMIN' ? 'ADMIN' : 'USER';
    const cached = getUserProfile();

    const profile: CurrentUserProfile = {
      id: user.id,
      clerkUserId: user.id,
      email: user.email,
      firstName: user.fullName ? user.fullName.split(' ')[0] : 'User',
      lastName: user.fullName ? user.fullName.split(' ').slice(1).join(' ') : '',
      imageUrl: user.imageUrl || (cached?.id === user.id ? cached.imageUrl : null) || null,
      role,
    };

    setUserProfile(profile);
    enqueueNotification(
      'Welcome Back',
      `Successfully signed in as ${profile.firstName}.`,
      'success',
      profile.id
    );

    let returnTo: string | null = null;
    try {
      returnTo = sessionStorage.getItem('gethired:returnTo');
      sessionStorage.removeItem('gethired:returnTo');
    } catch { }
    if (returnTo && returnTo.startsWith('/') && !returnTo.startsWith('/signin') && !returnTo.startsWith('/signup')) {
      router.replace(returnTo);
      return profile;
    }

    if (role === 'ADMIN') {
      navigateTo('admin-home');
    } else {
      navigateTo('dashboard');
    }

    return profile;
  };

  const signup = async (
    fullName: string,
    email: string,
    password: string,
    confirmPassword: string
  ): Promise<CurrentUserProfile> => {
    const normalizedEmail = email.trim().toLowerCase();

    // Real account creation in backend PostgreSQL database
    const { user, error } = await apiSignup(fullName.trim(), normalizedEmail, password, confirmPassword);
    if (error || !user) {
      throw new Error(error || 'Failed to create account. Please try again.');
    }

    const role: AppRole = user.role === 'ADMIN' ? 'ADMIN' : 'USER';

    const profile: CurrentUserProfile = {
      id: user.id,
      clerkUserId: user.id,
      email: user.email,
      firstName: user.fullName ? user.fullName.split(' ')[0] : fullName.trim().split(' ')[0] || 'User',
      lastName: user.fullName ? user.fullName.split(' ').slice(1).join(' ') : fullName.trim().split(' ').slice(1).join(' ') || '',
      imageUrl: user.imageUrl || null,
      role,
    };

    setUserProfile(profile);
    enqueueNotification(
      'Account Created',
      `Welcome to Get Hired, ${profile.firstName}!`,
      'success',
      profile.id
    );

    if (role === 'ADMIN') {
      navigateTo('admin-home');
    } else {
      navigateTo('dashboard');
    }

    return profile;
  };

  const loginWithGoogleDemo = async (asRole?: AppRole): Promise<CurrentUserProfile> => {
    const { user, error } = await apiLoginDemo();
    if (error || !user) {
      throw new Error(error || 'Google login failed');
    }
    const targetRole: AppRole = user.role === 'ADMIN' ? 'ADMIN' : 'USER';
    const cached = getUserProfile();
    const profile: CurrentUserProfile = {
      id: user.id,
      clerkUserId: user.id,
      email: user.email || 'demo.google.user@gmail.com',
      firstName: user.fullName ? user.fullName.split(' ')[0] : 'Google',
      lastName: user.fullName ? user.fullName.split(' ').slice(1).join(' ') : 'User',
      imageUrl: user.imageUrl || (cached?.id === user.id ? cached.imageUrl : null) || null,
      role: targetRole,
    };
    setUserProfile(profile);
    enqueueNotification(
      'Google Sign In',
      `Signed in with verified Google account: ${profile.email}`,
      'success',
      profile.id
    );
    if (targetRole === 'ADMIN') {
      navigateTo('admin-home');
    } else {
      navigateTo('dashboard');
    }
    return profile;
  };

  const logout = async (): Promise<void> => {
    try {
      await apiLogout();
    } catch {
      // ignore
    }
    clearAuthStorage();
    clearUserProfile();
    setNotifications([]);
    setUserProfileState(DEFAULT_USER_PROFILE);
    toast('Signed Out: You have been safely signed out.', {
      icon: 'ℹ️',
      style: {
        border: '1px solid #BAE6FD',
        backgroundColor: '#F0F9FF',
        color: '#0369A1',
      },
    });
    navigateTo('signin');
  };

  const logoutRef = useRef(logout);
  logoutRef.current = logout;
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void logoutRef.current();
    });
  }, []);

  const toggleSidebar = () => setIsSidebarCollapsed(prev => !prev);
  const toggleMobileNav = () => setIsMobileNavOpen(prev => !prev);
  const closeMobileNav = () => setIsMobileNavOpen(false);

  const showToastForNotification = (
    title: string,
    message: string,
    type: AppNotification['type']
  ) => {
    const displayMsg = title ? `${title}: ${message}` : message;
    if (type === 'success') {
      toast.success(displayMsg);
    } else if (type === 'error') {
      toast.error(displayMsg);
    } else if (type === 'warning') {
      toast(displayMsg, {
        icon: '⚠️',
        style: {
          border: '1px solid #FDE68A',
          backgroundColor: '#FFFBEB',
          color: '#92400E',
        },
      });
    } else {
      toast(displayMsg, {
        icon: 'ℹ️',
        style: {
          border: '1px solid #BAE6FD',
          backgroundColor: '#F0F9FF',
          color: '#0369A1',
        },
      });
    }
  };

  /**
   * Bell inbox only for important career signals (jobs / strong ATS / LinkedIn score).
   * Routine UI feedback uses toast for errors/warnings only — not the inbox.
   */
  const enqueueNotification = (
    title: string,
    message: string,
    type: AppNotification['type'] = 'info',
    forUserId?: string
  ) => {
    const important = isImportantInboxNotification(title, message);

    if (important) {
      const newNotif: AppNotification = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title,
        message,
        type,
        createdAt: Date.now(),
        read: false,
      };

      const targetUserId = forUserId || userProfile.id;
      setNotifications((prev) => {
        const base =
          forUserId && forUserId !== userProfile.id
            ? loadStoredNotifications(forUserId)
            : prev;
        const next = [newNotif, ...base].slice(0, MAX_NOTIFICATIONS);
        persistNotifications(targetUserId, next);
        return forUserId && forUserId !== userProfile.id ? prev : next;
      });
      showToastForNotification(title, message, type);
      return;
    }

    // Non-important: toast errors/warnings only; silence routine success/info from the bell
    if (type === 'error' || type === 'warning') {
      showToastForNotification(title, message, type);
    }
  };

  const addNotification = (
    title: string,
    message: string,
    type: 'info' | 'success' | 'warning' | 'error' = 'info'
  ) => {
    enqueueNotification(title, message, type);
  };

  const dismissNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const markNotificationsRead = (ids?: string[]) => {
    setNotifications((prev) => {
      if (!prev.some((n) => !n.read)) return prev;
      if (!ids || ids.length === 0) {
        return prev.map((n) => (n.read ? n : { ...n, read: true }));
      }
      const idSet = new Set(ids);
      return prev.map((n) => (idSet.has(n.id) && !n.read ? { ...n, read: true } : n));
    });
  };

  const clearNotifications = () => {
    setNotifications([]);
    persistNotifications(userProfile.id, []);
  };

  const unreadNotificationCount = notifications.reduce((count, n) => count + (n.read ? 0 : 1), 0);

  const showConfirmDialog = (options: ConfirmDialogOptions) => {
    setConfirmDialog(options);
  };

  const closeConfirmDialog = () => {
    setConfirmDialog(null);
  };

  return (
    <AppContext.Provider
      value={{
        currentView,
        activeResumeId,
        activeResume,
        userProfile,
        isSidebarCollapsed,
        isMobileNavOpen,
        notifications,
        unreadNotificationCount,
        confirmDialog,
        selectedTemplateForBuilder,
        navigateTo,
        switchRole,
        setUserProfile,
        login,
        signup,
        loginWithGoogleDemo,
        logout,
        toggleSidebar,
        setIsSidebarCollapsed,
        toggleMobileNav,
        closeMobileNav,
        addNotification,
        dismissNotification,
        markNotificationsRead,
        clearNotifications,
        showConfirmDialog,
        closeConfirmDialog,
        refreshActiveResume
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = (): AppContextType => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
