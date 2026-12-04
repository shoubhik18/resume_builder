'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';

interface MonthYearPickerProps {
  value?: string;
  onChange: (val: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  allowYearOnly?: boolean;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr',
  'May', 'Jun', 'Jul', 'Aug',
  'Sep', 'Oct', 'Nov', 'Dec'
];

export const MonthYearPicker: React.FC<MonthYearPickerProps> = ({
  value = '',
  onChange,
  placeholder = 'YYYY-MM',
  disabled = false,
  className = '',
  id,
  allowYearOnly = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Parse initial year and month from value
  const parseValue = (val: string) => {
    if (!val || val.toLowerCase() === 'present') {
      const now = new Date();
      return { year: now.getFullYear(), month: now.getMonth() + 1, isPresent: val.toLowerCase() === 'present' };
    }
    const parts = val.split('-');
    const parsedYear = parseInt(parts[0], 10);
    const parsedMonth = parts[1] ? parseInt(parts[1], 10) : null;
    const currentYear = new Date().getFullYear();
    return {
      year: isNaN(parsedYear) ? currentYear : parsedYear,
      month: parsedMonth && !isNaN(parsedMonth) ? parsedMonth : null,
      isPresent: false
    };
  };

  const parsed = parseValue(value);
  const [viewYear, setViewYear] = useState<number>(parsed.year);
  const [isYearPickerOpen, setIsYearPickerOpen] = useState(false);

  // Sync viewYear when popover opens or value changes
  useEffect(() => {
    if (isOpen) {
      const p = parseValue(value);
      setViewYear(p.year);
      setIsYearPickerOpen(false);
    }
  }, [isOpen, value]);

  // Handle click outside to close popover
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setIsYearPickerOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleMonthSelect = (monthIndex: number) => {
    const monthStr = String(monthIndex + 1).padStart(2, '0');
    const formatted = `${viewYear}-${monthStr}`;
    onChange(formatted);
    setIsOpen(false);
  };

  const handleSelectYearOnly = () => {
    onChange(String(viewYear));
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
  };

  // Generate a range of years for easy jumping (e.g. 1980 to currentYear + 8)
  const currentYear = new Date().getFullYear();
  const yearList = Array.from({ length: 45 }, (_, i) => currentYear + 5 - i);

  const isCurrentMonthSelected = (monthIndex: number) => {
    if (!value) return false;
    const parts = value.split('-');
    if (parts.length < 2) return false;
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    return y === viewYear && m === monthIndex + 1;
  };

  const isYearOnlySelected = value === String(viewYear);

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <div className="relative flex items-center">
        <input
          type="text"
          id={id}
          disabled={disabled}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onClick={() => !disabled && setIsOpen(true)}
          className="w-full pl-2.5 pr-8 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 disabled:bg-slate-100 disabled:text-slate-400 font-medium text-slate-800 placeholder:text-slate-400 transition-colors cursor-pointer"
        />
        <div className="absolute right-2 flex items-center gap-1">
          {value && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-0.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
              title="Clear date"
            >
              <X size={12} />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => !disabled && setIsOpen(!isOpen)}
            className="p-1 text-slate-400 hover:text-sky-600 disabled:hover:text-slate-400 rounded transition-colors cursor-pointer"
            title="Open calendar"
          >
            <Calendar size={14} />
          </button>
        </div>
      </div>

      {isOpen && !disabled && (
        <div className="absolute top-full mt-1.5 left-0 z-50 w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-3 animate-in fade-in zoom-in-95 duration-100">
          {/* Calendar Header */}
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
            <button
              type="button"
              onClick={() => setViewYear((y) => y - 1)}
              className="p-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Previous year"
            >
              <ChevronLeft size={16} />
            </button>

            <button
              type="button"
              onClick={() => setIsYearPickerOpen(!isYearPickerOpen)}
              className="px-2 py-0.5 text-xs font-bold text-slate-800 hover:text-sky-600 hover:bg-sky-50 rounded-md transition-colors flex items-center gap-1 cursor-pointer"
              title="Change year"
            >
              <span>{viewYear}</span>
              <span className="text-[10px] text-slate-400 font-normal">▼</span>
            </button>

            <button
              type="button"
              onClick={() => setViewYear((y) => y + 1)}
              className="p-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Next year"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Quick Year Selector Dropdown Grid */}
          {isYearPickerOpen ? (
            <div className="h-44 overflow-y-auto grid grid-cols-3 gap-1.5 pr-1 py-1 custom-scrollbar">
              {yearList.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => {
                    setViewYear(yr);
                    setIsYearPickerOpen(false);
                  }}
                  className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    yr === viewYear
                      ? 'bg-[#0284c7] text-white font-bold'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          ) : (
            /* Month Grid (12 Months) */
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {MONTHS.map((mon, idx) => {
                const isSelected = isCurrentMonthSelected(idx);
                return (
                  <button
                    key={mon}
                    type="button"
                    onClick={() => handleMonthSelect(idx)}
                    className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#0284c7] text-white shadow-xs font-bold'
                        : 'text-slate-700 hover:bg-sky-50 hover:text-sky-700'
                    }`}
                  >
                    {mon}
                  </button>
                );
              })}
            </div>
          )}

          {/* Bottom Actions */}
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
            {allowYearOnly && (
              <button
                type="button"
                onClick={handleSelectYearOnly}
                className={`px-2 py-1 rounded transition-colors cursor-pointer font-medium ${
                  isYearOnlySelected
                    ? 'text-sky-700 bg-sky-50 font-bold'
                    : 'text-slate-600 hover:text-sky-600 hover:bg-slate-50'
                }`}
              >
                Use Entire Year ({viewYear})
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="ml-auto px-2 py-1 text-slate-500 hover:text-slate-800 font-medium rounded hover:bg-slate-100 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
