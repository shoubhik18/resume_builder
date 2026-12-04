'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { AdminUserDetail } from '@/types/resume';
import { apiGetAdminUserById, apiUpdateAdminUser, apiDeleteAdminUser } from '@/services/api';
import { useApp } from '@/context';
import {
  ArrowLeft,
  User,
  Shield,
  Mail,
  Calendar,
  FileText,
  Save,
  Trash2,
  Lock,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Award
} from 'lucide-react';

interface Props {
  userId: string;
}

export const AdminUserDetailView: React.FC<Props> = ({ userId }) => {
  const router = useRouter();
  const { userProfile, navigateTo, addNotification } = useApp();

  const [userDetail, setUserDetail] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'USER' | 'ADMIN'>('USER');
  const [newPassword, setNewPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Delete modal state
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchUser = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiGetAdminUserById(userId);
      if (res.error || !res.user) {
        setError(res.error || 'User not found.');
      } else {
        setUserDetail(res.user);
        setFullName(res.user.fullName || '');
        setEmail(res.user.email || '');
        setRole(res.user.role === 'ADMIN' ? 'ADMIN' : 'USER');
      }
    } catch (err: any) {
      setError(err?.message || 'Could not load user details.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(false);

    if (!fullName.trim() || !email.trim()) {
      setSaveError('Name and email cannot be empty.');
      return;
    }

    if (newPassword && newPassword.length < 6) {
      setSaveError('New password must be at least 6 characters.');
      return;
    }

    setSaving(true);
    try {
      const payload: any = {
        fullName: fullName.trim(),
        email: email.trim(),
        role,
      };
      if (newPassword.trim()) {
        payload.password = newPassword.trim();
      }

      const res = await apiUpdateAdminUser(userId, payload);
      if (res.error || !res.user) {
        setSaveError(res.error || 'Failed to update user.');
      } else {
        setSaveSuccess(true);
        setNewPassword('');
        setUserDetail((prev) => (prev ? { ...prev, ...res.user } : null));
        addNotification('User Updated', `Successfully updated profile for ${res.user.fullName}.`, 'success');
        setTimeout(() => setSaveSuccess(false), 4000);
      }
    } catch (err: any) {
      setSaveError(err?.message || 'Could not update user.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await apiDeleteAdminUser(userId);
      if (res.error) {
        addNotification('Delete Failed', res.error, 'error');
        setDeleting(false);
        setIsDeleteOpen(false);
      } else {
        addNotification('User Deleted', 'The user account and associated data were removed.', 'success');
        router.push('/admin/users');
      }
    } catch (err: any) {
      addNotification('Delete Failed', err?.message || 'Could not delete user.', 'error');
      setDeleting(false);
      setIsDeleteOpen(false);
    }
  };

  // Guard for non-admin
  if (userProfile.role !== 'ADMIN') {
    return (
      <div className="max-w-md mx-auto my-16 bg-white p-8 rounded-2xl border border-slate-200 shadow-md text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
          <Shield size={24} />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Admin Authorization Required</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Access to user modification is restricted to administrative staff.
        </p>
        <button
          onClick={() => navigateTo('dashboard')}
          className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
        >
          Return to Candidate Dashboard
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center space-y-3">
        <Loader2 size={24} className="animate-spin text-[#0284C7] mx-auto" />
        <p className="text-xs text-slate-500 font-medium">Loading user information...</p>
      </div>
    );
  }

  if (error || !userDetail) {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white p-8 rounded-2xl border border-slate-200 shadow-sm text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <AlertCircle size={22} />
        </div>
        <h3 className="text-base font-bold text-slate-900">User Not Found</h3>
        <p className="text-xs text-slate-500">{error || 'This user record does not exist or was deleted.'}</p>
        <button
          onClick={() => router.push('/admin/users')}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back to Users</span>
        </button>
      </div>
    );
  }

  const isSelf = userProfile.id === userDetail.id;
  const isAdmin = userDetail.role === 'ADMIN';

  const formatDate = (isoString?: string) => {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="max-w-[1100px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150 pb-24 text-left">
      {/* Top Navigation & Breadcrumbs */}
      <div className="flex items-center justify-between gap-4 pb-2">
        <button
          type="button"
          onClick={() => router.push('/admin/users')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#0284C7] transition-colors cursor-pointer group"
        >
          <ArrowLeft size={15} className="group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to Users Directory</span>
        </button>

        <span className="text-[11px] text-slate-400 font-mono">
          ID: {userDetail.id}
        </span>
      </div>

      {/* User Header Profile Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div
            className={`w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-extrabold shrink-0 shadow-sm ${
              isAdmin
                ? 'bg-sky-100 text-[#0284c7] border border-sky-200'
                : 'bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            {userDetail.fullName?.[0]?.toUpperCase() || 'U'}
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {userDetail.fullName}
              </h1>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase border ${
                  isAdmin
                    ? 'bg-sky-50 text-[#0284c7] border-sky-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {isAdmin ? <Shield size={11} /> : <User size={11} />}
                <span>{userDetail.role}</span>
              </span>
              {isSelf && (
                <span className="text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full">
                  Current Session (You)
                </span>
              )}
            </div>

            <p className="text-xs text-slate-500 flex items-center gap-2">
              <span className="flex items-center gap-1">
                <Mail size={12} className="text-slate-400" />
                <span>{userDetail.email}</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Calendar size={12} className="text-slate-400" />
                <span>Member since {formatDate(userDetail.createdAt)}</span>
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Resumes
            </span>
            <span className="text-base font-bold text-slate-800">
              {userDetail.resumes.length}
            </span>
          </div>

          {!isSelf && (
            <button
              type="button"
              onClick={() => setIsDeleteOpen(true)}
              className="p-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              title="Delete User"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Editable Information Form */}
        <div className="lg:col-span-7">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-2xs space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <User size={16} className="text-[#0284C7]" />
                <span>Edit User Information</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Update user name, email, permission level, or assign a new password.
              </p>
            </div>

            {saveSuccess && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5 animate-in fade-in">
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                <span className="font-semibold">User information updated successfully!</span>
              </div>
            )}

            {saveError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2.5 animate-in fade-in">
                <AlertCircle size={16} className="text-rose-600 shrink-0" />
                <span className="font-semibold">{saveError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#0284C7] transition-all text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#0284C7] transition-all text-slate-900"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  System Role & Access Tier
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRole('USER')}
                    className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                      role === 'USER'
                        ? 'bg-sky-50/80 border-sky-300 ring-2 ring-sky-100 text-[#0284C7]'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <User size={16} className="mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-bold">Candidate (USER)</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Access to resume builder, uploads, and job matches.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole('ADMIN')}
                    className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                      role === 'ADMIN'
                        ? 'bg-sky-50/80 border-sky-300 ring-2 ring-sky-100 text-[#0284c7]'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <Shield size={16} className="mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-bold">Admin (ADMIN)</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Full access to users directory, scrapers, and platform controls.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="space-y-1 pt-2 border-t border-slate-100">
                <label className="text-xs font-semibold text-slate-700 block flex items-center gap-1.5">
                  <Lock size={12} className="text-slate-400" />
                  <span>Reset Password (Optional)</span>
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Leave blank to keep existing password"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#0284C7] transition-all text-slate-900 placeholder:text-slate-400"
                />
                <p className="text-[11px] text-slate-400">
                  Only enter a value if you need to manually change this user&apos;s password.
                </p>
              </div>

              <div className="pt-3 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 bg-[#0284C7] hover:bg-[#0369a1] text-white text-xs font-bold rounded-xl flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  <span>{saving ? 'Saving Changes...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right Column: User's Resumes Overview */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileText size={16} className="text-[#0284C7]" />
                <span>User&apos;s Resumes</span>
              </h3>
              <span className="text-xs font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-lg">
                {userDetail.resumes.length}
              </span>
            </div>

            {userDetail.resumes.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 mx-auto">
                  <FileText size={18} />
                </div>
                <p className="text-xs font-semibold text-slate-700">No Resumes Created</p>
                <p className="text-[11px] text-slate-400">
                  This candidate has not uploaded or drafted any resumes yet.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                {userDetail.resumes.map((resume) => (
                  <div
                    key={resume.id}
                    className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 hover:border-sky-300 transition-all flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-bold text-xs text-slate-900 truncate group-hover:text-[#0284C7] transition-colors">
                        {resume.name || 'Untitled Resume'}
                      </p>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400">
                        <span className="capitalize bg-white px-2 py-0.5 rounded border border-slate-200 font-medium">
                          {resume.template}
                        </span>
                        <span>•</span>
                        <span>{formatDate(resume.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {resume.atsScore !== null ? (
                        <div className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-xs flex items-center gap-1">
                          <Award size={12} />
                          <span>{resume.atsScore}</span>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-medium bg-white px-2 py-1 rounded border border-slate-200">
                          Unscored
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete User Confirmation Modal */}
      {isDeleteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden text-left p-6 space-y-4">
            <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
              <Trash2 size={22} />
            </div>

            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Delete User Account?
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Are you sure you want to delete <span className="font-bold text-slate-800">{userDetail.fullName}</span> ({userDetail.email})? All associated resumes and analysis data will be permanently removed.
              </p>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsDeleteOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 shadow-sm"
              >
                {deleting && <Loader2 size={13} className="animate-spin" />}
                <span>Delete Account</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
