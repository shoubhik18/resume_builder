const ACCESS_KEY = 'gethired:accessToken';
const REFRESH_KEY = 'gethired:refreshToken';
/** Legacy / mistaken keys cleared on logout */
const LEGACY_PROFILE_KEYS = ['gethired_user_profile', 'resume-enhance:user-profile'];

function isClient(): boolean {
  return typeof window !== 'undefined';
}

export function getAccessToken(): string | null {
  if (!isClient()) return null;
  try {
    return localStorage.getItem(ACCESS_KEY);
  } catch {
    return null;
  }
}

export function getRefreshToken(): string | null {
  if (!isClient()) return null;
  try {
    return localStorage.getItem(REFRESH_KEY);
  } catch {
    return null;
  }
}

export function setTokens(accessToken: string, refreshToken: string): void {
  if (!isClient()) return;
  try {
    localStorage.setItem(ACCESS_KEY, accessToken);
    localStorage.setItem(REFRESH_KEY, refreshToken);
  } catch {
    // ignore quota / private mode
  }
}

export function clearTokens(): void {
  if (!isClient()) return;
  try {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  } catch {
    // ignore
  }
}

/** Clear auth tokens and known profile cache keys. */
export function clearAuthStorage(): void {
  clearTokens();
  if (!isClient()) return;
  try {
    for (const key of LEGACY_PROFILE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

export function hasStoredAuth(): boolean {
  return Boolean(getAccessToken() || getRefreshToken());
}
