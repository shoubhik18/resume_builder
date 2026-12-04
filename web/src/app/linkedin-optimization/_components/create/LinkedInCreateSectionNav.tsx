'use client';

import React from 'react';
import {
  Sparkles,
  FileText,
  Award,
  Briefcase,
  FolderKanban,
  GraduationCap,
  LucideIcon,
} from 'lucide-react';
import type { CreateActiveSection } from '@/types/linkedin-create';

const OPTIMIZATION_SECTIONS: { id: CreateActiveSection; label: string; icon: LucideIcon }[] = [
  { id: 'headline', label: 'Headline Options', icon: Sparkles },
  { id: 'about', label: 'About / Summary', icon: FileText },
  { id: 'skills', label: 'Skills Matrix', icon: Award },
  { id: 'experience', label: 'Experience Bullets', icon: Briefcase },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'certifications', label: 'Certifications', icon: Award },
  { id: 'education', label: 'Education', icon: GraduationCap },
];

interface Props {
  activeSection: CreateActiveSection;
  onSelect: (section: CreateActiveSection) => void;
}

export function LinkedInCreateSectionNav({ activeSection, onSelect }: Props) {
  return (
    <aside className="md:col-span-4 lg:col-span-3 space-y-2 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs md:sticky md:top-24">
      <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
        Profile Sections
      </div>
      <nav className="space-y-1">
        {OPTIMIZATION_SECTIONS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelect(tab.id)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg font-medium text-xs sm:text-sm transition-all text-left cursor-pointer ${
                isActive
                  ? 'bg-[#0284C7] text-white shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-white' : 'text-slate-400'}`}
                />
                <span className="truncate">{tab.label}</span>
              </div>
              {isActive && <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}