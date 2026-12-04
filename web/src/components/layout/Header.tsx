import React, { useState, useEffect, useRef } from 'react';
import { useApp, AppView, formatNotificationTime, AppNotification } from '@/context';
import { AuthenticatedAvatar } from '@/components/common';
import {
  Menu,
  Search,
  Bell,
  ChevronDown,
  LogOut,
  X,
  CheckCheck,
  Trash2,
  Info,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
} from 'lucide-react';

function notificationAccent(type: AppNotification['type']) {
  switch (type) {
    case 'success':
      return {
        Icon: CheckCircle2,
        bar: 'bg-emerald-500',
        icon: 'text-emerald-600',
        unread: 'bg-emerald-50/80 border-emerald-100',
      };
    case 'error':
      return {
        Icon: AlertCircle,
        bar: 'bg-rose-500',
        icon: 'text-rose-600',
        unread: 'bg-rose-50/70 border-rose-100',
      };
    case 'warning':
      return {
        Icon: AlertTriangle,
        bar: 'bg-amber-500',
        icon: 'text-amber-600',
        unread: 'bg-amber-50/80 border-amber-100',
      };
    default:
      return {
        Icon: Info,
        bar: 'bg-sky-500',
        icon: 'text-sky-600',
        unread: 'bg-sky-50/80 border-sky-100',
      };
  }
}

export const Header: React.FC = () => {
  const {
    currentView,
    navigateTo,
    toggleMobileNav,
    userProfile,
    logout,
    notifications,
    unreadNotificationCount,
    dismissNotification,
    markNotificationsRead,
    clearNotifications,
  } = useApp();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const notificationsRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Keep relative timestamps fresh while the panel may be open
  useEffect(() => {
    if (!showNotifications && unreadNotificationCount === 0) return;
    const tick = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(tick);
  }, [showNotifications, unreadNotificationCount]);

  // Close menus on outside click or Escape key
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setShowNotifications(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setShowUserMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowNotifications(false);
        setShowUserMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  interface BreadcrumbItem {
    label: string;
    view?: AppView;
  }

  // Dynamic breadcrumb hierarchy strictly matching active modules and sub-modules
  const getBreadcrumbs = (): BreadcrumbItem[] => {
    switch (currentView) {
      case 'dashboard':
        return [{ label: 'Home' }];
      case 'upload':
        return [
          { label: 'My Resumes', view: 'resumes' },
          { label: 'Create Resume' }
        ];
      case 'review':
        return [
          { label: 'My Resumes', view: 'resumes' },
          { label: 'Verification' }
        ];
      case 'templates':
        return [
          { label: 'My Resumes', view: 'resumes' },
          { label: 'Templates' }
        ];
      case 'builder':
        return [
          { label: 'My Resumes', view: 'resumes' },
          { label: 'Studio' }
        ];
      case 'ai-assistant':
        return [
          { label: 'My Resumes', view: 'resumes' },
          { label: 'AI Assistant' }
        ];
      case 'resumes':
        return [
          { label: 'Home', view: 'dashboard' },
          { label: 'My Resumes' }
        ];
      case 'recommendations':
        return [{ label: 'Matched Jobs' }];
      case 'ats-score':
        return [{ label: 'ATS Score' }];
      case 'linkedin-optimization':
      case 'linkedin-create':
        return [
          { label: 'LinkedIn Optimization', view: 'linkedin-create' },
          { label: 'Create LinkedIn' },
        ];
      case 'linkedin-evaluate':
        return [
          { label: 'LinkedIn Optimization', view: 'linkedin-create' },
          { label: 'Evaluate profile' },
        ];
      case 'settings':
        return [{ label: 'Account & Settings' }];
      case 'mockmate-ai':
        return [{ label: 'MockMate AI' }];
      case 'admin':
      case 'admin-home':
        return [
          { label: 'Admin', view: 'admin-home' },
          { label: 'Home' }
        ];
      case 'admin-users':
        return [
          { label: 'Admin', view: 'admin-home' },
          { label: 'Users' }
        ];
      case 'admin-jobs':
        return [
          { label: 'Admin', view: 'admin-home' },
          { label: 'Jobs' }
        ];
      case 'admin-templates':
        return [
          { label: 'Admin', view: 'admin-home' },
          { label: 'Templates' }
        ];
      case 'landing':
      default:
        return [{ label: 'Get Hired' }];
    }
  };

  const breadcrumbs = getBreadcrumbs();
  const effectiveUnreadCount = mounted ? unreadNotificationCount : 0;
  const unreadLabel =
    effectiveUnreadCount > 9 ? '9+' : String(effectiveUnreadCount);

  const openNotifications = () => {
    const willOpen = !showNotifications;
    setShowUserMenu(false);
    setShowNotifications(willOpen);
    // Side effects must not run inside a setState updater (triggers AppProvider update-during-render)
    if (willOpen) {
      setNow(Date.now());
      markNotificationsRead();
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] h-16 flex items-center justify-between px-4 sm:px-6 transition-all no-print">
      {/* 1. Navigation */}
      <div className="flex items-center gap-3 min-w-0 mr-4">
        <button
          onClick={toggleMobileNav}
          className="md:hidden p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 truncate">
          {breadcrumbs.map((item, index) => {
            const isLast = index === breadcrumbs.length - 1;
            if (isLast) {
              return (
                <span
                  key={index}
                  className="text-sm sm:text-base font-bold text-[#0F172A] tracking-tight truncate"
                >
                  {item.label}
                </span>
              );
            }
            return (
              <React.Fragment key={index}>
                {item.view ? (
                  <button
                    onClick={() => navigateTo(item.view!)}
                    className="text-xs sm:text-sm font-medium text-slate-400 hover:text-[#0284C7] transition-colors cursor-pointer shrink-0"
                  >
                    {item.label}
                  </button>
                ) : (
                  <span className="text-xs sm:text-sm font-medium text-slate-400 shrink-0">
                    {item.label}
                  </span>
                )}
                <span className="text-slate-300 text-xs shrink-0">/</span>
              </React.Fragment>
            );
          })}
        </nav>
      </div>

      {/* Right Controls: Search Bar, Notifications, Users Profile */}
      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        {/* 2. Search Bar */}
        <form
          onSubmit={e => {
            e.preventDefault();
            if (searchQuery.trim()) {
              navigateTo('resumes');
            }
          }}
          className="flex items-center relative w-48 sm:w-64 md:w-72 lg:w-80"
        >
          <Search size={15} className="absolute left-3 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search resumes, skills..."
            className="w-full pl-9 pr-9 py-1.5 text-xs bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-100 focus:border-[#0284c7] transition-all"
          />
          <kbd className="hidden sm:inline absolute right-2.5 px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-white border border-slate-200 rounded-md">
            ⌘K
          </kbd>
        </form>

        {/* 3. Notifications */}
        <div ref={notificationsRef} className="relative">
          <button
            onClick={openNotifications}
            className={`p-2 rounded-xl relative cursor-pointer transition-colors ${showNotifications ? 'bg-sky-50 text-[#0284c7]' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
              }`}
            aria-label={
              effectiveUnreadCount > 0
                ? `View notifications (${effectiveUnreadCount} unread)`
                : 'View notifications'
            }
          >
            <Bell size={18} />
            {effectiveUnreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold leading-4 text-center shadow-sm">
                {unreadLabel}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-[22rem] max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200/90 rounded-2xl shadow-xl z-50 overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-slate-100 bg-slate-50/60">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">Notifications</div>
                  <div className="text-[10px] text-slate-500">
                    {notifications.length === 0
                      ? 'Live updates from your session'
                      : unreadNotificationCount > 0
                        ? `${unreadNotificationCount} unread`
                        : `${notifications.length} recent`}
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  {notifications.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => markNotificationsRead()}
                        className="p-1.5 text-slate-400 hover:text-sky-700 hover:bg-sky-50 rounded-lg cursor-pointer transition-colors"
                        title="Mark all as read"
                      >
                        <CheckCheck size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => clearNotifications()}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                        title="Clear all"
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
                    aria-label="Close notifications"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              <div className="max-h-80 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-4 py-10 text-center">
                    <Bell size={22} className="mx-auto text-slate-300 mb-2" />
                    <p className="text-xs font-medium text-slate-600">No notifications yet</p>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                      Job matches, strong ATS scores, and LinkedIn score updates show up here.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {notifications.map((n) => {
                      const accent = notificationAccent(n.type);
                      const TypeIcon = accent.Icon;
                      return (
                        <li
                          key={n.id}
                          className={`relative flex gap-2.5 px-3 py-2.5 transition-colors ${
                            n.read
                              ? 'bg-white hover:bg-slate-50/80'
                              : `${accent.unread} hover:brightness-[0.99]`
                          }`}
                        >
                          <span className={`absolute left-0 top-0 bottom-0 w-0.5 ${accent.bar} ${n.read ? 'opacity-30' : 'opacity-100'}`} />
                          <div className={`mt-0.5 shrink-0 ${accent.icon}`}>
                            <TypeIcon size={15} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-xs font-semibold text-slate-900 leading-snug">
                                {n.title}
                              </div>
                              <button
                                type="button"
                                onClick={() => dismissNotification(n.id)}
                                className="text-slate-400 hover:text-slate-600 p-0.5 hover:bg-white/80 rounded shrink-0 cursor-pointer transition-colors"
                                aria-label="Dismiss notification"
                              >
                                <X size={12} />
                              </button>
                            </div>
                            <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                            <span className="text-[10px] text-slate-400 mt-1.5 block tabular-nums">
                              {formatNotificationTime(n.createdAt, now)}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 4. Users Profile */}
        <div ref={userMenuRef} className="relative">
          <button
            onClick={() => {
              setShowUserMenu(prev => !prev);
              setShowNotifications(false);
            }}
            className={`flex items-center gap-2 p-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${showUserMenu ? 'bg-slate-100 text-slate-900' : 'text-slate-800 hover:bg-slate-100'
              }`}
          >
            <div
              className="w-8 h-8 rounded-full bg-sky-100 border border-sky-200 flex items-center justify-center text-[#0284c7] font-bold text-xs shrink-0 overflow-hidden"
            >
              {mounted && userProfile.imageUrl ? (
                <AuthenticatedAvatar
                  src={userProfile.imageUrl}
                  className="w-full h-full object-cover"
                  fallback={
                    <>
                      {userProfile.firstName?.[0] || 'C'}
                      {userProfile.lastName?.[0] || 'U'}
                    </>
                  }
                />
              ) : (
                <>
                  {userProfile.firstName?.[0] || 'C'}
                  {userProfile.lastName?.[0] || 'U'}
                </>
              )}
            </div>
            <span className="hidden md:inline font-medium text-slate-700">
              {userProfile.firstName || 'Candidate'}
            </span>
            <ChevronDown size={14} className={`text-slate-400 transition-transform ${showUserMenu ? 'rotate-180' : ''}`} />
          </button>

          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-32 bg-white border border-slate-200/90 rounded-xl shadow-lg p-1 z-50 text-xs">
              <button
                onClick={() => {
                  logout();
                  setShowUserMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-rose-50 text-rose-600 rounded-lg font-semibold cursor-pointer transition-colors"
              >
                <LogOut size={14} />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
