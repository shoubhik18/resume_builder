'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '@/context';
import { apiChangePassword, apiUpdateProfile, apiForgotPassword, apiUploadProfileAvatar, apiDeleteProfileAvatar, isProtectedAvatarUrl } from '@/lib/api';
import { AuthenticatedAvatar } from '@/components/common';
import {
  Save,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  KeyRound,
  Camera,
  Trash2,
  Mail,
  X
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const { userProfile, setUserProfile, addNotification } = useApp();

  // Profile Identity state
  const [firstName, setFirstName] = useState(userProfile.firstName || '');
  const [lastName, setLastName] = useState(userProfile.lastName || '');
  const [email, setEmail] = useState(userProfile.email || '');

  // Profile Picture state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [profileImage, setProfileImage] = useState<string | null>(userProfile.imageUrl || null);
  const [avatarCacheBust, setAvatarCacheBust] = useState(0);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Forgot Password Modal State
  const [showForgotPasswordModal, setShowForgotPasswordModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotStatus, setForgotStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Sync state whenever userProfile changes from context/backend hydration
  useEffect(() => {
    if (userProfile.firstName) setFirstName(userProfile.firstName);
    if (userProfile.lastName) setLastName(userProfile.lastName);
    if (userProfile.email) setEmail(userProfile.email);
    if (userProfile.imageUrl !== undefined) setProfileImage(userProfile.imageUrl);
  }, [userProfile.firstName, userProfile.lastName, userProfile.email, userProfile.imageUrl]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      addNotification('Invalid File', 'Please select a valid image file (JPG, PNG, or WEBP).', 'error');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      addNotification('File Too Large', 'Please upload an image smaller than 5 MB.', 'error');
      return;
    }

    setIsUploadingImage(true);
    // Optimistic preview for immediate UI responsiveness
    const previewUrl = URL.createObjectURL(file);
    setProfileImage(previewUrl);

    try {
      const res = await apiUploadProfileAvatar(file);
      const newImageUrl = res.imageUrl || res.user?.imageUrl;
      if (newImageUrl) {
        URL.revokeObjectURL(previewUrl);
        const displayUrl = `${newImageUrl.split('?')[0]}?t=${Date.now()}`;
        setProfileImage(displayUrl);
        setAvatarCacheBust(Date.now());
        const updatedProfile = {
          ...userProfile,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim() || userProfile.email,
          imageUrl: displayUrl,
        };
        setUserProfile(updatedProfile);
        addNotification('Profile Photo Saved', 'Your profile picture has been saved and updated across your workspace.', 'success');
      } else {
        throw new Error(res.error || 'Failed to upload photo to server');
      }
    } catch (err: any) {
      URL.revokeObjectURL(previewUrl);
      setProfileImage(userProfile.imageUrl || null);
      addNotification(
        'Upload Failed',
        err?.message || 'Could not upload image. Sign in again if your session expired.',
        'error'
      );
    } finally {
      setIsUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveImage = async () => {
    setProfileImage(null);
    const updatedProfile = {
      ...userProfile,
      imageUrl: null,
    };
    setUserProfile(updatedProfile);

    try {
      await apiDeleteProfileAvatar();
      await apiUpdateProfile({
        imageUrl: null,
      });
    } catch { }

    addNotification('Profile Photo Removed', 'Your profile picture has been reset to default initials.', 'info');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSaveProfile = async () => {
    setIsSavingProfile(true);
    const updatedProfile = {
      ...userProfile,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim() || userProfile.email,
      imageUrl: profileImage?.startsWith('blob:') ? userProfile.imageUrl : profileImage,
    };
    setUserProfile(updatedProfile);

    try {
      const payload: { fullName: string; imageUrl?: string | null } = {
        fullName: `${firstName} ${lastName}`.trim(),
      };
      if (
        profileImage &&
        !profileImage.startsWith('blob:') &&
        !profileImage.startsWith('data:') &&
        !isProtectedAvatarUrl(profileImage)
      ) {
        payload.imageUrl = profileImage;
      }
      await apiUpdateProfile(payload);
    } catch { }

    setIsSavingProfile(false);
    addNotification('Profile Updated', 'Saved profile metadata changes.', 'success');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);

    if (!currentPassword) {
      setPasswordStatus({ type: 'error', message: 'Current password is required.' });
      return;
    }

    if (!newPassword) {
      setPasswordStatus({ type: 'error', message: 'New password is required.' });
      return;
    }

    if (newPassword.length < 8) {
      setPasswordStatus({ type: 'error', message: 'New password must be at least 8 characters.' });
      return;
    }

    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPasswordStatus({
        type: 'error',
        message: 'New password must contain uppercase, lowercase, and numeric characters.',
      });
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordStatus({ type: 'error', message: 'New passwords do not match.' });
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await apiChangePassword(currentPassword, newPassword, confirmNewPassword);
      if (!res.success) {
        setPasswordStatus({ type: 'error', message: res.error || 'Failed to update password.' });
        addNotification('Password Change Failed', res.error || 'Please verify your current password.', 'error');
      } else {
        setPasswordStatus({ type: 'success', message: 'Your password has been changed successfully!' });
        addNotification('Password Updated', 'Your account password has been updated successfully.', 'success');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
      }
    } catch (err: any) {
      setPasswordStatus({ type: 'error', message: err?.message || 'An error occurred while updating password.' });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotStatus(null);

    const targetEmail = forgotEmail.trim();
    if (!targetEmail) {
      setForgotStatus({ type: 'error', message: 'Please enter your Gmail or email address.' });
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

  return (
    <div className="max-w-[960px] mx-auto p-4 sm:p-6 lg:p-8 space-y-8 animate-in fade-in duration-150 pb-20">
      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
          Account & Preferences
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Manage your candidate identity, profile photo, security credentials, and workspace account session.
        </p>
      </div>

      {/* 1. Candidate Profile Details */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
        <h3 className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
          Candidate Identity
        </h3>

        {/* Profile Picture Upload Section */}
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 p-4 bg-slate-50/70 rounded-xl border border-slate-200/80">
          <div className="relative group shrink-0">
            <div className="w-20 h-20 rounded-full bg-sky-100 border-2 border-sky-200 flex items-center justify-center text-[#0284C7] font-extrabold text-2xl shadow-xs overflow-hidden">
              {profileImage?.startsWith('blob:') ? (
                <img src={profileImage} alt="Profile" className="w-full h-full object-cover rounded-full" />
              ) : profileImage ? (
                <AuthenticatedAvatar
                  src={profileImage}
                  alt="Profile"
                  className="w-full h-full object-cover rounded-full"
                  cacheBustKey={avatarCacheBust || undefined}
                  fallback={
                    <span>
                      {firstName?.[0] || 'C'}
                      {lastName?.[0] || 'U'}
                    </span>
                  }
                />
              ) : (
                <span>
                  {firstName?.[0] || 'C'}
                  {lastName?.[0] || 'U'}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-full flex items-center justify-center text-white cursor-pointer"
              title="Change profile picture"
            >
              <Camera size={20} />
            </button>
          </div>

          <div className="flex-1 text-center sm:text-left space-y-2">
            <div>
              <div className="text-xs font-bold text-slate-800">Profile Photo</div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Upload a picture of yourself. This will appear on your top navigation and sidebar.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingImage}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
              >
                {isUploadingImage ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Uploading...</span>
                  </>
                ) : (
                  <>
                    <Camera size={13} className="text-[#0284C7]" />
                    <span>Upload New Photo</span>
                  </>
                )}
              </button>

              {profileImage && (
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  disabled={isUploadingImage}
                  className="px-3 py-1.5 bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              )}
            </div>
            <div className="text-[10px] text-slate-400">
              Recommended: Square JPG, PNG, or WEBP. Max size 5 MB.
            </div>
          </div>
        </div>

        {/* Name and Email Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">First Name</label>
            <input
              type="text"
              value={firstName}
              onChange={e => setFirstName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0284C7]"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Last Name</label>
            <input
              type="text"
              value={lastName}
              onChange={e => setLastName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0284C7]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0284C7]"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
          <button
            type="button"
            onClick={handleSaveProfile}
            disabled={isSavingProfile}
            className="px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
          >
            {isSavingProfile ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save size={14} />
                <span>Save Profile</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2. Security & Change Password Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <KeyRound size={16} className="text-[#0284C7]" />
            <span>Change Password</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Update your account password to keep your account secure.
          </p>
        </div>

        {/* Status Feedback Banner */}
        {passwordStatus && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${passwordStatus.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
          >
            {passwordStatus.type === 'success' ? (
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 font-medium leading-relaxed">{passwordStatus.message}</div>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* Current Password */}
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Current Password
              </label>
              <div className="relative">
                <input
                  type={showCurrentPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                  autoComplete="current-password"
                  className="w-full pl-3 pr-10 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0284C7]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword(prev => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                >
                  {showCurrentPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* New Password */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                New Password
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  className="w-full pl-3 pr-10 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0284C7]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(prev => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                >
                  {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* Confirm New Password */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={e => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  autoComplete="new-password"
                  className="w-full pl-3 pr-10 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0284C7]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(prev => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  aria-label={showConfirmPassword ? 'Hide confirmed password' : 'Show confirmed password'}
                >
                  {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setForgotEmail(userProfile.email || '');
                setForgotStatus(null);
                setShowForgotPasswordModal(true);
              }}
              className="text-xs font-medium text-[#0284C7] hover:text-[#0369A1] hover:underline cursor-pointer"
            >
              Forgot your current password?
            </button>

            <button
              type="submit"
              disabled={isChangingPassword || !currentPassword || !newPassword || !confirmNewPassword}
              className="px-5 py-2 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            >
              {isChangingPassword ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Updating Password...</span>
                </>
              ) : (
                <>
                  <Lock size={14} />
                  <span>Update Password</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Forgot Password Popup Modal */}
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
                  <p className="text-[11px] text-slate-500">We will send a reset link to your email</p>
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
                className={`mb-4 p-3 rounded-xl border text-xs flex items-start gap-2.5 ${forgotStatus.type === 'success'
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
                  Please check your Gmail inbox (and your Spam / Junk folders) for an email from <strong>Get Hired Support</strong> with the reset button.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotPasswordModal(false);
                    setForgotStatus(null);
                  }}
                  className="w-full py-2.5 px-4 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs"
                >
                  Close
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
    </div>
  );
};
