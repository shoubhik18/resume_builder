'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { parseFeedback } from '@/lib/mockmate/feedback';
import { CARD, KICKER, NOTICE_ERROR, PAGE_SUBTITLE, PAGE_TITLE } from './ui';

const TABS = [
  { href: '/mockmate-ai', label: 'Overview' },
  { href: '/mockmate-ai/dashboard', label: 'Dashboard' },
  { href: '/mockmate-ai/profile', label: 'Profile' },
];

/** Switches between the MockMate screens that live inside the dashboard shell. */
export const MockMateTabs: React.FC = () => {
  const pathname = usePathname() || '';
  return (
    <nav aria-label="MockMate sections" className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl w-fit max-w-full overflow-x-auto">
      {TABS.map(tab => {
        const active = tab.href === '/mockmate-ai' ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              active ? 'bg-white text-[#0284C7] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
};

export const PageHeader: React.FC<{ title: string; subtitle?: string; action?: React.ReactNode }> = ({
  title,
  subtitle,
  action,
}) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
    <div>
      <h2 className={PAGE_TITLE}>{title}</h2>
      {subtitle && <p className={PAGE_SUBTITLE}>{subtitle}</p>}
    </div>
    {action}
  </div>
);

export const Loading: React.FC<{ label?: string }> = ({ label = 'Loading...' }) => (
  <div className="flex items-center justify-center gap-2 py-12 text-xs font-medium text-slate-500" role="status">
    <Loader2 size={16} className="animate-spin text-[#0284C7]" />
    <span>{label}</span>
  </div>
);

export const ErrorNotice: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className={`${NOTICE_ERROR} flex flex-wrap items-center justify-between gap-2`} role="alert">
    <span>{message}</span>
    {onRetry && (
      <button type="button" onClick={onRetry} className="font-bold underline cursor-pointer">
        Try Again
      </button>
    )}
  </div>
);

export const StatCard: React.FC<{ label: string; value: React.ReactNode; action?: React.ReactNode }> = ({
  label,
  value,
  action,
}) => (
  <div className={CARD}>
    <span className={`${KICKER} block`}>{label}</span>
    <div className="mt-1 text-2xl font-black text-slate-900">{value}</div>
    {action && <div className="mt-2">{action}</div>}
  </div>
);

/** A labelled score, like "Clarity 82". */
export const ScorePill: React.FC<{ name: string; value: React.ReactNode }> = ({ name, value }) => (
  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600">
    {name} <b className="text-[#0284C7]">{value}</b>
  </span>
);

/**
 * The AI's feedback for one answer, laid out as sections: a small heading for each part and real bullet
 * lists. Text with no recognisable sections is shown as it is. Everything is rendered as text, never markup.
 */
export const FeedbackText: React.FC<{ text: string }> = ({ text }) => {
  const sections = parseFeedback(text);
  if (sections.length === 0) return null;
  return (
    <div className="mt-3 p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3">
      {sections.map((section, i) => (
        <section key={i} className="space-y-1.5">
          {section.title && (
            <div className="text-xs font-bold text-slate-800">
              {section.icon && <span aria-hidden="true">{section.icon} </span>}
              {section.title}
            </div>
          )}
          {section.blocks.map((block, j) =>
            block.type === 'list' ? (
              <ul key={j} className="list-disc pl-5 space-y-1 text-xs text-slate-600 leading-relaxed">
                {block.items.map((item, k) => (
                  <li key={k}>{item}</li>
                ))}
              </ul>
            ) : (
              <p key={j} className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                {block.text}
              </p>
            ),
          )}
        </section>
      ))}
    </div>
  );
};
