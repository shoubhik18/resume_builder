import { eq, desc } from 'drizzle-orm';
import { db } from '@/db';
import { linkedinProfiles, scrapeJobs, LinkedinProfile, ScrapeJob } from '@/db/schema';
import { scrapeLinkedInProfileWithApify } from './apify.service';

export async function scrapeAndSaveProfile(profileUrl: string, userId?: string): Promise<{
  jobId: number;
  runId: string;
  profile: LinkedinProfile;
}> {
  const cleanUrl = profileUrl.trim();

  // 1. Create a pending scrape job record
  const [createdJob] = await db
    .insert(scrapeJobs)
    .values({
      targetUrl: cleanUrl,
      status: 'PENDING',
    })
    .returning();

  try {
    // 2. Execute Apify Scraper Actor
    const { runId, profileData } = await scrapeLinkedInProfileWithApify(cleanUrl);

    // 3. Extract and normalize fields from Apify JSON payload
    const raw = profileData as Record<string, any>;

    const fullName =
      raw.full_name ||
      raw.fullName ||
      raw.display_name ||
      raw.unformatted_full_name ||
      raw.name ||
      [raw.first_name || raw.firstName, raw.last_name || raw.lastName].filter(Boolean).join(' ') ||
      'LinkedIn Member';

    const firstName = raw.first_name || raw.firstName || null;
    const lastName = raw.last_name || raw.lastName || null;

    // Headline (supports profile_headline, headline, raw_job_title, job_title)
    const headline =
      raw.profile_headline ||
      raw.headline ||
      raw.raw_job_title ||
      raw.job_title ||
      raw.title ||
      raw.sub_title ||
      null;

    // Summary / Description / About
    const summary = raw.description || raw.summary || raw.about || null;

    // Profile Picture URL
    const profilePictureUrl =
      raw.profile_picture_url ||
      raw.avatar_url ||
      (Array.isArray(raw.profile_pictures) && raw.profile_pictures[0]?.url) ||
      (Array.isArray(raw.avatar_all_dimensions) && raw.avatar_all_dimensions[0]?.image) ||
      null;

    // Background Picture URL
    const backgroundPicture =
      raw.background_picture ||
      (Array.isArray(raw.background_pictures) && raw.background_pictures[0]?.url) ||
      (Array.isArray(raw.background_picture_all_dimensions) && raw.background_picture_all_dimensions[0]?.image) ||
      null;

    const location =
      raw.location ||
      raw.location_city ||
      raw.address_without_country ||
      raw.location_name ||
      raw.city ||
      null;

    const country =
      raw.country ||
      raw.address_country_only ||
      raw.country_name ||
      null;

    const industry =
      raw.industry ||
      raw.industry_name ||
      raw.company_industry ||
      null;

    const followersCount =
      raw.followers ?? raw.followersCount ?? raw.followers_count ?? raw.follower_count ?? null;
    const connectionsCount =
      raw.connections ?? raw.connectionsCount ?? raw.connections_count ?? raw.connection_count ?? null;

    // Current Company
    const currentCompany =
      raw.currentCompany ||
      raw.current_company ||
      (raw.current_company_name
        ? {
            name: raw.current_company_name,
            link: raw.current_company_linkedin_url || null,
            website: raw.company_website || null,
            image: raw.company_image || null,
            industry: raw.company_industry || null,
          }
        : null);

    // All Experience (supports experience, positionHistory, positions)
    const positionHistory =
      raw.experience ||
      raw.positionHistory ||
      raw.position_history ||
      raw.positions ||
      raw.experiences ||
      null;

    // All Education (supports education, educationHistory, educations)
    const educationHistory =
      raw.education ||
      raw.educationHistory ||
      raw.education_history ||
      raw.educations ||
      null;

    // Skills
    const skills = raw.skills || null;

    // Check if profile already exists in DB
    const [existing] = await db
      .select()
      .from(linkedinProfiles)
      .where(eq(linkedinProfiles.profileUrl, cleanUrl))
      .limit(1);

    let savedProfile: LinkedinProfile;

    if (existing) {
      if (existing.userId && userId && existing.userId !== userId) {
        throw new Error('This LinkedIn profile is linked to another account.');
      }
      const [updated] = await db
        .update(linkedinProfiles)
        .set({
          userId: userId ?? existing.userId ?? null,
          fullName,
          firstName,
          lastName,
          headline,
          summary,
          profilePictureUrl,
          backgroundPicture,
          location,
          country,
          industry,
          followersCount,
          connectionsCount,
          currentCompany,
          positionHistory,
          educationHistory,
          skills,
          rawProfileData: raw,
          updatedAt: new Date(),
        })
        .where(eq(linkedinProfiles.id, existing.id))
        .returning();
      savedProfile = updated;
    } else {
      const [inserted] = await db
        .insert(linkedinProfiles)
        .values({
          userId: userId || null,
          profileUrl: cleanUrl,
          fullName,
          firstName,
          lastName,
          headline,
          summary,
          profilePictureUrl,
          backgroundPicture,
          location,
          country,
          industry,
          followersCount,
          connectionsCount,
          currentCompany,
          positionHistory,
          educationHistory,
          skills,
          rawProfileData: raw,
        })
        .returning();
      savedProfile = inserted;
    }

    // 4. Mark job as COMPLETED
    await db
      .update(scrapeJobs)
      .set({
        status: 'COMPLETED',
        apifyRunId: runId,
        profileId: savedProfile.id,
        completedAt: new Date(),
      })
      .where(eq(scrapeJobs.id, createdJob.id));

    return {
      jobId: createdJob.id,
      runId,
      profile: savedProfile,
    };
  } catch (error: any) {
    const message = error?.message || 'Failed to scrape LinkedIn profile.';

    // Mark job as FAILED
    await db
      .update(scrapeJobs)
      .set({
        status: 'FAILED',
        errorMessage: message,
        completedAt: new Date(),
      })
      .where(eq(scrapeJobs.id, createdJob.id));

    throw error;
  }
}

export async function getAllProfiles(userId: string): Promise<LinkedinProfile[]> {
  if (!userId?.trim()) {
    throw new Error('userId is required');
  }
  return db
    .select()
    .from(linkedinProfiles)
    .where(eq(linkedinProfiles.userId, userId))
    .orderBy(desc(linkedinProfiles.updatedAt))
    .limit(50);
}

export async function getProfileByUserId(userId: string): Promise<LinkedinProfile | null> {
  const [profile] = await db
    .select()
    .from(linkedinProfiles)
    .where(eq(linkedinProfiles.userId, userId))
    .orderBy(desc(linkedinProfiles.updatedAt))
    .limit(1);

  return profile || null;
}

export async function getProfileById(id: number): Promise<LinkedinProfile | null> {
  const [profile] = await db
    .select()
    .from(linkedinProfiles)
    .where(eq(linkedinProfiles.id, id))
    .limit(1);

  return profile || null;
}

export async function getRecentScrapeJobs(userId?: string): Promise<ScrapeJob[]> {
  if (!userId) {
    return db
      .select()
      .from(scrapeJobs)
      .orderBy(desc(scrapeJobs.createdAt))
      .limit(20);
  }

  const rows = await db
    .select({ job: scrapeJobs })
    .from(scrapeJobs)
    .innerJoin(linkedinProfiles, eq(scrapeJobs.profileId, linkedinProfiles.id))
    .where(eq(linkedinProfiles.userId, userId))
    .orderBy(desc(scrapeJobs.createdAt))
    .limit(20);

  return rows.map((row) => row.job);
}
