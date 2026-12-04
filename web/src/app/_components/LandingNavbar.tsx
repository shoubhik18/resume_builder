import React, { useState, useEffect } from 'react';
import { useApp } from '@/context';
import { Menu, X, ChevronRight } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';

interface NavLink {
  label: string;
  href: string;
  badge?: string;
}

const NAV_LINKS: NavLink[] = [
  { label: 'Platform', href: '#platform' },
  { label: 'Students', href: '#students' },
  { label: 'Colleges', href: '#colleges' },
  { label: 'Resources', href: '#resources' },
  { label: 'Plans', href: '#plans' },
];

export const LandingNavbar: React.FC = () => {
  const { navigateTo } = useApp();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('');

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 12) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleLinkClick = (href: string) => {
    setActiveSection(href);
    setMobileMenuOpen(false);
    const targetElement = document.querySelector(href);
    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSignIn = () => {
    setMobileMenuOpen(false);
    navigateTo('signin');
  };

  const handleGetStarted = () => {
    setMobileMenuOpen(false);
    navigateTo('signup');
  };

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-all duration-200 ${
        isScrolled
          ? 'bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs'
          : 'bg-white/90 backdrop-blur-xs border-b border-slate-100'
      }`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          {/* Left: Brand Logo & Title */}
          <div className="flex items-center">
            <button
              onClick={() => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
                setActiveSection('');
              }}
              className="group text-left cursor-pointer focus:outline-none"
              aria-label="Get Hired Home"
            >
              <BrandLogo size="md" />
            </button>
          </div>

          {/* Center: Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-8 lg:gap-10">
            {NAV_LINKS.map(link => {
              const isActive = activeSection === link.href;
              return (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={e => {
                    e.preventDefault();
                    handleLinkClick(link.href);
                  }}
                  className={`text-[15px] font-medium transition-colors duration-150 relative py-1 cursor-pointer ${
                    isActive
                      ? 'text-[#0284C7] font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {link.label}
                  {link.badge && (
                    <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-semibold uppercase bg-sky-50 text-[#0284C7] rounded-full border border-sky-100">
                      {link.badge}
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0284C7] rounded-full" />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Right: Auth Action Buttons */}
          <div className="hidden md:flex items-center gap-4">
            <button
              onClick={handleSignIn}
              className="text-[15px] font-semibold text-slate-700 hover:text-slate-950 px-3.5 py-2 rounded-xl hover:bg-slate-100/70 transition-colors cursor-pointer"
            >
              Sign in
            </button>

            <button
              onClick={handleGetStarted}
              className="px-5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] text-white text-[15px] font-semibold shadow-xs shadow-sky-500/20 hover:shadow-md hover:shadow-sky-500/30 transition-all duration-150 cursor-pointer flex items-center gap-1.5"
            >
              <span>Get started</span>
            </button>
          </div>

          {/* Mobile Right Controls: Quick Get Started + Hamburger Toggle */}
          <div className="flex md:hidden items-center gap-2">
            <button
              onClick={handleGetStarted}
              className="px-3.5 py-1.5 rounded-lg bg-[#0284C7] text-white text-xs font-semibold shadow-xs hover:bg-[#0369A1] transition-colors"
            >
              Get started
            </button>

            <button
              onClick={() => setMobileMenuOpen(prev => !prev)}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors focus:outline-none cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close Menu' : 'Open Menu'}
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer / Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-100 bg-white/98 backdrop-blur-md px-4 pt-3 pb-6 space-y-3 shadow-lg animate-in slide-in-from-top duration-200">
          <nav className="flex flex-col space-y-1">
            {NAV_LINKS.map(link => (
              <a
                key={link.label}
                href={link.href}
                onClick={e => {
                  e.preventDefault();
                  handleLinkClick(link.href);
                }}
                className="flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 hover:text-[#0284C7] hover:bg-sky-50/60 transition-colors"
              >
                <span>{link.label}</span>
                <ChevronRight size={16} className="text-slate-400" />
              </a>
            ))}
          </nav>

          <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
            <button
              onClick={handleSignIn}
              className="w-full py-2.5 text-center text-sm font-semibold text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              Sign in to Dashboard
            </button>

            <button
              onClick={handleGetStarted}
              className="w-full py-2.5 text-center text-sm font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              Get started for Free
            </button>
          </div>
        </div>
      )}
    </header>
  );
};

