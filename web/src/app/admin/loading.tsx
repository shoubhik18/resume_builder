import React from 'react';
import { Loader2 } from 'lucide-react';

export default function AdminLoading() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="flex flex-col items-center gap-3 animate-pulse">
        <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
          <Loader2 size={24} className="animate-spin text-sky-400" />
        </div>
        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
          Loading Admin Portal...
        </p>
      </div>
    </div>
  );
}
