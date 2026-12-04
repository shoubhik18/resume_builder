import type { JobOverview, JobSource, RecentJob } from "@/modules/jobs/admin/services/dashboard.service";

/** Job pipeline counts: totalJobs/pendingJobs/completedJobs/failedJobs plus a per-status breakdown. */
export type AdminOverviewStats = JobOverview;

export interface AdminSourcesResponse {
  sources: JobSource[];
  total: number;
}

export interface AdminRecentJobsResponse {
  recentJobs: RecentJob[];
  total: number;
}

export interface AdminUserItem {
  id: string;
  fullName: string;
  email: string;
  role: string;
  createdAt: string;
  resumeCount: number;
}

export interface AdminUserDetail {
  id: string;
  fullName: string;
  email: string;
  role: string;
  createdAt: string;
  resumes: {
    id: string;
    name: string;
    template: string;
    atsScore: number | null;
    createdAt: string;
    updatedAt: string;
  }[];
}
