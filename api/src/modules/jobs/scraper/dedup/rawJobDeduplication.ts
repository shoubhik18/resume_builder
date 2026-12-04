/**
 * Platform-agnostic duplicate detection for raw jobs. Two raw jobs are the
 * same posting when they share any of these identities, in this order:
 *
 *   jobUrl          the exact URL
 *   platformJobId   the site's own job id, scoped to the platform
 *                   (catches a renamed URL slug)
 *   contentHash     the normalized posting text (catches a repost of the
 *                   same text under a new id)
 *
 * Used both when saving a scrape and by the cleanup script, so ingestion and
 * cleanup always agree on what a duplicate is.
 */

export type DuplicateKey = "jobUrl" | "platformJobId" | "contentHash";

export interface IncomingRawJob {
  jobUrl: string;
  platform?: string | null;
  platformJobId?: string | null;
  contentHash: string;
}

export interface StoredRawJobIdentity {
  id: string;
  jobUrl: string;
  platform: string | null;
  platformJobId: string | null;
  contentHash: string;
  scrapedAt: Date;
}

export interface IncomingDuplicate<T> {
  candidate: T;
  /** The stored raw job it duplicates; null when it duplicates an earlier job in the same batch. */
  duplicateOf: string | null;
  matchedOn: DuplicateKey;
  /**
   * True when the same site now serves the posting at a different URL: the
   * stored row's link (and site id) should be updated so it stays live.
   */
  refreshUrl: boolean;
}

export interface DuplicateGroup {
  keep: string;
  remove: string[];
  matchedOn: DuplicateKey[];
}

interface IdentityKey {
  key: DuplicateKey;
  value: string;
}

function identityKeys(job: IncomingRawJob): IdentityKey[] {
  const keys: IdentityKey[] = [{ key: "jobUrl", value: `url:${job.jobUrl}` }];

  if (job.platform && job.platformJobId) {
    keys.push({ key: "platformJobId", value: `id:${job.platform}\u0000${job.platformJobId}` });
  }

  keys.push({ key: "contentHash", value: `hash:${job.contentHash}` });

  return keys;
}

export function classifyIncomingRawJobs<T extends IncomingRawJob>(
  candidates: readonly T[],
  stored: readonly StoredRawJobIdentity[],
): { fresh: T[]; duplicates: IncomingDuplicate<T>[] } {
  const seen = new Map<string, { id: string | null; platform: string | null; jobUrl: string }>();

  const remember = (job: IncomingRawJob, id: string | null) => {
    for (const { value } of identityKeys(job)) {
      if (!seen.has(value)) {
        seen.set(value, { id, platform: job.platform ?? null, jobUrl: job.jobUrl });
      }
    }
  };

  stored.forEach((row) => remember(row, row.id));

  const fresh: T[] = [];
  const duplicates: IncomingDuplicate<T>[] = [];

  for (const candidate of candidates) {
    const match = identityKeys(candidate)
      .map(({ key, value }) => ({ key, hit: seen.get(value) }))
      .find(({ hit }) => hit !== undefined);

    if (!match?.hit) {
      fresh.push(candidate);
      remember(candidate, null);
      continue;
    }

    const { hit } = match;

    duplicates.push({
      candidate,
      duplicateOf: hit.id,
      matchedOn: match.key,
      refreshUrl:
        hit.id !== null &&
        hit.platform === (candidate.platform ?? null) &&
        hit.jobUrl !== candidate.jobUrl,
    });
  }

  return { fresh, duplicates };
}

/**
 * Groups stored raw jobs that are copies of one posting (transitively: A~B by
 * site id and B~C by content is one group). Keeps the most recently scraped
 * copy — the one the site currently lists — and marks the rest for removal.
 */
export function groupDuplicateRawJobs(rows: readonly StoredRawJobIdentity[]): DuplicateGroup[] {
  const parent = rows.map((_, index) => index);

  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };

  const firstWithKey = new Map<string, number>();
  const sharedKeys = new Map<string, DuplicateKey>();

  rows.forEach((row, index) => {
    for (const { key, value } of identityKeys(row)) {
      const first = firstWithKey.get(value);

      if (first === undefined) {
        firstWithKey.set(value, index);
      } else {
        parent[find(index)] = find(first);
        sharedKeys.set(value, key);
      }
    }
  });

  const members = new Map<number, number[]>();

  rows.forEach((_, index) => {
    const root = find(index);
    members.set(root, [...(members.get(root) ?? []), index]);
  });

  const newestFirst = (a: StoredRawJobIdentity, b: StoredRawJobIdentity) =>
    b.scrapedAt.getTime() - a.scrapedAt.getTime() || b.id.localeCompare(a.id);

  const groups: DuplicateGroup[] = [];

  for (const indexes of members.values()) {
    if (indexes.length < 2) continue;

    const group = indexes.map((i) => rows[i]!).sort(newestFirst);
    const [keep, ...rest] = group;

    const matchedOn = new Set<DuplicateKey>();
    for (const row of group) {
      for (const { key, value } of identityKeys(row)) {
        if (sharedKeys.get(value) === key) matchedOn.add(key);
      }
    }

    groups.push({
      keep: keep!.id,
      remove: rest.reverse().map((row) => row.id),
      matchedOn: [...matchedOn].sort(),
    });
  }

  return groups.sort((a, b) => a.keep.localeCompare(b.keep));
}
