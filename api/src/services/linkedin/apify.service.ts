import { ApifyClient } from 'apify-client';
import { env } from "@/config/env";

export interface ApifyLinkedInProfileOutput {
  profileUrl?: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  headline?: string;
  summary?: string;
  location?: string;
  country?: string;
  industry?: string;
  followersCount?: number;
  connectionsCount?: number;
  currentCompany?: Record<string, unknown> | null;
  positionHistory?: Array<Record<string, unknown>> | null;
  educationHistory?: Array<Record<string, unknown>> | null;
  skills?: string[] | null;
  [key: string]: unknown;
}

export interface ScrapeResult {
  runId: string;
  profileData: ApifyLinkedInProfileOutput;
}

export async function scrapeLinkedInProfileWithApify(profileUrl: string): Promise<ScrapeResult> {
  const rawToken = process.env.APIFY_API_TOKEN || env.apifyApiToken || '';
  const token = rawToken.replace(/["']/g, '').trim();

  if (!token || token === 'your_apify_api_token_here' || token.startsWith('your_apify')) {
    throw new Error(
      'APIFY_API_TOKEN is not configured or still has the placeholder. Please set a valid Apify API Token in backend/.env'
    );
  }

  const client = new ApifyClient({
    token,
  });

  const cleanUrl = profileUrl.trim();

  // Call the actor data-slayer/linkedin-profile-scraper
  const run = await client.actor('data-slayer/linkedin-profile-scraper').call({
    linkedin_urls: [cleanUrl],
    profileUrls: [cleanUrl],
  });

  if (!run || !run.defaultDatasetId) {
    throw new Error(`Apify actor run did not return a valid dataset ID (Status: ${run?.status})`);
  }

  const dataset = await client.dataset(run.defaultDatasetId).listItems();

  if (!dataset.items || dataset.items.length === 0) {
    throw new Error('Apify actor completed successfully but returned no profile data for this URL.');
  }

  return {
    runId: run.id,
    profileData: dataset.items[0] as unknown as ApifyLinkedInProfileOutput,
  };
}
