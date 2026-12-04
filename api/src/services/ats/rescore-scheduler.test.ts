import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/ats/confirmed-ats", () => ({
  rescoreConfirmedResume: vi.fn().mockResolvedValue({ updated: false, score: null, analysis: null }),
}));
vi.mock("@/services/resume/canonical-sync", () => ({
  syncCanonicalFromDatabase: vi.fn().mockResolvedValue(null),
}));

import { rescoreConfirmedResume } from "@/services/ats/confirmed-ats";
import { resetBackgroundRescoreForTests, scheduleBackgroundRescore } from "./rescore-scheduler";

describe("scheduleBackgroundRescore", () => {
  afterEach(() => {
    resetBackgroundRescoreForTests();
    vi.useRealTimers();
    vi.mocked(rescoreConfirmedResume).mockClear();
  });

  it("runs one rescore after a burst of saves", async () => {
    vi.useFakeTimers();
    scheduleBackgroundRescore("resume-1");
    scheduleBackgroundRescore("resume-1");
    scheduleBackgroundRescore("resume-1");
    expect(rescoreConfirmedResume).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(59_000);
    expect(rescoreConfirmedResume).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(rescoreConfirmedResume).toHaveBeenCalledTimes(1);
    expect(rescoreConfirmedResume).toHaveBeenCalledWith("resume-1");
  });
});
