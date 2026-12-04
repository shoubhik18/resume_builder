/**
 * Class strings for the MockMate screens. They are the same classes the rest of the app writes inline
 * (cards, buttons, labels, chips); kept here only so the eight MockMate screens do not each repeat them.
 */

/** Page content wrapper, as every dashboard page uses it. */
export const PAGE = 'max-w-[1240px] mx-auto p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 animate-in fade-in duration-150';

export const CARD = 'bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs';

export const PAGE_TITLE = 'text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight';
export const PAGE_SUBTITLE = 'text-xs text-slate-500 mt-1';
export const SECTION_TITLE = 'text-base sm:text-lg font-bold text-slate-900';

export const LABEL = 'text-xs font-bold text-slate-700 uppercase tracking-wider';
export const KICKER = 'text-[11px] font-semibold uppercase text-slate-400 tracking-wider';
export const HINT = 'text-[11px] text-slate-400';

export const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white font-bold text-xs sm:text-sm rounded-xl shadow-2xs hover:shadow transition-all cursor-pointer disabled:cursor-not-allowed active:scale-[0.99]';

export const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm rounded-xl border border-slate-300 hover:border-slate-400 shadow-2xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]';

export const BTN_DANGER =
  'inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs sm:text-sm rounded-xl shadow-2xs transition-all cursor-pointer disabled:cursor-not-allowed';

/** Small text button, like "Exit Session". */
export const BTN_TEXT =
  'text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-1 transition-colors cursor-pointer';

export const CHIP = 'inline-flex px-2.5 py-1 rounded-lg bg-sky-50 text-[#0284C7] text-xs font-semibold border border-sky-100';
export const CHIP_GOOD = 'inline-flex px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-100';
export const CHIP_WARN = 'inline-flex px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 text-xs font-semibold border border-amber-100';
export const CHIP_NEUTRAL = 'inline-flex px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold border border-slate-200';
export const CHIP_BAD = 'inline-flex px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold border border-rose-100';

export const INPUT =
  'w-full p-3 text-xs sm:text-sm bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] transition-all shadow-2xs';

export const NOTICE_ERROR = 'p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700';
export const NOTICE_INFO = 'p-3 rounded-xl bg-sky-50 border border-sky-100 text-xs text-slate-600';

/** Icon tile at the start of a card heading. */
export const ICON_TILE = 'w-9 h-9 rounded-xl bg-sky-50 text-[#0284C7] flex items-center justify-center shrink-0';

export const TH = 'px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400';
export const TD = 'px-3 py-3 text-xs text-slate-700';
