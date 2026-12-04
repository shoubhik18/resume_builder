import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import {
  achievements,
  certifications,
  education,
  experiences,
  personalInformation,
  projects,
  resumeVersions,
  resumes,
  skills,
} from "@/db/schema";
import { planTable, uniqueConstraintSql } from "@/db/schema-sync";
import { CanonicalResumeSchema } from "@/services/resume/canonical-resume";
import { prepareReviewedCanonical } from "@/services/resume/apply-reviewed-resume";
import { confirmReviewedExperienceLevel, readReviewSnapshot, saveReviewedCanonical } from "@/services/resume/review-save";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const SUMMARY = "Software developer with 4 years of product experience.";

const tables = [resumes, personalInformation, experiences, education, skills, projects, certifications, achievements, resumeVersions];

let client: PGlite;
let database: ReturnType<typeof drizzle>;

beforeAll(async () => {
  client = new PGlite();
  database = drizzle(client);
  for (const table of tables) {
    const plan = planTable(table);
    await client.exec(plan.createSql);
    for (const unique of plan.uniques) {
      await client.exec(uniqueConstraintSql(plan.name, unique));
    }
  }
});

function canonicalWith(summary: string, extras: Record<string, unknown> = {}) {
  const prepared = prepareReviewedCanonical(
    {
      professional_summary: { raw_text: summary },
      certifications: [{ name: "AWS", issuer: "Amazon", date: "Jun 2024", credential_id: "AWS-1", credential_url: "https://example.com/aws" }],
      achievements: [{ title: "Hackathon", description: "Won the campus round.", date: "2023", organization: "Northwind" }],
      ...extras,
    },
    { summary },
  );
  if (!prepared.ok) throw new Error(prepared.error);
  return CanonicalResumeSchema.parse(prepared.canonical);
}

async function insertResume(id: string, canonical: ReturnType<typeof canonicalWith>, score: { atsScore?: number | null; experienceLevel?: string | null } = {}) {
  await database.insert(resumes).values({
    id,
    userId: USER_ID,
    name: "Casey Morgan",
    professionalSummary: canonical.professional_summary?.raw_text ?? null,
    canonicalResume: canonical,
  });
  const normalized = await saveReviewedCanonical(database, id, { summary: canonical.professional_summary?.raw_text || SUMMARY });
  if (!normalized.ok) throw new Error(normalized.error);
  await database.delete(resumeVersions).where(eq(resumeVersions.resumeId, id));
  if (typeof score.atsScore === "number" || score.experienceLevel) {
    await database.update(resumes).set({
      atsScore: score.atsScore ?? null,
      experienceLevel: score.experienceLevel ?? null,
      experienceLevelConfirmedAt: score.experienceLevel ? new Date("2026-01-01T00:00:00Z") : null,
    }).where(eq(resumes.id, id));
  }
}

function failingChildren(base: typeof database) {
  return {
    select: base.select.bind(base),
    transaction: (callback: (tx: unknown) => Promise<unknown>) =>
      base.transaction(async (tx) => {
        const wrapped = new Proxy(tx as object, {
          get(target, prop, receiver) {
            if (prop === "delete") return () => { throw new Error("child write failed"); };
            const value = Reflect.get(target, prop, receiver);
            return typeof value === "function" ? value.bind(target) : value;
          },
        });
        return callback(wrapped);
      }),
  };
}

describe("review persistence", () => {
  it("saves certifications and achievements on the same resume", async () => {
    const id = "22222222-2222-4222-8222-222222222222";
    await insertResume(id, canonicalWith(SUMMARY));
    const saved = await saveReviewedCanonical(database, id, {
      summary: SUMMARY,
      certifications: [{ name: "GCP", issuingOrganization: "Google", issueDate: "Jan 2025", credentialId: "GCP-9", credentialUrl: "https://example.com/gcp" }],
      achievements: [{ title: "Patent", description: "Filed a workflow patent.", date: "2024", organization: "Harbor" }],
    });
    expect(saved.ok).toBe(true);
    const fresh = await readReviewSnapshot(database, id);
    expect(fresh?.resume.id).toBe(id);
    expect(fresh?.resume.canonicalResume.certifications[0].name).toBe("GCP");
    expect(fresh?.resume.canonicalResume.achievements[0].title).toBe("Patent");
    expect(fresh?.certifications.map((row) => row.name)).toEqual(["GCP"]);
    expect(fresh?.achievements.map((row) => row.title)).toEqual(["Patent"]);
  });

  it("leaves stored certifications in place when the review omits them", async () => {
    const id = "33333333-3333-4333-8333-333333333333";
    await insertResume(id, canonicalWith(SUMMARY));
    const saved = await saveReviewedCanonical(database, id, { summary: "Software developer with 5 years of product experience." });
    expect(saved.ok).toBe(true);
    const fresh = await readReviewSnapshot(database, id);
    expect(fresh?.resume.canonicalResume.certifications[0].name).toBe("AWS");
    expect(fresh?.certifications.map((row) => row.name)).toEqual(["AWS"]);
    expect(fresh?.achievements.map((row) => row.title)).toEqual(["Hackathon"]);
  });

  it("archives a changed scored resume and does not keep the old score as current", async () => {
    const id = "44444444-4444-4444-8444-444444444444";
    await insertResume(id, canonicalWith(SUMMARY), { atsScore: 82, experienceLevel: "senior" });
    const saved = await saveReviewedCanonical(database, id, { summary: "Software developer with 5 years of product experience." });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.score).toBeNull();
    expect(saved.previousConfirmedScore).toBe(82);
    expect(saved.scoreStatus).toBe("awaiting_confirmation");
    const fresh = await readReviewSnapshot(database, id);
    expect(fresh?.resume.atsScore).toBeNull();
    expect(fresh?.resume.experienceLevel).toBeNull();
    const versions = await database.select().from(resumeVersions).where(eq(resumeVersions.resumeId, id));
    expect(versions).toHaveLength(1);
    expect(versions[0].label).toBe("Before review save");
    const snapshot = JSON.parse(versions[0].snapshot);
    expect(snapshot.resume.atsScore).toBe(82);
    expect(snapshot.resume.experienceLevel).toBe("senior");
    expect(fresh?.resume.atsAnalysis.previousConfirmedScore).toBe(82);
    expect(fresh?.resume.atsScore).not.toBe(82);
  });

  it("leaves the score and level in place when the canonical does not change", async () => {
    const id = "55555555-5555-4555-8555-555555555555";
    const canonical = canonicalWith(SUMMARY);
    await insertResume(id, canonical, { atsScore: 82, experienceLevel: "senior" });
    const saved = await saveReviewedCanonical(database, id, { summary: SUMMARY });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.changed).toBe(false);
    expect(saved.score).toBe(82);
    expect(saved.experienceLevel).toBe("senior");
    expect(saved.scoreStatus).toBe("confirmed");
    const versions = await database.select().from(resumeVersions).where(eq(resumeVersions.resumeId, id));
    expect(versions).toHaveLength(0);
  });

  it("rolls back the canonical, score, and level when a child write fails", async () => {
    const id = "66666666-6666-4666-8666-666666666666";
    const canonical = canonicalWith(SUMMARY);
    await insertResume(id, canonical, { atsScore: 82, experienceLevel: "senior" });
    const saved = await saveReviewedCanonical(failingChildren(database), id, {
      summary: "Software developer with 5 years of product experience.",
    });
    expect(saved.ok).toBe(false);
    const fresh = await readReviewSnapshot(database, id);
    expect(fresh?.resume.canonicalResume.professional_summary.raw_text).toBe(SUMMARY);
    expect(fresh?.resume.atsScore).toBe(82);
    expect(fresh?.resume.experienceLevel).toBe("senior");
  });

  it("does not confirm a level when scoring fails after the content save", async () => {
    const id = "77777777-7777-4777-8777-777777777777";
    await insertResume(id, canonicalWith(SUMMARY), { atsScore: 82, experienceLevel: "senior" });
    const saved = await confirmReviewedExperienceLevel(
      database,
      id,
      "entry",
      { summary: "Software developer with 5 years of product experience." },
      async () => { throw new Error("scorer failed"); },
    );
    expect(saved.ok).toBe(false);
    if (saved.ok) return;
    expect(saved.score).toBeNull();
    expect(saved.scoreStatus).toBe("awaiting_confirmation");
    const fresh = await readReviewSnapshot(database, id);
    expect(fresh?.resume.experienceLevel).toBeNull();
    expect(fresh?.resume.atsScore).toBeNull();
    expect(fresh?.resume.experienceLevelConfirmedAt).toBeNull();
  });

  it("does not wipe stored jobs when review sends empty experience array", async () => {
    const id = "99999999-9999-4999-8999-999999999999";
    const jobCanon = prepareReviewedCanonical(
      { professional_summary: { raw_text: SUMMARY } },
      {
        summary: SUMMARY,
        experience: [{
          company: "Acme Pvt Ltd",
          jobTitle: "Software Developer",
          employmentType: "Full-time",
          startDate: "Jan 2023",
          endDate: "Dec 2023",
          responsibilities: ["Built a billing module used by 200 customers"],
        }],
      },
    );
    if (!jobCanon.ok) throw new Error(jobCanon.error);
    await database.insert(resumes).values({
      id,
      userId: USER_ID,
      name: "Casey Morgan",
      professionalSummary: SUMMARY,
      canonicalResume: jobCanon.canonical,
    });
    const mapped = await saveReviewedCanonical(database, id, {
      summary: SUMMARY,
      experience: [{
        company: "Acme Pvt Ltd",
        jobTitle: "Software Developer",
        employmentType: "Full-time",
        startDate: "Jan 2023",
        endDate: "Dec 2023",
        responsibilities: ["Built a billing module used by 200 customers"],
      }],
    });
    if (!mapped.ok) throw new Error(mapped.error);
    const saved = await saveReviewedCanonical(database, id, { summary: SUMMARY, experience: [] });
    expect(saved.ok).toBe(true);
    const fresh = await readReviewSnapshot(database, id);
    expect(fresh?.experiences.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(fresh?.resume.canonicalResume)).toContain("Built a billing module");
  });

  it("writes the confirmed level and the score from the persisted canonical", async () => {
    const id = "88888888-8888-4888-8888-888888888888";
    await insertResume(id, canonicalWith(SUMMARY));
    const saved = await confirmReviewedExperienceLevel(
      database,
      id,
      "entry",
      {
        summary: SUMMARY,
        certifications: [{ name: "GCP", issuingOrganization: "Google", issueDate: "Jan 2025", credentialId: "GCP-9", credentialUrl: "https://example.com/gcp" }],
      },
      async (snapshot) => {
        expect(snapshot.resume.id).toBe(id);
        expect(snapshot.resume.canonicalResume.certifications[0].name).toBe("GCP");
        return { overallScore: snapshot.resume.canonicalResume.certifications[0].name.length, aiEvaluation: "unavailable" };
      },
    );
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.score).toBe(3);
    expect(saved.scoreStatus).toBe("confirmed");
    expect(saved.experienceLevel).toBe("entry");
    const fresh = await readReviewSnapshot(database, id);
    expect(fresh?.resume.id).toBe(id);
    expect(fresh?.resume.atsScore).toBe(3);
    expect(fresh?.resume.experienceLevel).toBe("entry");
    expect(fresh?.resume.canonicalResume.certifications[0].name).toBe("GCP");
  });
});
