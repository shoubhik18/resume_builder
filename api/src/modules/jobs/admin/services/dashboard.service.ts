import { PG_UNDEFINED_TABLE, pgErrorCode } from "../../utils/pgError.js";
import { countIngestedBySource } from "../../ingestion/ingestedJob.repository.js";
import { dashboardRepository } from "../repositories/dashboard.repository.js";

type RawJobStatus = "PENDING" | "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";

/** Raw jobs per pipeline status. QUEUED and PROCESSING count as pending in the totals. */
export interface PipelineBreakdown {
  pending: number;
  queued: number;
  processing: number;
  completed: number;
  failed: number;
}

/** GET /admin/overview: the web app's AdminOverview plus pipeline detail. */
export interface JobOverview {
  totalJobs: number;
  pendingJobs: number;
  completedJobs: number;
  failedJobs: number;
  breakdown: PipelineBreakdown;
  processedJobs: number;
  embeddedChunks: number;
  /** Live India aggregator cache (Adzuna / JSearch / Apify). */
  ingestedJobs?: number;
  ingestedBySource?: Record<string, number>;
}

export interface JobSource extends PipelineBreakdown {
  source: string;
  count: number;
}

export interface RecentJob {
  id: string;
  jobTitle: string;
  companyName: string;
  platform: string;
  /** The web app's three states: QUEUED and PROCESSING are reported as PENDING. */
  status: "PENDING" | "COMPLETED" | "FAILED";
  /** Exact pipeline status. */
  pipelineStatus: RawJobStatus;
  scrapedAt: string;
}

function emptyBreakdown(): PipelineBreakdown {
  return { pending: 0, queued: 0, processing: 0, completed: 0, failed: 0 };
}

function add(breakdown: PipelineBreakdown, status: RawJobStatus, count: number) {
  const key = status.toLowerCase() as keyof PipelineBreakdown;
  breakdown[key] += count;
}

function pendingTotal(breakdown: PipelineBreakdown): number {
  return breakdown.pending + breakdown.queued + breakdown.processing;
}

export function displayStatus(status: RawJobStatus): RecentJob["status"] {
  return status === "COMPLETED" || status === "FAILED" ? status : "PENDING";
}

/**
 * When the job tables do not exist yet (pgvector missing or migrations not
 * applied), the admin dashboard shows zeros instead of failing.
 */
async function orEmpty<T>(query: () => Promise<T>, empty: T): Promise<T> {
  try {
    return await query();
  } catch (error) {
    if (pgErrorCode(error) !== PG_UNDEFINED_TABLE) throw error;
    console.warn("Job tables are missing; run `npm run db:migrate`. Showing empty job stats.");
    return empty;
  }
}

class DashboardService {
  async getOverview(): Promise<JobOverview> {
    const [byStatus, processedJobs, embeddedChunks] = await orEmpty(
      () =>
        Promise.all([
          dashboardRepository.countRawJobsByStatus(),
          dashboardRepository.countJobs(),
          dashboardRepository.countJobEmbeddings(),
        ]),
      [[], 0, 0] as [Array<{ status: RawJobStatus; count: number }>, number, number],
    );

    const breakdown = emptyBreakdown();
    for (const row of byStatus) add(breakdown, row.status, row.count);

    let ingestedBySource: Record<string, number> = {};
    try {
      ingestedBySource = await countIngestedBySource();
    } catch {
      ingestedBySource = {};
    }
    const ingestedJobs = Object.values(ingestedBySource).reduce((sum, n) => sum + n, 0);

    return {
      totalJobs: pendingTotal(breakdown) + breakdown.completed + breakdown.failed + ingestedJobs,
      pendingJobs: pendingTotal(breakdown),
      completedJobs: breakdown.completed + ingestedJobs,
      failedJobs: breakdown.failed,
      breakdown,
      processedJobs,
      embeddedChunks,
      ingestedJobs,
      ingestedBySource,
    };
  }

  async getSources(): Promise<{ sources: JobSource[]; total: number }> {
    const rows = await orEmpty(() => dashboardRepository.countRawJobsByPlatformAndStatus(), []);

    const bySource = new Map<string, JobSource>();
    for (const row of rows) {
      const source = row.platform ?? "Unknown";
      const item = bySource.get(source) ?? { source, count: 0, ...emptyBreakdown() };
      item.count += row.count;
      add(item, row.status, row.count);
      bySource.set(source, item);
    }

    const sources = [...bySource.values()].sort((a, b) => b.count - a.count);
    return { sources, total: sources.length };
  }

  async getRecentJobs(limit = 20): Promise<{ recentJobs: RecentJob[]; total: number }> {
    const rows = await orEmpty(() => dashboardRepository.findRecent(limit), []);

    const recentJobs = rows.map((row) => ({
      id: row.id,
      jobTitle: row.jobTitle,
      companyName: row.companyName,
      platform: row.platform ?? "Unknown",
      status: displayStatus(row.status),
      pipelineStatus: row.status,
      scrapedAt: row.scrapedAt.toISOString(),
    }));
    return { recentJobs, total: recentJobs.length };
  }
}

export const dashboardService = new DashboardService();
