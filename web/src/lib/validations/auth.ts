import { z } from 'zod';

export const COMMON_EASY_PASSWORDS = new Set([
  'password',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'admin123',
  'welcome123',
  'letmein123',
  'pass1234',
  'resume123',
  'testing123',
  'abcdefgh',
  'iloveyou1',
]);

/**
 * Validates email address with support for Gmail / Google Workspace & university accounts
 */
export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .email('Please enter a valid email address (e.g., name@gmail.com)');

/**
 * Strong password schema adhering to enterprise security standards:
 * - Minimum 8 characters
 * - At least one uppercase letter
 * - At least one lowercase letter
 * - At least one digit
 * - At least one special symbol
 * - Not a common weak password
 */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(100, 'Password must be under 100 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter (A-Z)')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter (a-z)')
  .regex(/[0-9]/, 'Password must contain at least one number (0-9)')
  .regex(
    /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/,
    'Password must contain at least one special character (!@#$%^&*)'
  )
  .refine(
    val => !COMMON_EASY_PASSWORDS.has(val.toLowerCase().trim()),
    'Password is too common or easily guessable. Please choose a stronger password.'
  );

/**
 * Registration / Sign Up Zod Schema
 */
export const signupSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(80, 'Full name must be under 80 characters'),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine(data => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

/**
 * Sign In / Login Zod Schema
 */
export const signinSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export type SignupFormData = z.infer<typeof signupSchema>;
export type SigninFormData = z.infer<typeof signinSchema>;

export interface PasswordCriteria {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  isNotCommon: boolean;
}

/**
 * Helper to compute real-time visual checklist for password strength
 */
export function checkPasswordStrength(password: string): {
  criteria: PasswordCriteria;
  score: number; // 0 to 5
  strengthLabel: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
} {
  const criteria: PasswordCriteria = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password),
    isNotCommon: !COMMON_EASY_PASSWORDS.has(password.toLowerCase().trim()),
  };

  const passedCount = Object.values(criteria).filter(Boolean).length;

  let strengthLabel: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong' = 'Very Weak';
  if (passedCount <= 1) strengthLabel = 'Very Weak';
  else if (passedCount === 2) strengthLabel = 'Weak';
  else if (passedCount === 3 || passedCount === 4) strengthLabel = 'Fair';
  else if (passedCount === 5) strengthLabel = 'Strong';
  else if (passedCount === 6) strengthLabel = 'Very Strong';

  return { criteria, score: passedCount, strengthLabel };
}

/**
 * Checks whether the email is a Gmail or Google-managed account
 */
export function isGmailAddress(email: string): boolean {
  const normalized = email.toLowerCase().trim();
  return normalized.endsWith('@gmail.com') || normalized.endsWith('@googlemail.com');
}
