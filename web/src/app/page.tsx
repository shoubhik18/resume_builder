'use client';

import React from 'react';
import { LandingNavbar } from './_components/LandingNavbar';
import { LandingPage } from './_components/LandingPage';
import { ConfirmModal } from '@/components/common/ConfirmModal';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <LandingNavbar />
      <main>
        <LandingPage />
      </main>
      <ConfirmModal />
    </div>
  );
}
