import { eq } from "drizzle-orm";

import { db } from "@/db";
import { linkedinResumeOptimizations } from "@/db/schema";
import { env } from "@/config/env";

import type { StructuredResumeData } from "./structured-resume-types";
import type { FullLinkedInOptimization } from "./types";
import { optimizeHeadline } from "./headlineOptimizer";
import { optimizeAbout } from "./aboutOptimizer";
import { optimizeSkills } from "./skillsOptimizer";
import { optimizeExperience } from "./experienceOptimizer";
import { optimizeProjects } from "./projectsOptimizer";
import { optimizeCertifications } from "./certificationsOptimizer";
import { optimizeEducation } from "./educationOptimizer";

export const generateLinkedInOptimizations = async (
  resumeId: string,
  userId: string,
  structuredData: StructuredResumeData,
  customTargetRole?: string
): Promise<FullLinkedInOptimization> => {
  const startTime = Date.now();
  const targetRole =
    customTargetRole?.trim() ||
    structuredData.experience[0]?.role?.trim() ||
    "Software Engineer";

  const [headline, about, skills, experience, projects, certifications, education] = await Promise.all([
    optimizeHeadline(structuredData, targetRole),
    optimizeAbout(structuredData, targetRole),
    optimizeSkills(structuredData, targetRole),
    optimizeExperience(structuredData, targetRole),
    optimizeProjects(structuredData, targetRole),
    optimizeCertifications(structuredData, targetRole),
    optimizeEducation(structuredData, targetRole),
  ]);

  const overallScore = Math.round(
    headline.score * 0.25 +
      about.score * 0.25 +
      (skills.verifiedSkills.length > 0 ? 90 : 60) * 0.2 +
      (experience.roles.length > 0 ? 95 : 65) * 0.2 +
      (education.education.length > 0 ? 90 : 70) * 0.1
  );

  const effectiveModel = env.openrouterModel || "google/gemini-2.0-flash-001";

  const fullOptimization: FullLinkedInOptimization = {
    targetRole,
    overallScore,
    headline,
    about,
    skills,
    experience,
    projects,
    certifications,
    education,
    model: effectiveModel,
  };

  console.log(
    `[LinkedIn] Resume ${resumeId} optimization completed in ${Date.now() - startTime}ms (score ${overallScore})`
  );

  await db.delete(linkedinResumeOptimizations).where(eq(linkedinResumeOptimizations.resumeId, resumeId));

  await db.insert(linkedinResumeOptimizations).values({
    resumeId,
    userId,
    targetRole,
    headline,
    about,
    skills,
    experience,
    projects,
    certifications,
    education,
    overallScore,
    model: effectiveModel,
    status: "COMPLETED",
  });

  return fullOptimization;
};