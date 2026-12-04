import { describe, it, expect } from 'vitest';
import { signupSchema } from './auth';

describe('Signup Validation & Role Authoritativeness', () => {
  it('validates signup payload without any role field', () => {
    const validData = {
      fullName: 'Alex Candidate',
      email: 'alex@example.com',
      password: 'StrongPassword123!',
      confirmPassword: 'StrongPassword123!',
    };

    const result = signupSchema.safeParse(validData);
    expect(result.success).toBe(true);
    if (result.success) {
      expect((result.data as any).role).toBeUndefined();
    }
  });

  it('does not assign or elevate role for emails containing admin', () => {
    const adminEmailData = {
      fullName: 'Admin User',
      email: 'admin@company.com',
      password: 'StrongPassword123!',
      confirmPassword: 'StrongPassword123!',
    };

    const result = signupSchema.safeParse(adminEmailData);
    expect(result.success).toBe(true);
    if (result.success) {
      // Role MUST NEVER be derived on the client
      expect((result.data as any).role).toBeUndefined();
    }
  });
});
