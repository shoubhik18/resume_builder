import React from 'react';
import { Loader2 } from 'lucide-react';

export default function MockmateLoading() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
      <div className="flex flex-col items-center gap-3 animate-pulse">
        <div className="w-10 h-10 rounded-xl bg-sky-100 text-[#0284C7] flex items-center justify-center">
          <Loader2 size={24} className="animate-spin text-[#0284C7]" />
        </div>
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
          Preparing MockMate AI Interview Room...
        </p>
      </div>
    </div>
  );
}
