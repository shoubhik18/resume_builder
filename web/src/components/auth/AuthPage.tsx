'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '@/context';
import { BrandLogo } from '@/components/common/BrandLogo';
import { apiForgotPassword, apiResetPassword, apiGetAuthConfig } from '@/lib/api';
import {
  signinSchema,
  signupSchema,
  checkPasswordStrength,
  isGmailAddress,
  type SigninFormData,
  type SignupFormData,
} from '@/lib/validations/auth';
import {
  ArrowRight,
  ArrowLeft,
  Check,
  X,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
} from 'lucide-react';

interface AuthPageProps {
  initialMode?: 'signin' | 'signup';
}

export const AuthPage: React.FC<AuthPageProps> = ({ initialMode = 'signin' }) => {
  const { navigateTo, addNotification, login, signup, loginWithGoogleDemo } = useApp();
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // UI & Validation States
  const [loading, setLoading] = useState(false);
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Forgot Password Modal State
  const [showForgotPasswordModal, setShowForgotPasswordModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotStatus, setForgotStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // URL Reset Token State (when user clicks reset link in email)
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [resetEmail, setResetEmail] = useState<string | null>(null);
  const [newResetPassword, setNewResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [showNewResetPassword, setShowNewResetPassword] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [resetPasswordStatus, setResetPasswordStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('resetToken');
      const paramEmail = params.get('email');
      if (token) {
        setResetToken(token);
        if (paramEmail) setResetEmail(paramEmail);
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
    // OAuth disabled as of now
    // apiGetAuthConfig()
    //   .then((cfg) => setGoogleConfigured(cfg.googleConfigured))
    //   .catch(() => setGoogleConfigured(false));
  }, []);

  // Real-time password evaluation
  const passwordStats = useMemo(() => checkPasswordStrength(password), [password]);
  const isGmail = useMemo(() => isGmailAddress(email), [email]);

  // Client-side Zod validation
  const validateForm = (): boolean => {
    setServerError(null);
    setValidationErrors({});

    if (mode === 'signup') {
      const result = signupSchema.safeParse({
        fullName,
        email,
        password,
        confirmPassword,
      });

      if (!result.success) {
        const errors: Record<string, string> = {};
        for (const issue of result.error.issues) {
          const field = issue.path[0] as string;
          if (field && !errors[field]) {
            errors[field] = issue.message;
          }
        }
        setValidationErrors(errors);
        return false;
      }
    } else {
      const result = signinSchema.safeParse({ email, password });
      if (!result.success) {
        const errors: Record<string, string> = {};
        for (const issue of result.error.issues) {
          const field = issue.path[0] as string;
          if (field && !errors[field]) {
            errors[field] = issue.message;
          }
        }
        setValidationErrors(errors);
        return false;
      }
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setLoading(true);
    setServerError(null);

    try {
      if (mode === 'signup') {
        await signup(fullName, email, password, confirmPassword);
      } else {
        await login(email, password);
      }
    } catch (err: any) {
      setServerError(err?.message || 'Authentication failed. Please verify your details.');
    } finally {
      setLoading(false);
    }
  };

  // OAuth disabled as of now
  // const handleGoogleAuth = () => {
  //   const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  //   window.location.href = `${backendUrl}/api/auth/google`;
  // };

  const handleOpenForgotPassword = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    setForgotEmail(email || '');
    setForgotStatus(null);
    setShowForgotPasswordModal(true);
  };

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotStatus(null);

    const targetEmail = forgotEmail.trim();
    if (!targetEmail) {
      setForgotStatus({ type: 'error', message: 'Please enter your Gmail or email address.' });
      return;
    }

    if (!targetEmail.includes('@') || !targetEmail.includes('.')) {
      setForgotStatus({ type: 'error', message: 'Please enter a valid email address.' });
      return;
    }

    setForgotLoading(true);
    try {
      const res = await apiForgotPassword(targetEmail);
      if (!res.success) {
        setForgotStatus({ type: 'error', message: res.error || 'Failed to dispatch reset email.' });
      } else {
        setForgotStatus({
          type: 'success',
          message: res.message || `Password reset instructions have been dispatched to ${targetEmail}. Please check your inbox and spam folder.`,
        });
        addNotification('Reset Link Sent', `Password reset email dispatched to ${targetEmail}.`, 'info');
      }
    } catch (err: any) {
      setForgotStatus({ type: 'error', message: err?.message || 'Network error while requesting password reset.' });
    } finally {
      setForgotLoading(false);
    }
  };

  const handleExecuteResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetToken) return;

    if (!newResetPassword || newResetPassword.length < 8) {
      setResetPasswordStatus({ type: 'error', message: 'Password must be at least 8 characters.' });
      return;
    }

    if (newResetPassword !== confirmResetPassword) {
      setResetPasswordStatus({ type: 'error', message: 'Passwords do not match.' });
      return;
    }

    setResettingPassword(true);
    try {
      const res = await apiResetPassword({
        token: resetToken,
        newPassword: newResetPassword,
        confirmNewPassword: confirmResetPassword,
      });

      if (!res.success) {
        setResetPasswordStatus({ type: 'error', message: res.error || 'Password reset failed.' });
      } else {
        setResetPasswordStatus({
          type: 'success',
          message: 'Password has been successfully reset! You can now log in with your new password.',
        });
        addNotification('Password Reset Successful', 'You can now sign in with your new password.', 'success');
        setTimeout(() => {
          setResetToken(null);
          setMode('signin');
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }, 2000);
      }
    } catch (err: any) {
      setResetPasswordStatus({ type: 'error', message: err?.message || 'Error resetting password.' });
    } finally {
      setResettingPassword(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFBFD] text-slate-900 flex flex-col justify-between relative overflow-hidden">
      {/* Background ambient accents */}
      <div className="absolute top-1/4 -left-20 w-[500px] h-[500px] bg-sky-100/40 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-1/4 -right-20 w-[450px] h-[450px] bg-sky-100/30 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Top Header */}
      <header className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-2 flex items-center justify-between">
        <button
          onClick={() => navigateTo('landing')}
          className="cursor-pointer focus:outline-none"
          aria-label="Return to Get Hired home"
        >
          <BrandLogo size="md" />
        </button>

        <button
          onClick={() => navigateTo('landing')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back to Home</span>
        </button>
      </header>

      {/* Main Dual-Column Content */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center w-full">
          {/* Left Column: Heading & Value Proposition */}
          <div className="lg:col-span-6 space-y-6 text-left">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#0284C7] block">
              ENTERPRISE CAREER PLATFORM
            </span>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-black text-[#0F172A] tracking-[-0.035em] leading-[1.15]">
                {mode === 'signin' ? (
                  <>
                    <span className="block">Welcome back</span>
                    <span className="block text-[#0284C7]">to your career hub.</span>
                  </>
                ) : (
                  <>
                    <span className="block">Build your future</span>
                    <span className="block text-[#0284C7]">starting today.</span>
                  </>
                )}
              </h1>

              <p className="text-base sm:text-lg font-bold text-slate-700 leading-snug">
                {mode === 'signin'
                  ? 'Access candidate tools, ATS optimization, and role matching.'
                  : 'Join thousands of engineers and professionals advancing their career.'}
              </p>

              <p className="text-sm sm:text-base text-slate-500 font-normal leading-relaxed max-w-lg">
                Industry-tested ATS resume scoring, interactive multi-column builder, and tailored job recommendations with verified credential security.
              </p>
            </div>
          </div>

          {/* Right Column: Authentication Card */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-200/90 w-full max-w-[480px] text-left">
              {/* Header */}
              <div className="space-y-1 mb-5">
                <h2 className="text-2xl sm:text-[26px] font-extrabold text-[#0F172A] tracking-tight">
                  {mode === 'signin' ? 'Sign in to Get Hired' : 'Create your account'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  {mode === 'signin'
                    ? 'Enter your credentials to access your account.'
                    : 'Fill your profile with a strong password to get started.'}
                </p>
              </div>

              {/* OAuth disabled as of now — Commented out
              {googleConfigured && (
                <>
                  <button
                    type="button"
                    onClick={() => handleGoogleAuth()}
                    disabled={loading}
                    className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold rounded-xl flex items-center justify-center gap-2.5 transition-all shadow-2xs hover:border-slate-400 cursor-pointer disabled:opacity-60 mb-4"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </button>

                  <div className="relative my-4">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200" />
                    </div>
                    <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                      <span className="bg-white px-2.5 text-slate-400 font-semibold">
                        or continue with email
                      </span>
                    </div>
                  </div>
                </>
              )}
              */}

              {/* Server error banner */}
              {serverError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium rounded-xl flex items-center gap-2 mb-4 animate-in fade-in duration-200">
                  <AlertCircle size={15} className="text-rose-600 shrink-0" />
                  <span>{serverError}</span>
                </div>
              )}

              {/* Form Component */}
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {/* Sign-up Full Name */}
                {mode === 'signup' && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Full Name
                    </label>
                    <div className="relative">
                      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                        <User size={15} />
                      </div>
                      <input
                        type="text"
                        value={fullName}
                        onChange={e => {
                          setFullName(e.target.value);
                          if (validationErrors.fullName) {
                            setValidationErrors(prev => ({ ...prev, fullName: '' }));
                          }
                        }}
                        placeholder="Candidate Full Name"
                        className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all ${
                          validationErrors.fullName
                            ? 'border-rose-400 focus:ring-2 focus:ring-rose-100'
                            : 'border-slate-200 focus:border-[#0284C7] focus:ring-2 focus:ring-sky-100'
                        }`}
                      />
                    </div>
                    {validationErrors.fullName && (
                      <p className="text-[11px] text-rose-600 font-medium">
                        {validationErrors.fullName}
                      </p>
                    )}
                  </div>
                )}

                {/* Email Address */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Email Address
                    </label>
                    {isGmail && (
                      <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100 flex items-center gap-1">
                        <Check size={10} />
                        <span>Gmail Verified</span>
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                      <Mail size={15} />
                    </div>
                    <input
                      type="email"
                      value={email}
                      onChange={e => {
                        setEmail(e.target.value);
                        if (validationErrors.email) {
                          setValidationErrors(prev => ({ ...prev, email: '' }));
                        }
                      }}
                      placeholder="candidate@gmail.com"
                      className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all ${
                        validationErrors.email
                          ? 'border-rose-400 focus:ring-2 focus:ring-rose-100'
                          : 'border-slate-200 focus:border-[#0284C7] focus:ring-2 focus:ring-sky-100'
                      }`}
                    />
                  </div>
                  {validationErrors.email && (
                    <p className="text-[11px] text-rose-600 font-medium">
                      {validationErrors.email}
                    </p>
                  )}
                </div>

                {/* Password Field */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Password
                  </label>
                  <div className="relative">
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                      <Lock size={15} />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => {
                        setPassword(e.target.value);
                        if (validationErrors.password) {
                          setValidationErrors(prev => ({ ...prev, password: '' }));
                        }
                      }}
                      placeholder="Password"
                      className={`w-full pl-9 pr-10 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all ${
                        validationErrors.password
                          ? 'border-rose-400 focus:ring-2 focus:ring-rose-100'
                          : 'border-slate-200 focus:border-[#0284C7] focus:ring-2 focus:ring-sky-100'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {validationErrors.password && (
                    <p className="text-[11px] text-rose-600 font-medium">
                      {validationErrors.password}
                    </p>
                  )}

                  {/* Password Strength Indicator for sign-up */}
                  {mode === 'signup' && password.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 font-medium">Password strength</span>
                        <span className="font-bold text-slate-700 capitalize">
                          {passwordStats.strengthLabel}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden flex gap-1">
                        {[1, 2, 3, 4, 5].map(step => (
                          <div
                            key={step}
                            className={`flex-1 h-full rounded-full transition-all duration-300 ${
                              step <= passwordStats.score
                                ? passwordStats.score <= 2
                                  ? 'bg-rose-500'
                                  : passwordStats.score <= 3
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                                : 'bg-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Sign-up Confirm Password */}
                {mode === 'signup' && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                        <Lock size={15} />
                      </div>
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={e => {
                          setConfirmPassword(e.target.value);
                          if (validationErrors.confirmPassword) {
                            setValidationErrors(prev => ({ ...prev, confirmPassword: '' }));
                          }
                        }}
                        placeholder="Re-enter your password"
                        className={`w-full pl-9 pr-10 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all ${
                          validationErrors.confirmPassword
                            ? 'border-rose-400 focus:ring-2 focus:ring-rose-100'
                            : 'border-slate-200 focus:border-[#0284C7] focus:ring-2 focus:ring-sky-100'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        tabIndex={-1}
                      >
                        {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {validationErrors.confirmPassword && (
                      <p className="text-[11px] text-rose-600 font-medium">
                        {validationErrors.confirmPassword}
                      </p>
                    )}
                  </div>
                )}

                {/* Sign-in Forgot Password */}
                {mode === 'signin' && (
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <button
                      type="button"
                      onClick={handleOpenForgotPassword}
                      className="text-xs font-medium text-[#0284C7] hover:text-[#0369A1] hover:underline cursor-pointer"
                    >
                      Forgot your password?
                    </button>
                  </div>
                )}

                {/* Submit Action Button */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-4 bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] text-white text-xs sm:text-sm font-bold rounded-xl shadow-md shadow-sky-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-70"
                  >
                    <span>
                      {loading
                        ? 'Verifying...'
                        : mode === 'signin'
                        ? 'Sign in to Workspace'
                        : 'Create Secure Account'}
                    </span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </form>

              {/* Mode Toggle Switcher */}
              <div className="pt-4 text-center text-xs text-slate-600">
                {mode === 'signin' ? (
                  <p>
                    New to Get Hired?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signup');
                        setValidationErrors({});
                        setServerError(null);
                      }}
                      className="font-bold text-[#0284C7] hover:text-[#0369A1] hover:underline cursor-pointer"
                    >
                      Create an account
                    </button>
                  </p>
                ) : (
                  <p>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signin');
                        setValidationErrors({});
                        setServerError(null);
                      }}
                      className="font-bold text-[#0284C7] hover:text-[#0369A1] hover:underline cursor-pointer"
                    >
                      Sign in
                    </button>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 border-t border-slate-200/60 text-center text-xs text-slate-400">
        © 2026 Get Hired Inc. High-integrity campus-to-career intelligence platform.
      </footer>

      {/* 1. Forgot Password Popup Modal */}
      {showForgotPasswordModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 relative">
            {/* Modal Header */}
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0284C7]">
                  <KeyRound size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Reset Your Password</h3>
                  <p className="text-[11px] text-slate-500">We will dispatch a secure reset link to your email</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowForgotPasswordModal(false);
                  setForgotStatus(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            {/* Status Feedback */}
            {forgotStatus && (
              <div
                className={`mb-4 p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                  forgotStatus.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {forgotStatus.type === 'success' ? (
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 font-medium leading-relaxed">{forgotStatus.message}</div>
              </div>
            )}

            {forgotStatus?.type === 'success' ? (
              <div className="space-y-4 pt-1">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Please check your Gmail inbox (and your Spam / Junk folders) for an email from <strong>Get Hired Support</strong> with your reset button.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotPasswordModal(false);
                    setForgotStatus(null);
                  }}
                  className="w-full py-2.5 px-4 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs"
                >
                  Back to Sign In
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendResetEmail} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Gmail / Email Address
                  </label>
                  <div className="relative">
                    <Mail
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="email"
                      value={forgotEmail}
                      onChange={e => setForgotEmail(e.target.value)}
                      placeholder="Enter your Gmail address"
                      autoFocus
                      required
                      className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-sky-100 transition-all text-slate-800 placeholder-slate-400"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Enter the Gmail address linked to your Get Hired account.
                  </p>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPasswordModal(false);
                      setForgotStatus(null);
                    }}
                    className="py-2.5 px-4 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading || !forgotEmail.trim()}
                    className="py-2.5 px-5 bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] text-white text-xs font-bold rounded-xl shadow-md shadow-sky-500/20 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {forgotLoading ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Sending Link...</span>
                      </>
                    ) : (
                      <span>Reset Password</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 2. Set New Password Modal (When user arrives with ?resetToken=...) */}
      {resetToken && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 relative">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0284C7]">
                  <Lock size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Set New Password</h3>
                  <p className="text-[11px] text-slate-500">
                    {resetEmail ? `For account ${resetEmail}` : 'Enter your new credentials'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetToken(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {resetPasswordStatus && (
              <div
                className={`mb-4 p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                  resetPasswordStatus.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {resetPasswordStatus.type === 'success' ? (
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 font-medium leading-relaxed">{resetPasswordStatus.message}</div>
              </div>
            )}

            <form onSubmit={handleExecuteResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                <div className="relative">
                  <input
                    type={showNewResetPassword ? 'text' : 'password'}
                    value={newResetPassword}
                    onChange={e => setNewResetPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    required
                    className="w-full pl-3 pr-10 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-sky-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewResetPassword(prev => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNewResetPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <input
                  type="password"
                  value={confirmResetPassword}
                  onChange={e => setConfirmResetPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  required
                  className="w-full px-3 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-sky-100"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setResetToken(null)}
                  className="py-2.5 px-4 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-xl hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resettingPassword || !newResetPassword || !confirmResetPassword}
                  className="py-2.5 px-5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold rounded-xl shadow-md shadow-sky-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {resettingPassword ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Updating...</span>
                    </>
                  ) : (
                    <span>Reset Password</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
