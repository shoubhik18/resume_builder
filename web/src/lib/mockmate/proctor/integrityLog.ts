import type { EndReason, IntegrityEvent } from "./types";

export type { EndReason };

/**
 * Keeps each round's integrity events on this device as well as sending them to the server. The
 * report uses the server's copy and falls back to this one (for example when a batch never arrived).
 *
 * Everything is in one localStorage key, newest first, capped at MAX_RECORDS. It must survive a new
 * tab, because students often open a report later from the dashboard. Storage can be missing, full
 * or blocked, so every read and write is guarded: a failed save never breaks the round.
 */

export interface IntegrityRecord {
  sessionId: string;
  strictMode: boolean;
  /** ISO 8601, UTC. */
  consentedAt: string;
  endReason?: EndReason;
  events: IntegrityEvent[];
}

interface StoredRecord extends IntegrityRecord {
  /** Epoch ms, used to drop the oldest records. */
  savedAt: number;
}

interface StoredLog {
  version: 1;
  records: StoredRecord[];
}

export const INTEGRITY_STORAGE_KEY = "mockmate:integrity";
export const MAX_RECORDS = 20;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is StoredRecord {
  const record = value as StoredRecord | null;
  return (
    !!record &&
    typeof record.sessionId === "string" &&
    typeof record.strictMode === "boolean" &&
    typeof record.consentedAt === "string" &&
    typeof record.savedAt === "number" &&
    Array.isArray(record.events)
  );
}

function readLog(storage: StorageLike): StoredRecord[] {
  try {
    const raw = storage.getItem(INTEGRITY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<StoredLog>;
    return parsed?.version === 1 && Array.isArray(parsed.records) ? parsed.records.filter(isRecord) : [];
  } catch {
    return [];
  }
}

/** Saves or replaces the record for its session. */
export function saveIntegrityRecord(
  record: IntegrityRecord,
  options: { storage?: StorageLike | null; now?: () => number } = {},
): void {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  if (!storage) return;
  const others = readLog(storage).filter(existing => existing.sessionId !== record.sessionId);
  const saved: StoredRecord = { ...record, savedAt: (options.now ?? Date.now)() };
  const log: StoredLog = { version: 1, records: [saved, ...others].slice(0, MAX_RECORDS) };
  try {
    storage.setItem(INTEGRITY_STORAGE_KEY, JSON.stringify(log));
  } catch {
    // Full or blocked: the round goes on without a saved log.
  }
}

export function loadIntegrityRecord(
  sessionId: string,
  options: { storage?: StorageLike | null } = {},
): IntegrityRecord | null {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  if (!storage) return null;
  const found = readLog(storage).find(record => record.sessionId === sessionId);
  if (!found) return null;
  const { savedAt: _savedAt, ...record } = found;
  return record;
}
