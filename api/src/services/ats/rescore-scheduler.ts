import { rescoreConfirmedResume } from "@/services/ats/confirmed-ats";
import { syncCanonicalFromDatabase } from "@/services/resume/canonical-sync";

/** Coalesce autosave bursts so one edit does not launch a pile of qualitative ATS calls. */
const RESCORE_DELAY_MS = 60_000;

const timers = new Map<string, ReturnType<typeof setTimeout>>();

export function scheduleBackgroundRescore(resumeId: string): void {
  const existing = timers.get(resumeId);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    timers.delete(resumeId);
    void syncCanonicalFromDatabase(resumeId)
      .then(() => rescoreConfirmedResume(resumeId))
      .catch((err) =>
      console.warn(`[ATS] background rescore failed resumeId=${resumeId}:`, err?.message || err)
    );
  }, RESCORE_DELAY_MS);
  timers.set(resumeId, timer);
}

export function resetBackgroundRescoreForTests(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
}
