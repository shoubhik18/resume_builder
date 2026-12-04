import React from 'react';
import { Loader2 } from 'lucide-react';

export default function BuilderLoading() {
  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-6 text-white">
      <div className="flex flex-col items-center gap-3 animate-pulse">
        <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center border border-slate-700">
          <Loader2 size={24} className="animate-spin text-sky-400" />
        </div>
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
          Loading Resume Studio...
        </p>
      </div>
    </div>
  );
}
