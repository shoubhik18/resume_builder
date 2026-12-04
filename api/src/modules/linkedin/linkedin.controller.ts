import { Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { linkedinProfileScoreReports, linkedinProfiles, type LinkedinProfile } from '@/db/schema';
import {
  scrapeAndSaveProfile,
  getAllProfiles,
  getProfileById,
  getRecentScrapeJobs,
} from '@/services/linkedin/profile.service';
import { normalizeProfileData } from '@/services/linkedin/profile-data-normalizer.service';
import { generateProfileOptimizations } from '@/services/linkedin/linkedin-optimizer.service';
import {
  generateProfileScoreReport,
  getReportsByProfileId,
  getReportByUuid,
} from '@/services/linkedin/scoring-report.service';
import {
  createResumeLinkedInOptimization,
  getResumeLinkedInOptimization,
  regenerateResumeLinkedInAbout,
  LinkedInResumeServiceError,
} from '@/services/linkedin/resume-optimization.service';

async function assertProfileAccess(profileId: number, userId: string | undefined): Promise<LinkedinProfile | null> {
  const profile = await getProfileById(profileId);
  if (!profile) return null;
  if (profile.userId && userId && profile.userId !== userId) {
    return null;
  }
  if (!profile.userId && userId) {
    const [claimed] = await db
      .update(linkedinProfiles)
      .set({ userId, updatedAt: new Date() })
      .where(eq(linkedinProfiles.id, profileId))
      .returning();
    return claimed ?? { ...profile, userId };
  }
  return profile;
}

export async function scrapeProfileHandler(req: Request, res: Response) {
  const {
    profileUrl,
    targetJobRole = 'Full Stack Developer',
    careerLevel = 'Mid-Level',
    scoringProfile = 'general',
    resumeId,
  } = req.body;
  const userId = res.locals.user?.id;

  try {
    const result = await scrapeAndSaveProfile(profileUrl, userId);

    // Automatically score the profile on initial scrape so frontend gets immediate results
    let scoreReport = null;
    try {
      scoreReport = await generateProfileScoreReport({
        linkedinProfileId: result.profile.id,
        userId,
        targetJobRole,
        careerLevel,
        scoringProfile,
        resumeId,
      });
    } catch (scoreErr) {
      console.warn('[LinkedIn Controller] Auto-scoring warning on scrape:', scoreErr);
    }

    return res.status(200).json({
      success: true,
      jobId: result.jobId,
      runId: result.runId,
      profile: result.profile,
      scoreReport,
    });
  } catch (error: any) {
    console.error('[LinkedIn Controller] Scrape error:', error);
    return res.status(500).json({
      success: false,
      error: error?.message || 'Failed to scrape LinkedIn profile.',
    });
  }
}

export async function generateScoreReportHandler(req: Request, res: Response) {
  try {
    const rawParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const profileIdParam = rawParam ? parseInt(rawParam, 10) : undefined;
    const profileId = profileIdParam || req.body.linkedinProfileId;

    if (!profileId || isNaN(profileId)) {
      return res.status(400).json({
        success: false,
        error: 'A valid linkedinProfileId is required.',
      });
    }

    const {
      targetJobRole = 'Full Stack Developer',
      careerLevel = 'Mid-Level',
      scoringProfile = 'general',
      resumeId,
    } = req.body;
    const userId = res.locals.user?.id;

    const owned = await assertProfileAccess(profileId, userId);
    if (!owned) {
      return res.status(404).json({ success: false, error: 'LinkedIn profile not found.' });
    }

    const report = await generateProfileScoreReport({
      linkedinProfileId: profileId,
      userId,
      targetJobRole,
      careerLevel,
      scoringProfile,
      resumeId,
    });

    return res.status(200).json({
      success: true,
      data: report,
    });
  } catch (error: any) {
    console.error('[LinkedIn Controller] Scoring error:', error);
    return res.status(500).json({
      success: false,
      error: error?.message || 'Failed to generate profile score report.',
    });
  }
}

export async function generateProfileOptimizationHandler(req: Request, res: Response) {
  try {
    const rawParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const profileId = rawParam ? parseInt(rawParam, 10) : NaN;

    if (isNaN(profileId)) {
      return res.status(400).json({ success: false, error: 'A valid profile ID is required.' });
    }

    const userId = res.locals.user?.id;
    const dbProfile = await assertProfileAccess(profileId, userId);

    if (!dbProfile) {
      return res.status(404).json({ success: false, error: 'LinkedIn profile not found.' });
    }

    const { targetJobRole = 'Full Stack Developer', careerLevel = 'Mid-Level' } = req.body;
    const normalized = normalizeProfileData(dbProfile.rawProfileData as Record<string, any>, dbProfile.profileUrl);
    const makeover = await generateProfileOptimizations(normalized, targetJobRole, careerLevel);

    return res.status(200).json({
      success: true,
      data: makeover,
    });
  } catch (error: any) {
    console.error('[LinkedIn Controller] Optimization error:', error);
    return res.status(500).json({
      success: false,
      error: error?.message || 'Failed to generate profile optimizations.',
    });
  }
}

export async function getAllProfilesHandler(req: Request, res: Response) {
  try {
    const userId = res.locals.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const list = await getAllProfiles(userId);
    return res.json(list);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Failed to list profiles' });
  }
}

export async function getProfileByIdHandler(req: Request, res: Response) {
  try {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const id = Number(rawId);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid profile ID' });
    }

    const userId = res.locals.user?.id;
    const profile = await assertProfileAccess(id, userId);
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    return res.json(profile);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Failed to fetch profile' });
  }
}

export async function deleteProfileHandler(req: Request, res: Response) {
  try {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const id = Number(rawId);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, error: 'Invalid profile ID' });
    }

    const userId = res.locals.user?.id;
    const profile = await assertProfileAccess(id, userId);
    if (!profile) {
      return res.status(404).json({ success: false, error: 'Profile not found' });
    }

    await db.delete(linkedinProfiles).where(eq(linkedinProfiles.id, id));

    return res.json({ success: true });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      error: error?.message || 'Failed to delete profile',
    });
  }
}

export async function getProfileReportsHandler(req: Request, res: Response) {
  try {
    const rawParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const profileId = rawParam ? parseInt(rawParam, 10) : NaN;
    if (isNaN(profileId)) {
      return res.status(400).json({ success: false, error: 'Invalid profile ID.' });
    }

    const userId = res.locals.user?.id;
    const profile = await assertProfileAccess(profileId, userId);
    if (!profile) {
      return res.status(404).json({ success: false, error: 'Profile not found.' });
    }

    const reports = await getReportsByProfileId(profileId);
    return res.json({
      success: true,
      data: reports,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      error: error?.message || 'Failed to fetch scoring reports.',
    });
  }
}

export async function getReportByUuidHandler(req: Request, res: Response) {
  try {
    const rawParam = Array.isArray(req.params.reportId) ? req.params.reportId[0] : req.params.reportId;
    const userId = res.locals.user?.id;
    const report = await getReportByUuid(rawParam);
    if (!report) {
      return res.status(404).json({ success: false, error: 'Report not found.' });
    }

    const [record] = await db
      .select({ userId: linkedinProfileScoreReports.userId })
      .from(linkedinProfileScoreReports)
      .where(eq(linkedinProfileScoreReports.reportUuid, rawParam))
      .limit(1);

    if (record?.userId && userId && record.userId !== userId) {
      return res.status(404).json({ success: false, error: 'Report not found.' });
    }

    return res.json({
      success: true,
      data: report,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      error: error?.message || 'Failed to fetch report.',
    });
  }
}

export async function getScrapeJobsHandler(req: Request, res: Response) {
  try {
    const userId = res.locals.user?.id as string | undefined;
    const jobs = await getRecentScrapeJobs(userId);
    return res.json(jobs);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Failed to list jobs' });
  }
}

function resumeIdParam(req: Request): string | undefined {
  const raw = req.params.resumeId;
  return Array.isArray(raw) ? raw[0] : raw;
}

function handleResumeServiceError(res: Response, error: unknown) {
  if (error instanceof LinkedInResumeServiceError) {
    return res.status(error.statusCode).json({
      success: false,
      error: error.message,
    });
  }
  console.error('[LinkedIn] Resume optimization error:', error);
  return res.status(500).json({
    success: false,
    error: error instanceof Error ? error.message : 'Request failed.',
  });
}

export async function getResumeOptimizationHandler(req: Request, res: Response) {
  try {
    const resumeId = resumeIdParam(req);
    const userId = res.locals.user?.id;
    if (!resumeId || !userId) {
      return res.status(400).json({ success: false, error: 'Invalid request.' });
    }
    const data = await getResumeLinkedInOptimization(resumeId, userId);
    return res.json({ success: true, data });
  } catch (error) {
    return handleResumeServiceError(res, error);
  }
}

export async function postResumeOptimizationHandler(req: Request, res: Response) {
  try {
    const resumeId = resumeIdParam(req);
    const userId = res.locals.user?.id;
    if (!resumeId || !userId) {
      return res.status(400).json({ success: false, error: 'Invalid request.' });
    }
    const targetRole = typeof req.body?.targetRole === 'string' ? req.body.targetRole : undefined;
    const data = await createResumeLinkedInOptimization(resumeId, userId, targetRole);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return handleResumeServiceError(res, error);
  }
}

export async function postResumeAboutRegenerateHandler(req: Request, res: Response) {
  try {
    const resumeId = resumeIdParam(req);
    const userId = res.locals.user?.id;
    if (!resumeId || !userId) {
      return res.status(400).json({ success: false, error: 'Invalid request.' });
    }
    const targetRole = typeof req.body?.targetRole === 'string' ? req.body.targetRole : undefined;
    const data = await regenerateResumeLinkedInAbout(resumeId, userId, targetRole);
    return res.json({ success: true, data });
  } catch (error) {
    return handleResumeServiceError(res, error);
  }
}
