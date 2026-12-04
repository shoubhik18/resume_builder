'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { JobListItem } from '@/types/resume';
import { apiGetJobs } from '@/services/api';
import { useApp } from '@/context';
import { formatDate } from '@/lib/utils';
import { JobDetailModal, JobModalJob } from '@/components/jobs';
import {
  Briefcase,
  Shield,
  MapPin,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Loader2
} from 'lucide-react';

const PAGE_SIZE = 20;

export const AdminJobsList: React.FC = () => {
  const { userProfile, navigateTo, addNotification } = useApp();

  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedJob, setSelectedJob] = useState<JobListItem | null>(null);

  const isAdmin = userProfile.role === 'ADMIN';

  const fetchJobs = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setIsRefreshing(true);

    try {
      const res = await apiGetJobs({ limit: PAGE_SIZE, offset });
      if (res.error) {
        addNotification('Failed to load jobs', res.error, 'error');
      } else {
        setJobs(res.jobs);
        setTotal(res.total);
      }
    } catch (err: any) {
      addNotification('Error', err?.message || 'Could not load jobs.', 'error');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [offset, addNotification]);

  useEffect(() => {
    if (isAdmin) fetchJobs();
  }, [fetchJobs, isAdmin]);

  // Guard for non-admin sessions
  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto my-16 bg-white p-8 rounded-2xl border border-slate-200 shadow-md text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
          <Shield size={24} />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Admin Authorization Required</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          The Jobs Module is restricted to administrative staff. Elevate your session to proceed.
        </p>
        <button
          onClick={() => navigateTo('dashboard')}
          className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
        >
          Return to Candidate Dashboard
        </button>
      </div>
    );
  }

  const pageStart = total === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + jobs.length, total);
  const hasPrevious = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;

  const openOriginal = (job: JobModalJob) => {
    const url = job.url || job.jobUrl || job.originalJobUrl;
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      addNotification('Original Listing Missing', `No source link was saved for ${job.title}.`, 'warning');
    }
  };

  const modalJob: JobModalJob | null = selectedJob
    ? {
        id: selectedJob.id,
        title: selectedJob.title,
        company: selectedJob.company,
        location: selectedJob.location,
        employmentType: selectedJob.employmentType,
        workMode:
          selectedJob.workMode === 'On-site' || selectedJob.workMode === 'Remote' || selectedJob.workMode === 'Hybrid'
            ? selectedJob.workMode
            : undefined,
        summary: selectedJob.summary,
        url: selectedJob.url,
        compensation: selectedJob.compensation,
        postedDate: selectedJob.postedDate,
      }
    : null;

  return (
    <div className="max-w-[1240px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150 pb-24">
      {/* Module Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-sky-700 tracking-wider uppercase bg-sky-50 px-2 py-0.5 rounded">
              Administration
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">Job Pipeline</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-1 flex items-center gap-2.5">
            <Briefcase className="text-[#0284C7]" size={24} />
            <span>Scraped Jobs</span>
            <span className="text-xs font-bold bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full border border-slate-200">
              {total} {total === 1 ? 'job' : 'jobs'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Browse the parsed jobs used for recommendations, newest first, and open any listing at its source.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => fetchJobs(true)}
            disabled={isRefreshing}
            className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer"
            title="Refresh Jobs"
          >
            <RefreshCw size={15} className={isRefreshing ? 'animate-spin text-[#0284C7]' : ''} />
          </button>
        </div>
      </div>

      {/* Jobs Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center space-y-3">
            <Loader2 size={24} className="animate-spin text-[#0284C7] mx-auto" />
            <p className="text-xs text-slate-500 font-medium">Loading job records...</p>
          </div>
        ) : jobs.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 mx-auto">
              <Briefcase size={22} />
            </div>
            <h3 className="text-sm font-bold text-slate-900">No scraped jobs yet</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Jobs appear here once the scraper has run and the worker has processed them.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4 sm:px-6">Job</th>
                    <th className="py-3 px-4 hidden md:table-cell">Location</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4 hidden md:table-cell">Found</th>
                    <th className="py-3 px-4 sm:px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                  {jobs.map((job) => (
                    <tr
                      key={job.id}
                      onClick={() => setSelectedJob(job)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-4 sm:px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 bg-slate-100 text-slate-600 border border-slate-200">
                            {job.company?.[0]?.toUpperCase() || 'J'}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 group-hover:text-[#0284C7] transition-colors truncate">
                              {job.title || 'Untitled Job'}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">{job.company}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 hidden md:table-cell text-slate-500 font-medium text-[11px]">
                        {job.location ? (
                          <span className="flex items-center gap-1.5">
                            <MapPin size={12} className="text-slate-400 shrink-0" />
                            <span>{job.location}</span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-semibold text-[11px]">
                          {job.platform || 'Unknown'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 hidden md:table-cell text-slate-500 font-medium text-[11px]">
                        <span className="flex items-center gap-1.5">
                          <Calendar size={12} className="text-slate-400" />
                          <span>{job.postedDate ? formatDate(job.postedDate) : '—'}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 sm:px-6 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {job.url && (
                            <a
                              href={job.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title="Open original listing"
                              aria-label={`Open original listing for ${job.title}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#0284C7] hover:bg-sky-50 transition-colors inline-flex"
                            >
                              <ExternalLink size={14} />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedJob(job);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#0284C7] hover:text-white text-slate-700 font-semibold text-xs transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>View</span>
                            <ChevronRight size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pager */}
            <div className="px-4 sm:px-6 py-3 border-t border-slate-100 flex items-center justify-between gap-3 text-[11px] text-slate-500 font-medium">
              <span>
                Showing <span className="font-bold text-slate-800">{pageStart}–{pageEnd}</span> of {total}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
                  disabled={!hasPrevious || isRefreshing}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={13} />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOffset((current) => current + PAGE_SIZE)}
                  disabled={!hasNext || isRefreshing}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span>Next</span>
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {modalJob && (
        <JobDetailModal
          job={modalJob}
          detailId={modalJob.id}
          onClose={() => setSelectedJob(null)}
          onApply={openOriginal}
        />
      )}
    </div>
  );
};
