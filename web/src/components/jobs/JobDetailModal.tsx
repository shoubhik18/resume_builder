import React, { useEffect, useRef, useState } from 'react';
import { JobDetail, RecommendationJob } from '@/types/resume';
import { apiGetJobDetail } from '@/services/api';
import { EXTRACTION_SKILL_KEYS, skillCategoryLabel } from '@/lib/resume/skill-categories';
import { formatDate } from '@/lib/utils';
import {
  X,
  CheckCircle2,
  ExternalLink,
  Sparkles,
  Loader2,
  AlertCircle,
  Briefcase,
  RefreshCw,
  Globe,
} from 'lucide-react';

/** What the modal needs to open: a job's identity, plus match data when it comes from a recommendation. */
export type JobModalJob = Pick<RecommendationJob, 'id' | 'title' | 'company'> & Partial<RecommendationJob>;

interface Props {
  job: JobModalJob | null;
  /** When set, the full scraped job is fetched from GET /jobs/:id and shown below the header. */
  detailId?: string;
  onClose: () => void;
  onApply: (job: JobModalJob) => void;
  /** Shown only where the user has a resume to tailor. */
  onTailorResume?: (job: JobModalJob) => void;
}

type DetailState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'loaded'; detail: JobDetail }
  | { status: 'not-found' }
  | { status: 'error'; message: string };

const SALARY_PERIOD_LABELS: Record<string, string> = {
  Hourly: 'per hour',
  Monthly: 'per month',
  Yearly: 'per year',
  Annual: 'per year',
};

const RESPONSIBILITY_GROUPS: Array<{ key: keyof NonNullable<JobDetail['responsibilities']>; label: string }> = [
  { key: 'primary', label: 'Core responsibilities' },
  { key: 'secondary', label: 'Additional' },
  { key: 'leadership', label: 'Leadership' },
  { key: 'communication', label: 'Communication' },
  { key: 'other', label: 'Other' },
];

function joinPlace(place?: { city?: string | null; state?: string | null; country?: string | null } | null): string {
  return [place?.city, place?.state, place?.country].filter(Boolean).join(', ');
}

function salaryRange(compensation: JobDetail['compensation']): string {
  const min = compensation?.minimumSalary;
  const max = compensation?.maximumSalary;
  if (min == null && max == null) return '';
  const format = (value: number | string) =>
    typeof value === 'number' ? value.toLocaleString('en-US') : value;
  const range = min != null && max != null && min !== max ? `${format(min)} – ${format(max)}` : format((min ?? max)!);
  const currency = compensation?.currency ? `${compensation.currency} ` : '';
  const period = compensation?.salaryPeriod
    ? ` ${SALARY_PERIOD_LABELS[compensation.salaryPeriod] || compensation.salaryPeriod.toLowerCase()}`
    : '';
  return `${currency}${range}${period}`;
}

/** Scraped jobs say whether a bonus/equity is offered (boolean); other sources describe it. */
function extraPay(value: string | boolean | null | undefined, offeredLabel: string): string {
  if (value === true) return offeredLabel;
  if (typeof value === 'string' && value.trim()) return value.trim();
  return '';
}

const nonEmpty = (items?: string[] | null): string[] => (items || []).filter(item => item && item.trim());

/* ---------- small presentational pieces, in the modal's existing styles ---------- */

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h3 className="font-bold text-sm text-slate-900 mb-2">{title}</h3>
    {children}
  </section>
);

const SubHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h4 className="text-[11px] font-semibold text-slate-500 mb-1.5">{children}</h4>
);

const Fact: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
    <span className="text-[10px] text-slate-400 uppercase font-semibold block">{label}</span>
    <span className="font-bold text-slate-900 text-xs mt-0.5 block">{value}</span>
  </div>
);

const BulletList: React.FC<{ items: string[] }> = ({ items }) => (
  <ul className="list-disc pl-4 space-y-1 leading-relaxed text-slate-600">
    {items.map((item, i) => (
      <li key={i}>{item}</li>
    ))}
  </ul>
);

const Chips: React.FC<{ items: string[] }> = ({ items }) => (
  <div className="flex flex-wrap gap-1.5">
    {items.map((item, i) => (
      <span
        key={i}
        className="px-2 py-0.5 rounded text-[11px] font-medium bg-white text-slate-700 border border-slate-200"
      >
        {item}
      </span>
    ))}
  </div>
);

export const JobDetailModal: React.FC<Props> = ({
  job,
  detailId,
  onClose,
  onApply,
  onTailorResume
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<DetailState>({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (job) {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [job, onClose]);

  useEffect(() => {
    if (!detailId) {
      setState({ status: 'idle' });
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    apiGetJobDetail(detailId).then(({ job: detail, error, notFound }) => {
      if (cancelled) return;
      if (notFound) setState({ status: 'not-found' });
      else if (error || !detail) setState({ status: 'error', message: error || 'The job could not be loaded.' });
      else setState({ status: 'loaded', detail });
    });
    return () => { cancelled = true; };
  }, [detailId, attempt]);

  if (!job) return null;

  const detail = state.status === 'loaded' ? state.detail : null;

  const companyName = job.company || job.companyName || detail?.company?.name || '';
  const jobTitle = job.title || job.jobTitle || detail?.job?.title || '';
  const location = job.location || joinPlace(detail?.location) || '';
  const workMode = job.workMode || (detail?.job?.workMode && detail.job.workMode !== 'Unknown' ? detail.job.workMode : '');
  const rawEmploymentType = job.jobType || job.employmentType || detail?.job?.employmentType || '';
  // 'Other' is the parser's catch-all, not information worth showing.
  const employmentType = rawEmploymentType === 'Other' ? '' : rawEmploymentType;
  const jobLevel = detail?.job?.jobLevel && detail.job.jobLevel !== 'Other' ? detail.job.jobLevel : '';
  const compensation = job.compensation || salaryRange(detail?.compensation);
  const foundDate = job.postedDate ? formatDate(job.postedDate) : '';
  const hasMatch = typeof job.matchScore === 'number';
  const summary = job.summary || job.jobSummary || '';
  const overview = detail?.job?.description || detail?.job?.summary || summary;
  const matchedSkills = job.matchedSkills || [];
  const missingSkills = job.missingSkills || [];
  const matchReasons = nonEmpty(job.matchReasons);
  const applyUrl = job.url || job.jobUrl || job.originalJobUrl || detail?.jobUrl || undefined;
  const applyJob: JobModalJob = { ...job, url: applyUrl };

  // Canonical sections (scraped jobs)
  const additionalPlaces = (detail?.location?.additional || []).map(joinPlace).filter(Boolean);
  const requirements = detail?.requirements;
  const requirementFacts = [
    { label: 'Minimum education', value: requirements?.minimumEducation },
    { label: 'Preferred education', value: requirements?.preferredEducation },
    {
      label: 'Minimum experience',
      value: requirements?.minimumExperienceYears != null ? `${requirements.minimumExperienceYears}+ years` : null,
    },
    {
      label: 'Preferred experience',
      value: requirements?.preferredExperienceYears != null ? `${requirements.preferredExperienceYears}+ years` : null,
    },
  ].filter(fact => fact.value);
  const requiredExperience = nonEmpty(requirements?.requiredExperience);
  const preferredExperience = nonEmpty(requirements?.preferredExperience);
  const certifications = nonEmpty(requirements?.certifications);
  const languages = nonEmpty(requirements?.languages);
  const domainKnowledge = nonEmpty(requirements?.domainKnowledge);
  const hasRequirements =
    requirementFacts.length > 0 ||
    requiredExperience.length > 0 ||
    preferredExperience.length > 0 ||
    certifications.length > 0 ||
    languages.length > 0 ||
    domainKnowledge.length > 0;

  const responsibilityGroups = RESPONSIBILITY_GROUPS
    .map(group => ({ label: group.label, items: nonEmpty(detail?.responsibilities?.[group.key]) }))
    .filter(group => group.items.length > 0);

  const skillBuckets = detail?.skills || {};
  const knownKeys = EXTRACTION_SKILL_KEYS as string[];
  const skillGroups = [...knownKeys, ...Object.keys(skillBuckets).filter(key => !knownKeys.includes(key))]
    .map(key => ({ label: skillCategoryLabel(key), items: nonEmpty(skillBuckets[key]) }))
    .filter(group => group.items.length > 0);

  const salary = salaryRange(detail?.compensation);
  const bonus = extraPay(detail?.compensation?.bonus, 'Bonus offered');
  const equity = extraPay(detail?.compensation?.equity, 'Equity offered');
  const benefits = nonEmpty(detail?.benefits?.benefits);
  const company = detail?.company;
  const hasCompanyInfo = Boolean(company?.description || company?.industry || company?.size || company?.website);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="job-detail-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div
        ref={modalRef}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
      >
        {/* Modal Top Banner */}
        <div className="p-5 sm:p-6 border-b border-slate-200 bg-slate-50/70 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                {companyName}
              </span>
              {location && (
                <>
                  <span>·</span>
                  <span className="text-xs font-medium text-slate-500">
                    {location}
                  </span>
                </>
              )}
            </div>
            <h2 id="job-detail-title" className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
              {jobTitle}
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              {hasMatch && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {job.matchScore}% match
                </span>
              )}
              {workMode && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                  {workMode}
                </span>
              )}
              {employmentType && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                  {employmentType}
                </span>
              )}
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 text-xs text-slate-700">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {hasMatch && <Fact label="Match score" value={`${job.matchScore}%`} />}
            {location && <Fact label="Location" value={location} />}
            {workMode && <Fact label="Work mode" value={workMode} />}
            {employmentType && <Fact label="Employment type" value={employmentType} />}
            {jobLevel && <Fact label="Level" value={jobLevel} />}
            {compensation && <Fact label="Compensation" value={compensation} />}
            {foundDate && <Fact label="Found" value={foundDate} />}
          </div>

          {state.status === 'loading' && (
            <div className="py-10 text-center space-y-3">
              <Loader2 size={24} className="animate-spin text-[#0284C7] mx-auto" />
              <p className="text-xs text-slate-500 font-medium">Loading job details...</p>
            </div>
          )}

          {state.status === 'error' && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0 text-rose-600" />
                <span>Couldn&apos;t load the full job details. {state.message}</span>
              </span>
              <button
                onClick={() => setAttempt(n => n + 1)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw size={12} />
                <span>Retry</span>
              </button>
            </div>
          )}

          {state.status === 'not-found' && (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 mx-auto">
                <Briefcase size={22} />
              </div>
              <h3 className="text-sm font-bold text-slate-900">This job is no longer available</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                It may have been filled or taken down by the employer.
              </p>
            </div>
          )}

          {state.status !== 'loading' && state.status !== 'not-found' && (
            <Section title="Role Overview">
              <p className="leading-relaxed text-slate-600 text-xs whitespace-pre-line">
                {overview || 'No description was returned.'}
              </p>
            </Section>
          )}

          {/* Match: only for jobs that come with match data */}
          {hasMatch && (matchedSkills.length > 0 || missingSkills.length > 0 || matchReasons.length > 0) && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-4">
              {matchReasons.length > 0 && (
                <ul className="space-y-1">
                  {matchReasons.map((reason, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-slate-700">
                      <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-px" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              )}

              {(matchedSkills.length > 0 || missingSkills.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5 mb-2">
                      <CheckCircle2 size={14} className="text-emerald-600" />
                      <span>Your Aligned Competencies</span>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {matchedSkills.length === 0 && <span className="text-[11px] text-slate-400">None listed</span>}
                      {matchedSkills.map((s, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100/70 text-emerald-900 border border-emerald-200"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-2">
                      <Sparkles size={14} className="text-[#0284c7]" />
                      <span>Recommended Skill Additions</span>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {missingSkills.length === 0 && <span className="text-[11px] text-slate-400">None — you cover every listed skill</span>}
                      {missingSkills.map((s, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded text-[11px] font-medium bg-white text-slate-700 border border-slate-200"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {detail && (
            <>
              {(additionalPlaces.length > 0 || detail.location?.relocation || detail.location?.visaSponsorship) && (
                <Section title="Location & Work Mode">
                  <div className="space-y-2 text-slate-600">
                    {additionalPlaces.length > 0 && (
                      <div>
                        <SubHeading>Also offered in</SubHeading>
                        <Chips items={additionalPlaces} />
                      </div>
                    )}
                    {(detail.location?.relocation || detail.location?.visaSponsorship) && (
                      <Chips
                        items={[
                          detail.location?.relocation ? 'Relocation support' : '',
                          detail.location?.visaSponsorship ? 'Visa sponsorship' : '',
                        ].filter(Boolean)}
                      />
                    )}
                  </div>
                </Section>
              )}

              {hasRequirements && (
                <Section title="Requirements">
                  <div className="space-y-4">
                    {requirementFacts.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {requirementFacts.map(fact => (
                          <Fact key={fact.label} label={fact.label} value={fact.value} />
                        ))}
                      </div>
                    )}
                    {requiredExperience.length > 0 && (
                      <div>
                        <SubHeading>Required experience</SubHeading>
                        <BulletList items={requiredExperience} />
                      </div>
                    )}
                    {preferredExperience.length > 0 && (
                      <div>
                        <SubHeading>Preferred experience</SubHeading>
                        <BulletList items={preferredExperience} />
                      </div>
                    )}
                    {certifications.length > 0 && (
                      <div>
                        <SubHeading>Certifications</SubHeading>
                        <Chips items={certifications} />
                      </div>
                    )}
                    {languages.length > 0 && (
                      <div>
                        <SubHeading>Languages</SubHeading>
                        <Chips items={languages} />
                      </div>
                    )}
                    {domainKnowledge.length > 0 && (
                      <div>
                        <SubHeading>Domain knowledge</SubHeading>
                        <Chips items={domainKnowledge} />
                      </div>
                    )}
                  </div>
                </Section>
              )}

              {responsibilityGroups.length > 0 && (
                <Section title="Responsibilities">
                  <div className="space-y-4">
                    {responsibilityGroups.map(group => (
                      <div key={group.label}>
                        {responsibilityGroups.length > 1 && <SubHeading>{group.label}</SubHeading>}
                        <BulletList items={group.items} />
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {skillGroups.length > 0 && (
                <Section title="Skills">
                  <div className="space-y-3">
                    {skillGroups.map(group => (
                      <div key={group.label}>
                        <SubHeading>{group.label}</SubHeading>
                        <Chips items={group.items} />
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {(salary || bonus || equity) && (
                <Section title="Compensation">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {salary && <Fact label="Salary" value={salary} />}
                    {bonus && <Fact label="Bonus" value={bonus} />}
                    {equity && <Fact label="Equity" value={equity} />}
                  </div>
                </Section>
              )}

              {benefits.length > 0 && (
                <Section title="Benefits">
                  <BulletList items={benefits} />
                </Section>
              )}

              {hasCompanyInfo && (
                <Section title={`About ${company?.name || companyName || 'the company'}`}>
                  <div className="space-y-2">
                    {(company?.industry || company?.size) && (
                      <Chips items={[company?.industry || '', company?.size || ''].filter(Boolean)} />
                    )}
                    {company?.description && (
                      <p className="leading-relaxed text-slate-600 whitespace-pre-line">{company.description}</p>
                    )}
                    {company?.website && (
                      <a
                        href={company.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284c7] hover:text-[#0369A1]"
                      >
                        <Globe size={12} />
                        <span>Company website</span>
                      </a>
                    )}
                  </div>
                </Section>
              )}
            </>
          )}
        </div>

        {/* Modal Sticky Footer Actions */}
        <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3">
          {onTailorResume ? (
            <button
              onClick={() => onTailorResume(job)}
              className="px-4 py-2 bg-sky-50 hover:bg-sky-100 text-[#0284c7] text-xs font-semibold rounded-xl border border-sky-200 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles size={14} />
              <span>Tailor My Resume for this Role</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            {state.status !== 'not-found' && (
              <button
                onClick={() => onApply(applyJob)}
                className="px-5 py-2 text-xs font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <span>Apply on job portal</span>
                <ExternalLink size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
