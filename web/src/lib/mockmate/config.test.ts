import { describe, expect, it, vi, afterEach } from 'vitest';
import { isMockMateEnabled } from './config';

describe('isMockMateEnabled', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('defaults to enabled when unset', () => {
    vi.stubEnv('NEXT_PUBLIC_MOCKMATE_ENABLED', '');
    expect(isMockMateEnabled()).toBe(true);
  });

  it('respects explicit false', () => {
    vi.stubEnv('NEXT_PUBLIC_MOCKMATE_ENABLED', 'false');
    expect(isMockMateEnabled()).toBe(false);
  });
});