/** Normalized job from an India-facing aggregator before persistence. */
export interface IngestedJob {
  source: string;
  externalId: string;
  fingerprint: string;
  title: string;
  company: string;
  location: string;
  description: string;
  applyUrl: string;
  publisher: string;
  skills: string[];
  employmentType?: string;
  workMode?: string;
  compensationText?: string;
  salaryMinInr?: number;
  salaryMaxInr?: number;
  postedAt?: Date;
  rawPayload: unknown;
}

export interface IndiaSearchQuery {
  what: string;
  where: string;
  remote?: boolean;
}

export interface IndiaQueryPlan {
  queryHash: string;
  variants: IndiaSearchQuery[];
}