'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Check, Copy, Pipette, Plus } from 'lucide-react';
import toast from 'react-hot-toast';

export interface BasicColor {
  name: string;
  hex: string;
}

export const BASIC_COLORS: BasicColor[] = [
  { name: 'Navy Blue', hex: '#1E3A8A' },
  { name: 'Sky Blue', hex: '#0284C7' },
  { name: 'Teal', hex: '#0D9488' },
  { name: 'Emerald', hex: '#047857' },
  { name: 'Burgundy', hex: '#881337' },
  { name: 'Crimson', hex: '#DC2626' },
  { name: 'Purple', hex: '#6D28D9' },
  { name: 'Slate', hex: '#334155' },
  { name: 'Black', hex: '#000000' },
];

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleanHex = hex.replace('#', '').trim();
  if (cleanHex.length === 3) {
    const r = parseInt(cleanHex[0] + cleanHex[0], 16);
    const g = parseInt(cleanHex[1] + cleanHex[1], 16);
    const b = parseInt(cleanHex[2] + cleanHex[2], 16);
    if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
    return { r, g, b };
  }
  if (cleanHex.length === 6) {
    const r = parseInt(cleanHex.substring(0, 2), 16);
    const g = parseInt(cleanHex.substring(2, 4), 16);
    const b = parseInt(cleanHex.substring(4, 6), 16);
    if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
    return { r, g, b };
  }
  return null;
}

interface ColorPalettePickerProps {
  value: string; // Hex string e.g. '#0284C7'
  onChange: (hex: string) => void;
}

export const ColorPalettePicker: React.FC<ColorPalettePickerProps> = ({ value, onChange }) => {
  const [hexInput, setHexInput] = useState(value || '#0284C7');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setHexInput(value || '#0284C7');
  }, [value]);

  const isBasicColor = useMemo(() => {
    const current = (value || '').toUpperCase();
    return BASIC_COLORS.some(c => c.hex.toUpperCase() === current);
  }, [value]);

  const handleHexChange = (input: string) => {
    setHexInput(input);
    let formatted = input.trim();
    if (!formatted.startsWith('#')) {
      formatted = '#' + formatted;
    }
    if (/^#([0-9A-Fa-f]{3}){1,2}$/.test(formatted)) {
      onChange(formatted.toUpperCase());
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(value.toUpperCase());
    setCopied(true);
    toast.success(`Copied HEX: ${value.toUpperCase()}`);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-3">
      <label className="block text-xs font-semibold text-slate-700">Primary Accent Color</label>

      {/* Basic Colors Grid + Custom Swatch */}
      <div className="grid grid-cols-5 gap-2">
        {BASIC_COLORS.map(item => {
          const isSelected = value.toUpperCase() === item.hex.toUpperCase();
          const rgb = hexToRgb(item.hex);
          const isLight = rgb && (rgb.r * 299 + rgb.g * 587 + rgb.b * 114) / 1000 > 150;
          return (
            <button
              key={item.hex}
              type="button"
              title={`${item.name} (${item.hex})`}
              onClick={() => {
                onChange(item.hex);
                setHexInput(item.hex);
              }}
              style={{ backgroundColor: item.hex }}
              className={`h-8 rounded-lg transition-all hover:scale-105 cursor-pointer relative shadow-xs flex items-center justify-center ${
                isSelected
                  ? 'ring-2 ring-offset-2 ring-slate-900 scale-105'
                  : 'hover:shadow-md'
              }`}
            >
              {isSelected && (
                <Check
                  size={14}
                  className={isLight ? 'text-slate-900 stroke-[3]' : 'text-white stroke-[3]'}
                />
              )}
            </button>
          );
        })}

        {/* Custom Color Swatch button */}
        <div className="relative h-8">
          <input
            type="color"
            value={value.startsWith('#') && value.length === 7 ? value : '#0284C7'}
            onChange={e => {
              const newHex = e.target.value.toUpperCase();
              onChange(newHex);
              setHexInput(newHex);
            }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            title="Choose custom color"
          />
          <button
            type="button"
            className={`w-full h-full rounded-lg border-2 border-dashed transition-all flex items-center justify-center cursor-pointer ${
              !isBasicColor
                ? 'ring-2 ring-offset-2 ring-slate-900 border-indigo-500'
                : 'border-slate-300 hover:border-indigo-400 bg-slate-50'
            }`}
            style={!isBasicColor ? { backgroundColor: value } : undefined}
            title="Custom Color"
          >
            {!isBasicColor ? (
              <Check size={14} className="text-white stroke-[3] drop-shadow" />
            ) : (
              <Plus size={14} className="text-slate-500" />
            )}
          </button>
        </div>
      </div>

      {/* Custom Color Controls */}
      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700 flex items-center gap-1.5">
            <Pipette size={13} className="text-indigo-600" />
            Custom Color
          </span>
          <button
            type="button"
            onClick={copyToClipboard}
            className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
            title="Copy HEX code"
          >
            {copied ? (
              <>
                <Check size={11} className="text-emerald-600" />
                <span className="text-emerald-600 font-medium">Copied</span>
              </>
            ) : (
              <>
                <Copy size={11} />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Visual Picker preview trigger */}
          <div className="relative shrink-0">
            <input
              type="color"
              value={value.startsWith('#') && value.length === 7 ? value : '#0284C7'}
              onChange={e => {
                const newHex = e.target.value.toUpperCase();
                onChange(newHex);
                setHexInput(newHex);
              }}
              className="absolute inset-0 w-8 h-8 opacity-0 cursor-pointer z-10"
              title="Click to open color picker"
            />
            <div
              style={{ backgroundColor: value }}
              className="w-8 h-8 rounded-lg border border-slate-300 shadow-inner flex items-center justify-center cursor-pointer hover:ring-2 hover:ring-indigo-400 transition-all"
            >
              <Pipette size={13} className="text-white drop-shadow stroke-[2.5]" />
            </div>
          </div>

          {/* Direct HEX Input */}
          <div className="flex-1 relative">
            <input
              type="text"
              value={hexInput}
              onChange={e => handleHexChange(e.target.value)}
              placeholder="#0284C7"
              maxLength={7}
              className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 uppercase tracking-wide"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
