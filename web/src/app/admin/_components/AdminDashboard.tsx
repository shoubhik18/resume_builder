import React, { useState, useEffect } from 'react';
import { useApp } from '@/context';
import { AdminOverview, AdminSource, AdminRecentJob } from '@/types/resume';
import { apiGetAdminOverview, apiGetAdminSources, apiGetAdminRecentJobs } from '@/services/api';
import { GlideSelect } from '@/components/common/GlideSelect';
import {
  ShieldCheck,
  RefreshCw,
  Clock,
  Database,
  CheckCircle2,
  XCircle,
  Search,
} from 'lucide-react';

const INITIAL_ADMIN_OVERVIEW: AdminOverview = {
  totalJobs: 0,
  pendingJobs: 0,
  completedJobs: 0,
  failedJobs: 0,
};

export const AdminDashboard: React.FC = () => {
  const { userProfile, switchRole, navigateTo, addNotification } = useApp();

  const [overview, setOverview] = useState<AdminOverview>(INITIAL_ADMIN_OVERVIEW);
  const [sources, setSources] = useState<AdminSource[]>([]);
  const [recentJobs, setRecentJobs] = useState<AdminRecentJob[]>([]);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'PENDING' | 'FAILED'>('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Initial fetch and 60-second polling interval
  useEffect(() => {
    handleRefreshData(true);
    const timer = setInterval(() => {
      handleRefreshData(true);
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const handleRefreshData = async (silent = false) => {
    setIsRefreshing(true);
    try {
      const [ovRes, srcRes, jobRes] = await Promise.all([
        apiGetAdminOverview(),
        apiGetAdminSources(),
        apiGetAdminRecentJobs()
      ]);

      if (ovRes.overview) {
        setOverview(ovRes.overview);
      }
      if (srcRes.sources) setSources(srcRes.sources);
      if (jobRes.recentJobs) setRecentJobs(jobRes.recentJobs);

      setLastRefreshed(new Date());
      setIsRefreshing(false);
      if (!silent) {
        addNotification('Ingestion Metrics Updated', 'Refreshed scraper statistics across all active pipelines.', 'info');
      }
    } catch {
      setIsRefreshing(false);
    }
  };

  // If user is not admin, show clear guard
  if (userProfile.role !== 'ADMIN') {
    return (
      <div className="max-w-md mx-auto my-16 bg-white p-8 rounded-2xl border border-slate-200 shadow-md text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
          <ShieldCheck size={24} />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Admin Authorization Required</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Access to scraper statistics, pipeline monitors, and ingestion overview is restricted to the <code className="bg-slate-100 px-1 py-0.5 rounded font-mono">ADMIN</code> role.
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

  // Filter recent jobs
  const filteredJobs = recentJobs.filter(j => {
    if (statusFilter !== 'ALL' && j.status !== statusFilter) return false;
    if (sourceFilter !== 'ALL' && j.platform !== sourceFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        j.jobTitle.toLowerCase().includes(q) ||
        j.companyName.toLowerCase().includes(q) ||
        j.platform.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Real total for display; the divisor is kept at least 1 so percentages never divide by zero
  const sourceJobCount = sources.reduce((sum, s) => sum + s.count, 0);
  const totalSourceJobs = sourceJobCount || 1;
  const sourceColors = ['#0284C7', '#0EA5E9', '#059669', '#7C3AED', '#D97706'];

  const sourceStatus = (s: AdminSource): { label: string; className: string } | null => {
    if (typeof s.failed !== 'number' && typeof s.completed !== 'number') return null;
    const pending = (s.pending ?? 0) + (s.queued ?? 0) + (s.processing ?? 0);
    if ((s.failed ?? 0) > 0) {
      return { label: `${s.failed} failed`, className: 'bg-rose-50 text-rose-700 border border-rose-200' };
    }
    if (pending > 0) {
      return { label: `${pending} pending`, className: 'bg-amber-50 text-amber-700 border border-amber-200' };
    }
    return { label: 'All parsed', className: 'bg-emerald-50 text-emerald-700 border border-emerald-200' };
  };

  return (
    <div className="max-w-[1240px] mx-auto p-4 sm:p-6 lg:p-8 space-y-8 animate-in fade-in duration-150 pb-20">
      {/* Top Console Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded uppercase tracking-wider">
              System Admin
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-xs text-slate-500 font-mono">
              Auto-refreshing every 60s
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
            Job Ingestion & Scraper Statistics
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block text-[11px] text-slate-500 font-mono">
            <span>Last polled: {lastRefreshed.toLocaleTimeString()}</span>
          </div>
          <button
            onClick={() => handleRefreshData(false)}
            disabled={isRefreshing}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-xl flex items-center gap-2 transition-colors cursor-pointer shadow-2xs"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin text-indigo-600' : ''} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh Metrics'}</span>
          </button>
        </div>
      </div>

      {/* 4 Overview KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Ingested Jobs</span>
            <Database size={16} className="text-slate-400" />
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
              {overview.totalJobs.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Scraped listings across all sources
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Completed Successfully</span>
            <CheckCircle2 size={16} className="text-emerald-500" />
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums text-emerald-700">
              {overview.completedJobs.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {overview.totalJobs > 0
                ? `${((overview.completedJobs / overview.totalJobs) * 100).toFixed(1)}% success rate`
                : '— success rate'}
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pending Validation</span>
            <Clock size={16} className="text-amber-500" />
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums text-amber-700">
              {overview.pendingJobs.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Active in parsing worker queue
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Failed Ingestion</span>
            <XCircle size={16} className="text-rose-500" />
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums text-rose-700">
              {overview.failedJobs.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Schema mismatch or 403 blocks
            </div>
          </div>
        </div>
      </div>

      {/* Middle Section: Platform Source Distribution Donut & Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Source Analytics Donut View */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-900">Ingestion by Source</h3>
            <p className="text-xs text-slate-500 mt-0.5">Distribution across ATS feeds.</p>

            {/* SVG Donut Visualizer */}
            <div className="my-6 flex items-center justify-center relative">
              <svg viewBox="0 0 100 100" className="w-40 h-40 transform -rotate-90">
                <circle cx="50" cy="50" r="38" fill="transparent" stroke="#F1F5F9" strokeWidth="16" />
                {(() => {
                  let accumulatedPercent = 0;
                  return sources.map((s, idx) => {
                    const percent = s.count / totalSourceJobs;
                    const strokeDasharray = `${percent * 238.76} ${238.76}`;
                    const strokeDashoffset = `-${accumulatedPercent * 238.76}`;
                    accumulatedPercent += percent;
                    return (
                      <circle
                        key={s.source}
                        cx="50"
                        cy="50"
                        r="38"
                        fill="transparent"
                        stroke={sourceColors[idx % sourceColors.length]}
                        strokeWidth="16"
                        strokeDasharray={strokeDasharray}
                        strokeDashoffset={strokeDashoffset}
                        className="transition-all hover:opacity-85"
                      />
                    );
                  });
                })()}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-xs text-slate-400 font-semibold uppercase">Total</span>
                <span className="font-extrabold text-base text-slate-900 tabular-nums">
                  {(totalSourceJobs / 1000).toFixed(0)}k
                </span>
              </div>
            </div>
          </div>

          {/* Legend */}
          <div className="space-y-1.5 text-xs">
            {sources.map((s, idx) => (
              <div key={s.source} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    style={{ backgroundColor: sourceColors[idx % sourceColors.length] }}
                    className="w-2.5 h-2.5 rounded-full"
                  />
                  <span className="text-slate-700 font-medium">{s.source}</span>
                </div>
                <div className="font-mono text-slate-600 text-[11px] tabular-nums">
                  {s.count.toLocaleString()} ({Math.round((s.count / totalSourceJobs) * 100)}%)
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Source Breakdown Table */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col">
          <div className="p-5 border-b border-slate-200">
            <h3 className="font-bold text-sm text-slate-900">Source Performance Matrix</h3>
            <p className="text-xs text-slate-500 mt-0.5">Verified endpoint responses and health indicators.</p>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Platform Source</th>
                  <th className="py-3 px-4">Jobs Ingested</th>
                  <th className="py-3 px-4">Feed Share</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Cadence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sources.map((s, idx) => {
                  const share = ((s.count / totalSourceJobs) * 100).toFixed(1);
                  return (
                    <tr key={s.source} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 flex items-center gap-2">
                        <span
                          style={{ backgroundColor: sourceColors[idx % sourceColors.length] }}
                          className="w-2 h-2 rounded-full"
                        />
                        <span>{s.source}</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700 tabular-nums">
                        {s.count.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {share}%
                      </td>
                      <td className="py-3 px-4">
                        {(() => {
                          const status = sourceStatus(s);
                          if (!status) {
                            return (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-50 text-slate-600 border border-slate-200">
                                —
                              </span>
                            );
                          }
                          return (
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${status.className}`}>
                              {status.label}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-500 font-mono text-[11px]">
                        Every 15 min
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Ingested Jobs Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm text-slate-900">Recent Ingestion Log</h3>
            <p className="text-xs text-slate-500 mt-0.5">Real-time trace of indexed positions.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Filter logs..."
                className="pl-7 pr-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none"
              />
            </div>

            <GlideSelect
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'COMPLETED', label: 'Completed' },
                { value: 'PENDING', label: 'Pending' },
                { value: 'FAILED', label: 'Failed' }
              ]}
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as any)}
              menuWidth={140}
              size="sm"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Job Title</th>
                <th className="py-3 px-4">Company</th>
                <th className="py-3 px-4">Platform</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Scraped Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredJobs.map(job => (
                <tr key={job.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 font-semibold text-slate-900">
                    {job.jobTitle}
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {job.companyName}
                  </td>
                  <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                    {job.platform}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        job.status === 'COMPLETED'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : job.status === 'PENDING'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {job.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right text-slate-400 font-mono text-[11px]">
                    {new Date(job.scrapedAt).toLocaleTimeString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
