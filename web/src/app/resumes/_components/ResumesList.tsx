'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { useApp } from '@/context';
import { BuilderResume } from '@/types/resume';
import { deleteBuilderResume } from '@/services/storage';
import { apiListResumes, apiDuplicateResume, apiDeleteResume } from '@/services/api';
import { hasStoredAtsScore, storedAtsLabel } from '@/lib/ats/stored-score';
import { TEMPLATES } from '@/lib/templates';
import { GlideSelect } from '@/components/common/GlideSelect';
import {
  FileText,
  Plus,
  Search,
  ArrowUpDown,
  Edit,
  Copy,
  Trash2,
  Download,
  LayoutGrid,
  List,
  Upload,
  Briefcase,
} from 'lucide-react';

export const ResumesList: React.FC = () => {
  const pathname = usePathname();
  const { navigateTo, addNotification, showConfirmDialog } = useApp();
  const [resumes, setResumes] = useState<BuilderResume[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'built' | 'uploaded'>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'score' | 'title'>('updated');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const templateCount = TEMPLATES.length;

  const loadData = async () => {
    setLoading(true);
    const { resumes: backendResumes, error } = await apiListResumes();
    setLoading(false);
    if (!error) {
      setResumes(backendResumes || []);
      return;
    }
    setResumes([]);
    addNotification('Resume List Unavailable', error || 'Could not load resumes from the server.', 'error');
  };

  useEffect(() => {
    loadData();
  }, [pathname]);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') loadData();
    };
    window.addEventListener('focus', refreshIfVisible);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      window.removeEventListener('focus', refreshIfVisible);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, []);

  // Prune any selected IDs that no longer exist when resumes list changes
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const existing = new Set(resumes.map((r) => r.id));
      const next = new Set(Array.from(prev).filter((id) => existing.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [resumes]);

  const handleDuplicate = async (id: string) => {
    const { resume: dupBackend, error } = await apiDuplicateResume(id);
    if (dupBackend) {
      addNotification('Resume Duplicated', `Created "${dupBackend.title}".`, 'success');
      loadData();
      return;
    }
    addNotification('Duplicate Failed', error || 'Could not duplicate this resume on the server.', 'error');
  };

  const handleDelete = (id: string, title: string) => {
    showConfirmDialog({
      title: 'Delete Resume?',
      message: `Are you sure you want to permanently delete "${title}"?`,
      confirmLabel: 'Delete Resume',
      isDestructive: true,
      onConfirm: async () => {
        try {
          const res = await apiDeleteResume(id);
          if (!res.success) {
            addNotification('Delete Failed', res.error || 'Could not delete resume from server.', 'error');
            return;
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Could not delete resume.';
          addNotification('Delete Failed', msg, 'error');
          return;
        }
        deleteBuilderResume(id);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        addNotification('Resume Deleted', `Removed "${title}".`, 'info');
        loadData();
      },
    });
  };

  const handleBatchDelete = () => {
    if (selectedIds.size === 0) return;
    const count = selectedIds.size;
    const idsToDelete = Array.from(selectedIds);
    showConfirmDialog({
      title: `Delete ${count} Resume${count > 1 ? 's' : ''}?`,
      message: `Are you sure you want to permanently delete the ${count} selected resume${count > 1 ? 's' : ''}? This action cannot be undone.`,
      confirmLabel: `Delete ${count} Resume${count > 1 ? 's' : ''}`,
      isDestructive: true,
      onConfirm: async () => {
        let deletedCount = 0;
        const failedIds: string[] = [];

        await Promise.allSettled(
          idsToDelete.map(async (id) => {
            try {
              const res = await apiDeleteResume(id);
              if (res.success) {
                deleteBuilderResume(id);
                deletedCount++;
              } else {
                failedIds.push(id);
              }
            } catch {
              failedIds.push(id);
            }
          })
        );

        setSelectedIds((prev) => {
          const next = new Set(prev);
          idsToDelete.forEach((id) => {
            if (!failedIds.includes(id)) {
              next.delete(id);
            }
          });
          return next;
        });

        if (deletedCount > 0) {
          addNotification('Resumes Deleted', `Successfully deleted ${deletedCount} resume${deletedCount > 1 ? 's' : ''}.`, 'info');
        }
        if (failedIds.length > 0) {
          addNotification('Delete Incomplete', `Failed to delete ${failedIds.length} resume${failedIds.length > 1 ? 's' : ''}.`, 'error');
        }
        loadData();
      },
    });
  };

  const filtered = useMemo(() => {
    const list = resumes
      .filter((r) => {
        if (sourceFilter === 'built' && r.sourceType === 'uploaded') return false;
        if (sourceFilter === 'uploaded' && r.sourceType !== 'uploaded') return false;
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (
          r.title.toLowerCase().includes(q) ||
          r.personal.fullName?.toLowerCase().includes(q) ||
          r.personal.jobTitle?.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'title') cmp = a.title.localeCompare(b.title);
        else if (sortBy === 'score') {
          const scoreA = hasStoredAtsScore(a) ? a.atsScore : -1;
          const scoreB = hasStoredAtsScore(b) ? b.atsScore : -1;
          cmp = scoreB - scoreA;
        } else {
          cmp = (b.updatedAt || 0) - (a.updatedAt || 0);
        }
        return sortAsc ? -cmp : cmp;
      });
    return list;
  }, [resumes, sourceFilter, searchQuery, sortBy, sortAsc]);

  const isTrulyEmpty = !loading && resumes.length === 0;
  const isFilterEmpty = !loading && resumes.length > 0 && filtered.length === 0;

  const isAllSelected = useMemo(() => {
    return filtered.length > 0 && filtered.every((r) => selectedIds.has(r.id));
  }, [filtered, selectedIds]);

  const isSomeSelected = useMemo(() => {
    return selectedIds.size > 0 && !isAllSelected;
  }, [selectedIds, isAllSelected]);

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filtered.forEach((r) => next.delete(r.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filtered.forEach((r) => next.add(r.id));
        return next;
      });
    }
  };

  const handleToggleSelectOne = (id: string, e?: React.MouseEvent | React.ChangeEvent) => {
    e?.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const renderRowActions = (r: BuilderResume) => {
    const atsReady = hasStoredAtsScore(r);
    return (
      <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => navigateTo('builder', { resumeId: r.id })}
          className="px-2.5 py-1 text-[11px] font-semibold text-[#0284C7] hover:bg-sky-50 rounded-lg border border-sky-200 cursor-pointer inline-flex items-center gap-1"
        >
          <Edit size={12} />
          Edit
        </button>
        <button
          type="button"
          onClick={() => atsReady && navigateTo('recommendations', { resumeId: r.id })}
          disabled={!atsReady}
          className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 rounded-lg border border-slate-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1"
          title={atsReady ? 'View recommendations' : 'Confirm experience level before opening matched jobs'}
        >
          <Briefcase size={12} />
          Jobs
        </button>
        <button
          type="button"
          onClick={() => navigateTo('builder', { resumeId: r.id })}
          className="p-1.5 text-slate-400 hover:text-[#0284C7] rounded-lg hover:bg-sky-50 cursor-pointer"
          title="Open editor to download PDF"
          aria-label="Download resume"
        >
          <Download size={14} />
        </button>
        <button
          type="button"
          onClick={() => handleDuplicate(r.id)}
          className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
          title="Duplicate"
          aria-label="Duplicate resume"
        >
          <Copy size={14} />
        </button>
        <button
          type="button"
          onClick={() => handleDelete(r.id, r.title)}
          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
          title="Delete"
          aria-label="Delete resume"
        >
          <Trash2 size={14} />
        </button>
      </div>
    );
  };

  return (
    <div className="max-w-[1240px] mx-auto p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            My Resumes ({resumes.length})
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl leading-relaxed">
            Role-specific resumes stored securely in your cloud account. Export anytime as PDF or DOCX.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigateTo('upload')}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-2xs transition-colors cursor-pointer"
          >
            Build from Scratch
          </button>
          <button
            type="button"
            onClick={() => navigateTo('upload')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl shadow-xs shadow-sky-500/20 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Upload size={14} />
            Upload PDF / DOCX
          </button>
        </div>
      </div>

      {/* Control bar */}
      <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative w-full sm:max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, target role, or name..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg text-xs shrink-0 w-fit">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'built', label: 'Studio' },
                { id: 'uploaded', label: 'Uploaded' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSourceFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${sourceFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <button
              type="button"
              onClick={() => setSortAsc((v) => !v)}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              title={sortAsc ? 'Ascending — click for descending' : 'Descending — click for ascending'}
              aria-label="Toggle sort direction"
            >
              <ArrowUpDown size={14} />
            </button>
            <GlideSelect
              options={[
                { value: 'updated', label: 'Recently Updated' },
                { value: 'score', label: 'Highest ATS Score' },
                { value: 'title', label: 'Title (A-Z)' },
              ]}
              value={sortBy}
              onChange={(val) => setSortBy(val as 'updated' | 'score' | 'title')}
              menuWidth={180}
              size="sm"
            />
          </div>

          <div className="flex items-center bg-slate-100 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${viewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              title="List view"
              aria-label="List view"
            >
              <List size={16} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${viewMode === 'grid' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              title="Grid view"
              aria-label="Grid view"
            >
              <LayoutGrid size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {selectedIds.size > 0 && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs animate-in fade-in duration-150">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7] animate-pulse" />
              <span className="text-xs font-semibold text-slate-800">
                <span className="font-bold text-[#0284C7]">{selectedIds.size}</span> of {filtered.length} {selectedIds.size === 1 ? 'resume' : 'resumes'} selected
              </span>
            </div>
            <div className="h-4 w-px bg-sky-200" />
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
            >
              Clear selection
            </button>
            {!isAllSelected && (
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="text-xs text-[#0284C7] hover:text-[#0369A1] font-semibold cursor-pointer"
              >
                Select all {filtered.length}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBatchDelete}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs shadow-rose-600/20 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 size={13} />
              Delete Selected ({selectedIds.size})
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-2xs">
          <p className="text-xs text-slate-400 font-medium">Loading resumes…</p>
        </div>
      ) : isTrulyEmpty ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 sm:p-14 text-center shadow-2xs">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mb-4">
            <FileText size={28} />
          </div>
          <h3 className="text-base font-bold text-slate-900">Create your first resume</h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-md mx-auto leading-relaxed">
            Choose from {templateCount} professional templates or upload an existing PDF/DOCX resume.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
            <button
              type="button"
              onClick={() => navigateTo('templates')}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl shadow-xs cursor-pointer"
            >
              Browse Templates
            </button>
            <button
              type="button"
              onClick={() => navigateTo('upload')}
              className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Upload Resume
            </button>
          </div>
        </div>
      ) : isFilterEmpty ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-2xs">
          <FileText size={32} className="mx-auto text-slate-400 mb-3" />
          <h3 className="text-sm font-bold text-slate-800">No matching resumes found</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Try adjusting your search or source filter, or create a new resume with the buttons above.
          </p>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomeSelected;
                      }}
                      onChange={handleToggleSelectAll}
                      aria-label="Select all resumes"
                      className="w-4 h-4 rounded border-slate-300 text-[#0284C7] focus:ring-[#0284C7] cursor-pointer align-middle accent-[#0284C7]"
                    />
                  </th>
                  <th className="py-3 px-4">Resume Title</th>
                  <th className="py-3 px-4">Candidate & Role</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Template</th>
                  <th className="py-3 px-4 text-center">ATS Score</th>
                  <th className="py-3 px-4">Last Modified</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => {
                  const atsReady = hasStoredAtsScore(r);
                  const atsLabel = storedAtsLabel(r);
                  const dateStr = new Date(r.updatedAt || r.createdAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });

                  return (
                    <tr
                      key={r.id}
                      onClick={() => navigateTo('builder', { resumeId: r.id })}
                      className={`transition-colors cursor-pointer group ${
                        selectedIds.has(r.id) ? 'bg-sky-50/70 hover:bg-sky-50' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3.5 px-3 w-10 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(r.id)}
                          onChange={(e) => handleToggleSelectOne(r.id, e)}
                          aria-label={`Select ${r.title}`}
                          className="w-4 h-4 rounded border-slate-300 text-[#0284C7] focus:ring-[#0284C7] cursor-pointer align-middle accent-[#0284C7]"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 group-hover:text-[#0284C7] transition-colors">
                          {r.title}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5 truncate max-w-[180px]">
                          {r.id}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800">{r.personal.fullName || '—'}</div>
                        <div className="text-[11px] text-slate-500">{r.personal.jobTitle || '—'}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-slate-100 text-slate-700 border border-slate-200">
                          {r.sourceType === 'uploaded' ? 'Uploaded' : 'Studio'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 capitalize text-slate-600 font-medium">{r.templateId}</td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigateTo('ats-score', { resumeId: r.id });
                          }}
                          title="View detailed ATS score & optimization analysis"
                          className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-bold tabular-nums cursor-pointer hover:scale-105 transition-transform ${atsReady && r.atsScore >= 80
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                            : atsReady && r.atsScore >= 50
                              ? 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                        >
                          {atsReady ? `${atsLabel}%` : 'Pending'}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 text-[11px]">{dateStr}</td>
                      <td className="py-3.5 px-4 text-right">{renderRowActions(r)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filtered.map((r) => {
            const atsReady = hasStoredAtsScore(r);
            const atsLabel = storedAtsLabel(r);
            return (
              <div
                key={r.id}
                onClick={() => navigateTo('builder', { resumeId: r.id })}
                className={`bg-white rounded-xl border p-5 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between cursor-pointer ${
                  selectedIds.has(r.id)
                    ? 'border-[#0284C7] ring-2 ring-[#0284C7]/20 bg-sky-50/10'
                    : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(r.id)}
                        onChange={(e) => handleToggleSelectOne(r.id, e)}
                        aria-label={`Select ${r.title}`}
                        className="w-4 h-4 rounded border-slate-300 text-[#0284C7] focus:ring-[#0284C7] cursor-pointer accent-[#0284C7]"
                      />
                      <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {r.sourceType === 'uploaded' ? 'Uploaded' : 'Studio'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigateTo('ats-score', { resumeId: r.id });
                      }}
                      title="View detailed ATS score & optimization analysis"
                      className={`text-xs font-bold px-2 py-0.5 rounded cursor-pointer hover:scale-105 transition-transform ${atsReady && r.atsScore >= 80
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                    >
                      {atsReady ? `ATS ${atsLabel}%` : 'ATS pending'}
                    </button>
                  </div>
                  <h4 className="font-bold text-sm text-slate-900 mt-3 truncate">{r.title}</h4>
                  <p className="text-xs text-slate-500 mt-1 truncate">
                    {r.personal.fullName || '—'} · {r.personal.jobTitle || '—'}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400 capitalize truncate">{r.templateId} template</span>
                  {renderRowActions(r)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
