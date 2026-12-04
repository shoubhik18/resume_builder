import React, { useState, useEffect } from 'react';
import { useApp, AppView } from '@/context';
import { hasStoredAtsScore } from '@/lib/ats/stored-score';
import { AuthenticatedAvatar, BrandLogo } from '../common';
import {
  LayoutDashboard,
  FileText,
  Briefcase,
  Linkedin,
  User,
  Users,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LogOut,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { isMockMateEnabled } from '@/lib/mockmate/config';

export const Sidebar: React.FC = () => {
  const {
    currentView,
    navigateTo,
    isSidebarCollapsed,
    toggleSidebar,
    isMobileNavOpen,
    closeMobileNav,
    userProfile,
    logout,
    activeResume,
    activeResumeId,
  } = useApp();
  const matchedJobsReady = hasStoredAtsScore(activeResume);

  const isAdminSection =
    userProfile.role === 'ADMIN' ||
    currentView === 'admin' ||
    currentView === 'admin-home' ||
    currentView === 'admin-users' ||
    currentView === 'admin-jobs' ||
    currentView === 'admin-templates';

  // Check if a view is a candidate resume-related view / sub-module page
  const isResumeView = (view: AppView) =>
    ['upload', 'resumes', 'builder', 'review'].includes(view);

  const isLinkedInView = (view: AppView) =>
    ['linkedin-optimization', 'linkedin-create', 'linkedin-evaluate'].includes(view);

  // State to expand/collapse the candidate "Resume" submodule accordion
  const [isResumeOpen, setIsResumeOpen] = useState(() => isResumeView(currentView));
  const [isLinkedInOpen, setIsLinkedInOpen] = useState(() => isLinkedInView(currentView));
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Auto-unhide submodules when on/switching to a candidate submodule page,
  // and auto-hide when navigating to any other module
  useEffect(() => {
    if (isResumeView(currentView)) {
      setIsResumeOpen(true);
    } else {
      setIsResumeOpen(false);
    }
  }, [currentView]);

  useEffect(() => {
    if (isLinkedInView(currentView)) {
      setIsLinkedInOpen(true);
    } else {
      setIsLinkedInOpen(false);
    }
  }, [currentView]);

  const resumeSubItems = [
    { id: 'upload' as AppView, label: 'Create Resume' },
    { id: 'resumes' as AppView, label: 'All resumes' },
  ];

  const linkedInSubItems = [
    { id: 'linkedin-create' as AppView, label: 'Create LinkedIn' },
    { id: 'linkedin-evaluate' as AppView, label: 'Evaluate profile' },
  ];

  const handleNavClick = (view: AppView) => {
    if (isResumeView(view)) {
      setIsResumeOpen(true);
      setIsLinkedInOpen(false);
    } else if (isLinkedInView(view)) {
      setIsLinkedInOpen(true);
      setIsResumeOpen(false);
    } else {
      setIsResumeOpen(false);
      setIsLinkedInOpen(false);
    }
    navigateTo(view);
    closeMobileNav();
  };

  const isResumeActive = isResumeView(currentView);
  const isLinkedInActive = isLinkedInView(currentView);

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between bg-white border-r border-[#E2E8F0] select-none">
      {/* Brand & Logo Header */}
      <div>
        <div className="flex items-center justify-between h-16 px-4 border-b border-[#E2E8F0]">
          <button
            onClick={() => handleNavClick(isAdminSection ? 'admin-home' : 'dashboard')}
            className="flex items-center text-left focus:outline-none group cursor-pointer"
          >
            <BrandLogo size="sm" showText={!isSidebarCollapsed} withBadge={false} />
          </button>

          {/* Mobile close button */}
          <button
            onClick={closeMobileNav}
            className="md:hidden p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation List */}
        <div className="p-3 overflow-y-auto max-h-[calc(100vh-140px)]">
          <nav className="space-y-1">
            {isAdminSection ? (
              /* ================= ADMIN SIDE DASHBOARD MODULES ================= */
              <>
                {/* 1. Admin Home */}
                <button
                  onClick={() => handleNavClick('admin-home')}
                  title={isSidebarCollapsed ? 'Home' : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative cursor-pointer ${currentView === 'admin-home' || currentView === 'admin'
                      ? 'bg-[#0284C7] text-white shadow-xs shadow-sky-500/20'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                >
                  <LayoutDashboard
                    size={18}
                    className={`shrink-0 transition-colors ${currentView === 'admin-home' || currentView === 'admin'
                        ? 'text-white'
                        : 'text-slate-400 group-hover:text-slate-700'
                      }`}
                  />
                  {!isSidebarCollapsed && (
                    <span className="truncate flex-1 text-left">Home</span>
                  )}
                </button>

                {/* 2. Admin Users */}
                <button
                  onClick={() => handleNavClick('admin-users')}
                  title={isSidebarCollapsed ? 'Users' : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative cursor-pointer ${currentView === 'admin-users'
                      ? 'bg-[#0284C7] text-white shadow-xs shadow-sky-500/20'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                >
                  <Users
                    size={18}
                    className={`shrink-0 transition-colors ${currentView === 'admin-users'
                        ? 'text-white'
                        : 'text-slate-400 group-hover:text-slate-700'
                      }`}
                  />
                  {!isSidebarCollapsed && (
                    <span className="truncate flex-1 text-left">Users</span>
                  )}
                </button>
              </>
            ) : (
              /* ================= CANDIDATE DASHBOARD MODULES ================= */
              <>
                {/* 1. Home */}
                {(() => {
                  const isHomeActive = currentView === 'dashboard';
                  return (
                    <button
                      onClick={() => handleNavClick('dashboard')}
                      title={isSidebarCollapsed ? 'Home' : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative cursor-pointer ${isHomeActive
                          ? 'bg-[#0284C7] text-white shadow-xs shadow-sky-500/20'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                    >
                      <LayoutDashboard
                        size={18}
                        className={`shrink-0 transition-colors ${isHomeActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'
                          }`}
                      />
                      {!isSidebarCollapsed && (
                        <span className="truncate flex-1 text-left">Home</span>
                      )}
                    </button>
                  );
                })()}

                {/* 2. Resume (Expandable Parent Accordion) */}
                <div className="space-y-1">
                  <button
                    onClick={() => {
                      if (isSidebarCollapsed) {
                        toggleSidebar();
                        setIsResumeOpen(true);
                      } else {
                        setIsResumeOpen(prev => !prev);
                      }
                    }}
                    title={isSidebarCollapsed ? 'Resume' : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative cursor-pointer ${isResumeActive && !isResumeOpen
                        ? 'bg-[#0284C7] text-white shadow-xs shadow-sky-500/20'
                        : isResumeActive
                          ? 'bg-sky-50/70 text-[#0284C7] font-semibold'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                  >
                    <FileText
                      size={18}
                      className={`shrink-0 transition-colors ${isResumeActive && !isResumeOpen
                          ? 'text-white'
                          : isResumeActive
                            ? 'text-[#0284C7]'
                            : 'text-slate-400 group-hover:text-slate-700'
                        }`}
                    />
                    {!isSidebarCollapsed && (
                      <>
                        <span className="truncate flex-1 text-left">Resume</span>
                        <ChevronDown
                          size={16}
                          className={`shrink-0 text-slate-400 transition-transform duration-200 ${isResumeOpen ? 'rotate-180 text-slate-600' : ''
                            }`}
                        />
                      </>
                    )}
                  </button>

                  {/* Submodules: Smooth curved tree branches that terminate at the second module */}
                  {isResumeOpen && !isSidebarCollapsed && (
                    <div className="relative ml-[21px] pl-3.5 my-1 space-y-1 py-0.5">
                      {resumeSubItems.map((subItem, index) => {
                        const isLast = index === resumeSubItems.length - 1;
                        const isSubActive =
                          currentView === subItem.id ||
                          (subItem.id === 'upload' && currentView === 'review');

                        return (
                          <div key={subItem.id} className="relative flex items-center group">
                            {/* Continuing vertical line to next item (only for non-last items) */}
                            {!isLast && (
                              <span className="absolute -left-[14px] top-1/2 -bottom-1 w-[1.5px] bg-slate-200 pointer-events-none" />
                            )}

                            {/* Smooth curved branch from vertical trunk into horizontal connector */}
                            <span
                              className={`absolute -left-[14px] top-0 h-1/2 w-3.5 border-l-[1.5px] border-b-[1.5px] rounded-bl-[8px] transition-colors pointer-events-none ${isSubActive
                                  ? 'border-[#0284C7]'
                                  : 'border-slate-200 group-hover:border-slate-300'
                                }`}
                            />

                            <button
                              onClick={() => handleNavClick(subItem.id)}
                              className={`w-full flex items-center px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer text-left ${isSubActive
                                  ? 'bg-sky-50 text-[#0284C7] font-semibold'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                }`}
                            >
                              <span className="truncate">{subItem.label}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 3. AI Assistant */}
                {(() => {
                  const isAssistantActive = currentView === 'ai-assistant';
                  return (
                    <button
                      onClick={() => {
                        setIsResumeOpen(false);
                        setIsLinkedInOpen(false);
                        navigateTo('ai-assistant');
                        closeMobileNav();
                      }}
                      title={isSidebarCollapsed ? 'AI Assistant' : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative cursor-pointer ${isAssistantActive
                          ? 'bg-[#0284C7] text-white shadow-xs shadow-sky-500/20'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                    >
                      <Sparkles
                        size={18}
                        className={`shrink-0 transition-colors ${isAssistantActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'}`}
                      />
                      {!isSidebarCollapsed && (
                        <span className="truncate flex-1 text-left">AI Assistant</span>
                      )}
                    </button>
                  );
                })()}

                {isMockMateEnabled() && (() => {
                  const isMockMateActive = currentView === 'mockmate-ai';
                  return (
                    <button
                      onClick={() => handleNavClick('mockmate-ai')}
                      title={isSidebarCollapsed ? 'MockMate AI' : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative cursor-pointer ${isMockMateActive
                          ? 'bg-[#0284C7] text-white shadow-xs shadow-sky-500/20'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                    >
                      <Video
                        size={18}
                        className={`shrink-0 transition-colors ${isMockMateActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'}`}
                      />
                      {!isSidebarCollapsed && (
                        <span className="truncate flex-1 text-left">MockMate AI</span>
                      )}
                    </button>
                  );
                })()}

                {/* Matched Jobs */}
                {(() => {
                  const isMatchedJobActive = currentView === 'recommendations';
                  return (
                    <button
                      onClick={() => handleNavClick('recommendations')}
                      title={isSidebarCollapsed ? 'Matched Jobs' : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative cursor-pointer ${isMatchedJobActive
                          ? 'bg-[#0284C7] text-white shadow-xs shadow-sky-500/20'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                    >
                      <Briefcase
                        size={18}
                        className={`shrink-0 transition-colors ${isMatchedJobActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'
                          }`}
                      />
                      {!isSidebarCollapsed && (
                        <span className="truncate flex-1 text-left">Matched Jobs</span>
                      )}
                    </button>
                  );
                })()}



                {/* 4. LinkedIn Optimization (expandable, same pattern as Resume) */}
                <div className="space-y-1">
                  <button
                    onClick={() => {
                      if (isSidebarCollapsed) {
                        toggleSidebar();
                        setIsLinkedInOpen(true);
                      } else {
                        setIsLinkedInOpen((prev) => !prev);
                      }
                    }}
                    title={isSidebarCollapsed ? 'LinkedIn Optimization' : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative cursor-pointer ${isLinkedInActive && !isLinkedInOpen
                        ? 'bg-[#0284C7] text-white shadow-xs shadow-sky-500/20'
                        : isLinkedInActive
                          ? 'bg-sky-50/70 text-[#0284C7] font-semibold'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                  >
                    <Linkedin
                      size={18}
                      className={`shrink-0 transition-colors ${isLinkedInActive && !isLinkedInOpen
                          ? 'text-white'
                          : isLinkedInActive
                            ? 'text-[#0284C7]'
                            : 'text-slate-400 group-hover:text-slate-700'
                        }`}
                    />
                    {!isSidebarCollapsed && (
                      <>
                        <span className="truncate flex-1 text-left">LinkedIn Optimization</span>
                        <ChevronDown
                          size={16}
                          className={`shrink-0 text-slate-400 transition-transform duration-200 ${isLinkedInOpen ? 'rotate-180 text-slate-600' : ''
                            }`}
                        />
                      </>
                    )}
                  </button>

                  {isLinkedInOpen && !isSidebarCollapsed && (
                    <div className="relative ml-[21px] pl-3.5 my-1 space-y-1 py-0.5">
                      {linkedInSubItems.map((subItem, index) => {
                        const isLast = index === linkedInSubItems.length - 1;
                        const isSubActive = currentView === subItem.id;

                        return (
                          <div key={subItem.id} className="relative flex items-center group">
                            {!isLast && (
                              <span className="absolute -left-[14px] top-1/2 -bottom-1 w-[1.5px] bg-slate-200 pointer-events-none" />
                            )}
                            <span
                              className={`absolute -left-[14px] top-0 h-1/2 w-3.5 border-l-[1.5px] border-b-[1.5px] rounded-bl-[8px] transition-colors pointer-events-none ${isSubActive
                                  ? 'border-[#0284C7]'
                                  : 'border-slate-200 group-hover:border-slate-300'
                                }`}
                            />
                            <button
                              onClick={() => handleNavClick(subItem.id)}
                              className={`w-full flex items-center px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer text-left ${isSubActive
                                  ? 'bg-sky-50 text-[#0284C7] font-semibold'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                }`}
                            >
                              <span className="truncate">{subItem.label}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 5. Account & Settings */}
                {(() => {
                  const isSettingsActive = currentView === 'settings';
                  return (
                    <button
                      onClick={() => handleNavClick('settings')}
                      title={isSidebarCollapsed ? 'Account & Settings' : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative cursor-pointer ${isSettingsActive
                          ? 'bg-[#0284C7] text-white shadow-xs shadow-sky-500/20'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                    >
                      <User
                        size={18}
                        className={`shrink-0 transition-colors ${isSettingsActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'
                          }`}
                      />
                      {!isSidebarCollapsed && (
                        <span className="truncate flex-1 text-left">Account & Settings</span>
                      )}
                    </button>
                  );
                })()}
              </>
            )}
          </nav>
        </div>
      </div>

      {/* Sidebar Footer: Authenticated User & Sign Out */}
      <div className="p-3 border-t border-[#E2E8F0] bg-slate-50/60">
        {!isSidebarCollapsed ? (
          <div className="space-y-2.5">
            {/* Authenticated User Card */}
            <div className="p-2.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-full bg-sky-100 border border-sky-200 text-[#0284C7] font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden"
                >
                  {mounted && userProfile.imageUrl ? (
                    <AuthenticatedAvatar
                      src={userProfile.imageUrl}
                      className="w-full h-full object-cover rounded-full"
                      fallback={
                        <span>{userProfile.firstName?.[0] || (userProfile.role === 'ADMIN' ? 'A' : 'C')}</span>
                      }
                    />
                  ) : (
                    userProfile.firstName?.[0] || (userProfile.role === 'ADMIN' ? 'A' : 'C')
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-slate-800 truncate">
                    {userProfile.firstName ? `${userProfile.firstName} ${userProfile.lastName || ''}`.trim() : (userProfile.role === 'ADMIN' ? 'Administrator' : 'Candidate')}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {userProfile.email || 'Signed In'}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Bar: Sign Out + Collapse */}
            <div className="flex items-center justify-between pt-0.5">
              <button
                onClick={() => logout()}
                className="inline-flex items-center gap-1.5 py-1.5 px-3 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200/60 rounded-lg transition-colors cursor-pointer"
                title="Sign out of your account"
              >
                <LogOut size={13} />
                <span>Sign Out</span>
              </button>

              <button
                onClick={toggleSidebar}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                title="Collapse sidebar"
              >
                <ChevronLeft size={16} />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div
              title={userProfile.firstName ? `${userProfile.firstName} ${userProfile.lastName || ''}`.trim() : (userProfile.role === 'ADMIN' ? 'Administrator' : 'Candidate')}
              className="w-8 h-8 rounded-full bg-sky-100 border border-sky-200 text-[#0284C7] font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden cursor-pointer hover:ring-2 hover:ring-sky-200 transition-all"
              onClick={() => handleNavClick('settings')}
            >
              {mounted && userProfile.imageUrl ? (
                <AuthenticatedAvatar
                  src={userProfile.imageUrl}
                  className="w-full h-full object-cover rounded-full"
                  fallback={
                    <span>{userProfile.firstName?.[0] || (userProfile.role === 'ADMIN' ? 'A' : 'C')}</span>
                  }
                />
              ) : (
                userProfile.firstName?.[0] || (userProfile.role === 'ADMIN' ? 'A' : 'C')
              )}
            </div>
            <button
              onClick={() => logout()}
              title="Sign Out"
              className="p-2 text-rose-500 hover:text-rose-700 rounded-lg hover:bg-rose-50 cursor-pointer"
            >
              <LogOut size={16} />
            </button>
            <button
              onClick={toggleSidebar}
              title="Expand Sidebar"
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        style={{ width: isSidebarCollapsed ? '72px' : '260px' }}
        className="hidden md:block fixed left-0 top-0 bottom-0 z-30 transition-[width] duration-200 ease-in-out shadow-xs no-print"
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {isMobileNavOpen && (
        <div
          onClick={closeMobileNav}
          className="md:hidden fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40 no-print"
        />
      )}

      {/* Mobile Drawer */}
      <div
        className={`md:hidden fixed inset-y-0 left-0 w-72 z-50 transform transition-transform duration-200 ease-in-out no-print ${isMobileNavOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
      >
        {sidebarContent}
      </div>
    </>
  );
};
