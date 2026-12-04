import type {
  JobAvailability,
  JobAvailabilityChecker,
} from "../../availability/checkAvailability.js";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const SITE_SUFFIX = "— Google Careers";
const SEARCH_PAGE_TITLE = `Jobs search ${SITE_SUFFIX}`;
// Shown in place of the posting once Google takes it down:
// "Job not found.  This job may have been taken down."
const NOT_FOUND_NOTICE = "Job not found.";

/**
 * Google serves a taken-down job URL with HTTP 200: the jobs search page
 * plus a "Job not found." notice. A live job's page is titled with the job.
 * Anything else (bot check, error page, mixed signals) is "unknown".
 */
export function classifyGoogleJobPage(status: number, html: string): JobAvailability {
  if (status === 404 || status === 410) return "expired";
  if (status !== 200) return "unknown";

  const title = html.match(/<title>([^<]*)<\/title>/)?.[1]?.trim();

  if (!title?.endsWith(SITE_SUFFIX)) return "unknown";

  const isSearchPage = title === SEARCH_PAGE_TITLE;
  const saysNotFound = html.includes(NOT_FOUND_NOTICE);

  if (isSearchPage && saysNotFound) return "expired";
  if (!isSearchPage && !saysNotFound) return "open";

  return "unknown";
}

export function createGoogleAvailabilityChecker(
  fetchImpl: FetchLike = fetch,
): JobAvailabilityChecker {
  return {
    async check({ jobUrl }) {
      try {
        const response = await fetchImpl(jobUrl, {
          headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en" },
          redirect: "follow",
          signal: AbortSignal.timeout(30_000),
        });

        return classifyGoogleJobPage(response.status, await response.text());
      } catch {
        return "unknown";
      }
    },
  };
}

export const googleAvailabilityChecker = createGoogleAvailabilityChecker();
