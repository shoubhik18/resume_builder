'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, Check, ChevronDown, Type, X } from 'lucide-react';

export interface FontOption {
  name: string;
  category: 'Sans-Serif' | 'Serif' | 'Monospace';
  isPopular?: boolean;
}

export const POPULAR_FONTS: FontOption[] = [
  // Sans-Serif (Modern, Clean, ATS-friendly)
  { name: 'Plus Jakarta Sans', category: 'Sans-Serif', isPopular: true },
  { name: 'Inter', category: 'Sans-Serif', isPopular: true },
  { name: 'Roboto', category: 'Sans-Serif', isPopular: true },
  { name: 'Lato', category: 'Sans-Serif', isPopular: true },
  { name: 'Montserrat', category: 'Sans-Serif', isPopular: true },
  { name: 'Open Sans', category: 'Sans-Serif', isPopular: true },
  { name: 'Poppins', category: 'Sans-Serif', isPopular: true },
  { name: 'Outfit', category: 'Sans-Serif', isPopular: true },
  { name: 'DM Sans', category: 'Sans-Serif', isPopular: true },
  { name: 'Raleway', category: 'Sans-Serif' },
  { name: 'Nunito', category: 'Sans-Serif' },
  { name: 'Work Sans', category: 'Sans-Serif' },
  { name: 'Fira Sans', category: 'Sans-Serif' },
  { name: 'Source Sans 3', category: 'Sans-Serif' },
  { name: 'Arial', category: 'Sans-Serif' },
  { name: 'Helvetica', category: 'Sans-Serif' },
  { name: 'Trebuchet MS', category: 'Sans-Serif' },

  // Serif (Classic, Executive, Academic)
  { name: 'Merriweather', category: 'Serif', isPopular: true },
  { name: 'Playfair Display', category: 'Serif', isPopular: true },
  { name: 'Lora', category: 'Serif', isPopular: true },
  { name: 'Libre Baskerville', category: 'Serif', isPopular: true },
  { name: 'PT Serif', category: 'Serif' },
  { name: 'Bitter', category: 'Serif' },
  { name: 'Crimson Text', category: 'Serif' },
  { name: 'Georgia', category: 'Serif' },
  { name: 'Garamond', category: 'Serif' },
  { name: 'Times New Roman', category: 'Serif' },

  // Monospace (Tech, Engineering, Code)
  { name: 'JetBrains Mono', category: 'Monospace', isPopular: true },
  { name: 'Fira Code', category: 'Monospace', isPopular: true },
  { name: 'Roboto Mono', category: 'Monospace' },
  { name: 'Source Code Pro', category: 'Monospace' },
  { name: 'Courier New', category: 'Monospace' }
];

interface FontPickerProps {
  value: string;
  onChange: (fontName: string) => void;
}

type CategoryFilter = 'All' | 'Sans-Serif' | 'Serif' | 'Monospace';

export const FontPicker: React.FC<FontPickerProps> = ({ value, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const containerRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const filteredFonts = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    return POPULAR_FONTS.filter(font => {
      const matchesSearch =
        font.name.toLowerCase().includes(query) ||
        font.category.toLowerCase().includes(query);
      const matchesCategory =
        categoryFilter === 'All' || font.category === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [searchQuery, categoryFilter]);

  const currentFont = useMemo(() => {
    return POPULAR_FONTS.find(f => f.name.toLowerCase() === value?.toLowerCase()) || {
      name: value || 'Plus Jakarta Sans',
      category: 'Sans-Serif' as const
    };
  }, [value]);

  return (
    <div className="relative w-full" ref={containerRef}>
      {/* Current Font Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="w-full flex items-center justify-between px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left transition-colors cursor-pointer group"
        aria-expanded={isOpen}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Type size={16} className="text-indigo-600 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-800 truncate" style={{ fontFamily: currentFont.name }}>
              {currentFont.name}
            </div>
            <div className="text-[10px] text-slate-400">
              {currentFont.category}
            </div>
          </div>
        </div>
        <ChevronDown
          size={14}
          className={`text-slate-400 transition-transform duration-200 shrink-0 ${
            isOpen ? 'rotate-180 text-indigo-600' : 'group-hover:text-slate-600'
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1.5 z-50 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Search Box */}
          <div className="p-2.5 border-b border-slate-100 bg-slate-50/50">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search font by name..."
                autoFocus
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1 mt-2 overflow-x-auto scrollbar-none pb-0.5">
              {(['All', 'Sans-Serif', 'Serif', 'Monospace'] as CategoryFilter[]).map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`text-[10px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {cat === 'Sans-Serif' ? 'Sans' : cat}
                </button>
              ))}
            </div>
          </div>

          {/* Fonts List */}
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-50 p-1">
            {filteredFonts.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                No fonts matching &quot;{searchQuery}&quot;
              </div>
            ) : (
              filteredFonts.map(font => {
                const isSelected = value?.toLowerCase() === font.name.toLowerCase();
                return (
                  <button
                    key={font.name}
                    type="button"
                    onClick={() => {
                      onChange(font.name);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-colors cursor-pointer group ${
                      isSelected
                        ? 'bg-indigo-50 text-indigo-900'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-xs font-medium truncate"
                          style={{ fontFamily: font.name }}
                        >
                          {font.name}
                        </span>
                        {font.isPopular && (
                          <span className="text-[9px] px-1.5 py-0.2 bg-slate-100 text-slate-500 rounded font-normal">
                            Popular
                          </span>
                        )}
                      </div>
                      <div
                        className="text-[11px] text-slate-400 truncate mt-0.5"
                        style={{ fontFamily: font.name }}
                      >
                        Sphinx of black quartz, judge my vow
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] text-slate-400 uppercase font-mono tracking-wider">
                        {font.category === 'Sans-Serif' ? 'Sans' : font.category}
                      </span>
                      {isSelected && (
                        <Check size={14} className="text-indigo-600 shrink-0" />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
