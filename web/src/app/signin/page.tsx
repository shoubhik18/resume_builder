'use client';

import React from 'react';
import { AuthPage } from '@/components/auth/AuthPage';
import { ConfirmModal } from '@/components/common/ConfirmModal';

export default function SignInPage() {
  return (
    <div className="min-h-screen bg-[#FAFBFD]">
      <AuthPage initialMode="signin" />
      <ConfirmModal />
    </div>
  );
}
