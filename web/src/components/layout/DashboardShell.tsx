'use client';

import React from 'react';
import { useApp } from '@/context/AppContext';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { ConfirmModal } from '@/components/common/ConfirmModal';

interface DashboardShellProps {
  children: React.ReactNode;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({ children }) => {
  const { isSidebarCollapsed } = useApp();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col print:min-h-0 print:bg-white print:block">
      {/* Collapsible Sidebar */}
      <Sidebar />

      {/* Main Container adjusting for sidebar */}
      <div
        className={`flex-1 flex flex-col transition-[padding-left] duration-200 ease-in-out min-h-screen print:min-h-0 print:pl-0 print:block ${isSidebarCollapsed ? 'md:pl-[72px]' : 'md:pl-[260px]'
          }`}
      >
        <Header />

        <main className="flex-1 overflow-x-hidden print:overflow-visible print:block print:p-0">
          {children}
        </main>
      </div>

      <ConfirmModal />
    </div>
  );
};
