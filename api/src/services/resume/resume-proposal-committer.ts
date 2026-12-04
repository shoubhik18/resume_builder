import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  achievements,
  certifications,
  education,
  experiences,
  personalInformation,
  projects,
  resumes,
  resumeVersions,
  skills,
} from "@/db/schema";
import { rescoreConfirmedResume } from "@/services/ats/confirmed-ats";
import { getResumeSnapshot } from "./resume-snapshot";
import { ALLOWED_MUTATION_PATHS, ResumeProposal } from "@/agents/resume-assistant-types";

export interface CommitResult {
  success: boolean;
  newSnapshot: any;
  newAtsScore: number | null;
  message: string;
}

export interface CommitOptions {
  force?: boolean;
}

export async function commitResumeProposal(
  resumeId: string,
  proposal: ResumeProposal,
  userId: string,
  options?: CommitOptions
): Promise<CommitResult> {
  // 1. Fetch current resume to check ownership and optimistic lock
  const [resume] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, resumeId), eq(resumes.userId, userId)))
    .limit(1);

  if (!resume) {
    throw new Error("RESUME_NOT_FOUND");
  }

  // 2. Concurrency Version Check
  const currentVersion = resume.updatedAt
    ? new Date(resume.updatedAt).toISOString()
    : new Date(resume.createdAt).toISOString();

  if (proposal.baseVersion && currentVersion !== proposal.baseVersion && !options?.force) {
    throw new Error("VERSION_CONFLICT");
  }

  // 3. Security: Whitelist field verification
  const allowedFields = ALLOWED_MUTATION_PATHS[proposal.section] || [];
  const sanitizedPayload: Record<string, any> = {};
  for (const [key, value] of Object.entries(proposal.payload)) {
    if (allowedFields.includes(key)) {
      sanitizedPayload[key] = value;
    }
  }

  // Clone canonicalResume if present so we can keep it synchronized
  let canonicalResume = resume.canonicalResume ? JSON.parse(JSON.stringify(resume.canonicalResume)) : null;

  // 4. Apply DB Mutation based on section & action
  const { section, action, realDbId, targetId } = proposal;

  if (section === "personalInfo") {
    const [existingPersonal] = await db
      .select({ id: personalInformation.id })
      .from(personalInformation)
      .where(eq(personalInformation.resumeId, resumeId))
      .limit(1);

    if (existingPersonal) {
      await db
        .update(personalInformation)
        .set({ ...sanitizedPayload, updatedAt: new Date() })
        .where(eq(personalInformation.id, existingPersonal.id));
    } else {
      await db.insert(personalInformation).values({
        resumeId,
        ...sanitizedPayload,
      });
    }

    if (canonicalResume) {
      canonicalResume.contact_information = {
        ...canonicalResume.contact_information,
        full_name: sanitizedPayload.fullName ? { value: sanitizedPayload.fullName } : canonicalResume.contact_information?.full_name,
        email: sanitizedPayload.email ? { value: sanitizedPayload.email } : canonicalResume.contact_information?.email,
        phone: sanitizedPayload.phone ? { value: sanitizedPayload.phone } : canonicalResume.contact_information?.phone,
        location: sanitizedPayload.location ? { value: sanitizedPayload.location } : canonicalResume.contact_information?.location,
        linkedin: sanitizedPayload.linkedin ? { value: sanitizedPayload.linkedin } : canonicalResume.contact_information?.linkedin,
        github: sanitizedPayload.github ? { value: sanitizedPayload.github } : canonicalResume.contact_information?.github,
        portfolio: sanitizedPayload.portfolio ? { value: sanitizedPayload.portfolio } : canonicalResume.contact_information?.portfolio,
      };
    }
  } else if (section === "professionalSummary") {
    const summaryText =
      sanitizedPayload.professionalSummary || sanitizedPayload.text || "";
    await db
      .update(resumes)
      .set({ professionalSummary: summaryText, updatedAt: new Date() })
      .where(eq(resumes.id, resumeId));

    if (canonicalResume) {
      if (!canonicalResume.professional_summary) canonicalResume.professional_summary = {};
      canonicalResume.professional_summary.raw_text = summaryText;
    }
  } else if (section === "skills") {
    if (action === "ADD_ITEM") {
      await db.insert(skills).values({
        resumeId,
        name: String(sanitizedPayload.name || "").trim(),
        category: String(sanitizedPayload.category || "Technical Skills").trim(),
      });
      if (canonicalResume) {
        if (!canonicalResume.skills) canonicalResume.skills = { normalized: [], categorized: {} };
        if (!Array.isArray(canonicalResume.skills.normalized)) canonicalResume.skills.normalized = [];
        canonicalResume.skills.normalized.push(sanitizedPayload.name);
        const cat = sanitizedPayload.category || "Technical Skills";
        if (!canonicalResume.skills.categorized) canonicalResume.skills.categorized = {};
        if (!canonicalResume.skills.categorized[cat]) canonicalResume.skills.categorized[cat] = [];
        canonicalResume.skills.categorized[cat].push(sanitizedPayload.name);
      }
    } else if (action === "UPDATE_ITEM" && realDbId) {
      await db
        .update(skills)
        .set({ ...sanitizedPayload, updatedAt: new Date() })
        .where(and(eq(skills.id, realDbId), eq(skills.resumeId, resumeId)));
    } else if (action === "DELETE_ITEM" && realDbId) {
      await db
        .delete(skills)
        .where(and(eq(skills.id, realDbId), eq(skills.resumeId, resumeId)));
    }
  } else if (section === "experiences") {
    if (action === "ADD_ITEM") {
      await db.insert(experiences).values({
        resumeId,
        jobTitle: String(sanitizedPayload.jobTitle || "Job Title").trim(),
        company: String(sanitizedPayload.company || "Company").trim(),
        location: sanitizedPayload.location ? String(sanitizedPayload.location).trim() : null,
        description: sanitizedPayload.description ? String(sanitizedPayload.description).trim() : null,
        startDate: sanitizedPayload.startDate ? new Date(sanitizedPayload.startDate) : null,
        endDate: sanitizedPayload.endDate ? new Date(sanitizedPayload.endDate) : null,
        currentlyWorking: Boolean(sanitizedPayload.currentlyWorking),
      });

      if (canonicalResume) {
        if (!Array.isArray(canonicalResume.professional_experience)) canonicalResume.professional_experience = [];
        canonicalResume.professional_experience.push({
          job_title: sanitizedPayload.jobTitle,
          company: sanitizedPayload.company,
          location: sanitizedPayload.location,
          dates: sanitizedPayload.startDate && sanitizedPayload.endDate ? `${sanitizedPayload.startDate} – ${sanitizedPayload.endDate}` : sanitizedPayload.startDate || null,
          current_status: Boolean(sanitizedPayload.currentlyWorking),
          responsibilities: sanitizedPayload.description ? sanitizedPayload.description.split("\n") : [],
        });
      }
    } else if (action === "UPDATE_ITEM") {
      if (realDbId && !realDbId.startsWith("exp_can_")) {
        const updateData: any = { ...sanitizedPayload, updatedAt: new Date() };
        if (updateData.startDate) updateData.startDate = new Date(updateData.startDate);
        if (updateData.endDate) updateData.endDate = new Date(updateData.endDate);

        await db
          .update(experiences)
          .set(updateData)
          .where(and(eq(experiences.id, realDbId), eq(experiences.resumeId, resumeId)));
      }

      if (canonicalResume && Array.isArray(canonicalResume.professional_experience)) {
        const idx = realDbId?.startsWith("exp_can_")
          ? parseInt(realDbId.replace("exp_can_", ""), 10)
          : targetId?.startsWith("exp_")
          ? parseInt(targetId.replace("exp_", ""), 10) - 1
          : 0;

        if (canonicalResume.professional_experience[idx]) {
          const item = canonicalResume.professional_experience[idx];
          if (sanitizedPayload.jobTitle) item.job_title = sanitizedPayload.jobTitle;
          if (sanitizedPayload.company) item.company = sanitizedPayload.company;
          if (sanitizedPayload.location) item.location = sanitizedPayload.location;
          if (sanitizedPayload.startDate || sanitizedPayload.endDate) {
            item.dates = `${sanitizedPayload.startDate || ""} – ${sanitizedPayload.currentlyWorking ? "Present" : sanitizedPayload.endDate || "Present"}`;
          }
          if (sanitizedPayload.description) {
            item.description = sanitizedPayload.description;
            item.responsibilities = sanitizedPayload.description.split("\n").map((s: string) => s.trim()).filter(Boolean);
          }
        }
      }
    } else if (action === "DELETE_ITEM") {
      if (realDbId && !realDbId.startsWith("exp_can_")) {
        await db
          .delete(experiences)
          .where(and(eq(experiences.id, realDbId), eq(experiences.resumeId, resumeId)));
      }
      if (canonicalResume && Array.isArray(canonicalResume.professional_experience)) {
        const idx = realDbId?.startsWith("exp_can_")
          ? parseInt(realDbId.replace("exp_can_", ""), 10)
          : targetId?.startsWith("exp_")
          ? parseInt(targetId.replace("exp_", ""), 10) - 1
          : -1;
        if (idx >= 0 && idx < canonicalResume.professional_experience.length) {
          canonicalResume.professional_experience.splice(idx, 1);
        }
      }
    }
  } else if (section === "internships") {
    if (action === "ADD_ITEM") {
      await db.insert(experiences).values({
        resumeId,
        jobTitle: `${String(sanitizedPayload.role || "Intern").trim()} (Intern)`,
        company: String(sanitizedPayload.company || "Company").trim(),
        location: sanitizedPayload.location ? String(sanitizedPayload.location).trim() : null,
        description: sanitizedPayload.description ? String(sanitizedPayload.description).trim() : null,
        startDate: sanitizedPayload.startDate ? new Date(sanitizedPayload.startDate) : null,
        endDate: sanitizedPayload.endDate ? new Date(sanitizedPayload.endDate) : null,
      });

      if (canonicalResume) {
        if (!Array.isArray(canonicalResume.internship_experience)) canonicalResume.internship_experience = [];
        canonicalResume.internship_experience.push({
          role: sanitizedPayload.role || "Intern",
          company: sanitizedPayload.company || "Organization",
          dates: sanitizedPayload.dates || (sanitizedPayload.startDate && sanitizedPayload.endDate ? `${sanitizedPayload.startDate} – ${sanitizedPayload.endDate}` : null),
          responsibilities: sanitizedPayload.description ? sanitizedPayload.description.split("\n") : [],
        });
      }
    } else if (action === "UPDATE_ITEM") {
      if (realDbId && !realDbId.startsWith("intern_can_")) {
        const updateData: any = { updatedAt: new Date() };
        if (sanitizedPayload.role) updateData.jobTitle = `${sanitizedPayload.role} (Intern)`;
        if (sanitizedPayload.company) updateData.company = sanitizedPayload.company;
        if (sanitizedPayload.description) updateData.description = sanitizedPayload.description;
        if (sanitizedPayload.startDate) updateData.startDate = new Date(sanitizedPayload.startDate);
        if (sanitizedPayload.endDate) updateData.endDate = new Date(sanitizedPayload.endDate);

        await db
          .update(experiences)
          .set(updateData)
          .where(and(eq(experiences.id, realDbId), eq(experiences.resumeId, resumeId)));
      }

      if (canonicalResume && Array.isArray(canonicalResume.internship_experience)) {
        const idx = realDbId?.startsWith("intern_can_")
          ? parseInt(realDbId.replace("intern_can_", ""), 10)
          : targetId?.startsWith("intern_")
          ? parseInt(targetId.replace("intern_", ""), 10) - 1
          : 0;

        if (canonicalResume.internship_experience[idx]) {
          const item = canonicalResume.internship_experience[idx];
          if (sanitizedPayload.role) item.role = sanitizedPayload.role;
          if (sanitizedPayload.company) item.company = sanitizedPayload.company;
          if (sanitizedPayload.dates) item.dates = sanitizedPayload.dates;
          if (sanitizedPayload.description) {
            item.description = sanitizedPayload.description;
            item.responsibilities = sanitizedPayload.description.split("\n").map((s: string) => s.trim()).filter(Boolean);
          }
        }
      }
    } else if (action === "DELETE_ITEM") {
      if (realDbId && !realDbId.startsWith("intern_can_")) {
        await db
          .delete(experiences)
          .where(and(eq(experiences.id, realDbId), eq(experiences.resumeId, resumeId)));
      }
      if (canonicalResume && Array.isArray(canonicalResume.internship_experience)) {
        const idx = realDbId?.startsWith("intern_can_")
          ? parseInt(realDbId.replace("intern_can_", ""), 10)
          : targetId?.startsWith("intern_")
          ? parseInt(targetId.replace("intern_", ""), 10) - 1
          : -1;
        if (idx >= 0 && idx < canonicalResume.internship_experience.length) {
          canonicalResume.internship_experience.splice(idx, 1);
        }
      }
    }
  } else if (section === "education") {
    if (action === "ADD_ITEM") {
      await db.insert(education).values({
        resumeId,
        degree: String(sanitizedPayload.degree || "Degree").trim(),
        institution: String(sanitizedPayload.institution || "Institution").trim(),
        fieldOfStudy: sanitizedPayload.fieldOfStudy || null,
        location: sanitizedPayload.location || null,
      });
    } else if (action === "UPDATE_ITEM" && realDbId && !realDbId.startsWith("edu_can_")) {
      await db
        .update(education)
        .set({ ...sanitizedPayload, updatedAt: new Date() })
        .where(and(eq(education.id, realDbId), eq(education.resumeId, resumeId)));
    } else if (action === "DELETE_ITEM" && realDbId && !realDbId.startsWith("edu_can_")) {
      await db
        .delete(education)
        .where(and(eq(education.id, realDbId), eq(education.resumeId, resumeId)));
    }
  } else if (section === "projects") {
    if (action === "ADD_ITEM") {
      await db.insert(projects).values({
        resumeId,
        name: String(sanitizedPayload.name || "Project Name").trim(),
        description: sanitizedPayload.description || null,
        technologies: sanitizedPayload.technologies || null,
        projectUrl: sanitizedPayload.projectUrl || null,
        githubUrl: sanitizedPayload.githubUrl || null,
      });

      if (canonicalResume) {
        if (!Array.isArray(canonicalResume.projects)) canonicalResume.projects = [];
        canonicalResume.projects.push({
          name: sanitizedPayload.name,
          technologies: sanitizedPayload.technologies,
          description: sanitizedPayload.description,
          responsibilities: sanitizedPayload.description ? sanitizedPayload.description.split("\n") : [],
          url: sanitizedPayload.projectUrl,
        });
      }
    } else if (action === "UPDATE_ITEM") {
      if (realDbId && !realDbId.startsWith("proj_can_")) {
        await db
          .update(projects)
          .set({ ...sanitizedPayload, updatedAt: new Date() })
          .where(and(eq(projects.id, realDbId), eq(projects.resumeId, resumeId)));
      }
      if (canonicalResume && Array.isArray(canonicalResume.projects)) {
        const idx = realDbId?.startsWith("proj_can_")
          ? parseInt(realDbId.replace("proj_can_", ""), 10)
          : targetId?.startsWith("proj_")
          ? parseInt(targetId.replace("proj_", ""), 10) - 1
          : 0;
        if (canonicalResume.projects[idx]) {
          const p = canonicalResume.projects[idx];
          if (sanitizedPayload.name) p.name = sanitizedPayload.name;
          if (sanitizedPayload.technologies) p.technologies = sanitizedPayload.technologies;
          if (sanitizedPayload.description) {
            p.description = sanitizedPayload.description;
            p.responsibilities = sanitizedPayload.description.split("\n").map((s: string) => s.trim()).filter(Boolean);
          }
          if (sanitizedPayload.projectUrl) p.url = sanitizedPayload.projectUrl;
        }
      }
    } else if (action === "DELETE_ITEM") {
      if (realDbId && !realDbId.startsWith("proj_can_")) {
        await db
          .delete(projects)
          .where(and(eq(projects.id, realDbId), eq(projects.resumeId, resumeId)));
      }
      if (canonicalResume && Array.isArray(canonicalResume.projects)) {
        const idx = realDbId?.startsWith("proj_can_")
          ? parseInt(realDbId.replace("proj_can_", ""), 10)
          : targetId?.startsWith("proj_")
          ? parseInt(targetId.replace("proj_", ""), 10) - 1
          : -1;
        if (idx >= 0 && idx < canonicalResume.projects.length) {
          canonicalResume.projects.splice(idx, 1);
        }
      }
    }
  } else if (section === "courses") {
    if (action === "ADD_ITEM") {
      await db.insert(achievements).values({
        resumeId,
        type: "course",
        title: String(sanitizedPayload.title || "Course").trim(),
        organization: sanitizedPayload.institution || null,
        description: sanitizedPayload.description || null,
      });

      if (canonicalResume) {
        if (!Array.isArray(canonicalResume.custom_sections)) canonicalResume.custom_sections = [];
        let cs = canonicalResume.custom_sections.find((s: any) => /course/i.test(s.title));
        if (!cs) {
          cs = { title: "Courses", section_type: "projects", items: [] };
          canonicalResume.custom_sections.push(cs);
        }
        cs.content = `${sanitizedPayload.title} — ${sanitizedPayload.institution || ""} ${sanitizedPayload.dates || ""}`;
        if (sanitizedPayload.description) {
          cs.items = sanitizedPayload.description.split("\n");
        }
      }
    } else if (action === "UPDATE_ITEM") {
      if (realDbId && !realDbId.startsWith("course_")) {
        await db
          .update(achievements)
          .set({
            title: sanitizedPayload.title,
            organization: sanitizedPayload.institution,
            description: sanitizedPayload.description,
            updatedAt: new Date(),
          })
          .where(and(eq(achievements.id, realDbId), eq(achievements.resumeId, resumeId)));
      }
      if (canonicalResume && Array.isArray(canonicalResume.custom_sections)) {
        const cs = canonicalResume.custom_sections.find((s: any) => /course/i.test(s.title));
        if (cs) {
          if (sanitizedPayload.title || sanitizedPayload.institution || sanitizedPayload.dates) {
            cs.content = `${sanitizedPayload.title || cs.title} — ${sanitizedPayload.institution || ""} ${sanitizedPayload.dates || ""}`.trim();
          }
          if (sanitizedPayload.description) {
            cs.items = sanitizedPayload.description.split("\n");
          }
        }
      }
    }
  } else if (section === "certifications") {
    if (action === "ADD_ITEM") {
      await db.insert(certifications).values({
        resumeId,
        name: String(sanitizedPayload.name || "Certification").trim(),
        issuer: sanitizedPayload.issuer || null,
        credentialUrl: sanitizedPayload.credentialUrl || null,
      });
      if (canonicalResume) {
        if (!Array.isArray(canonicalResume.certifications)) canonicalResume.certifications = [];
        canonicalResume.certifications.push({
          name: sanitizedPayload.name,
          issuer: sanitizedPayload.issuer,
          date: sanitizedPayload.issueDate || null,
        });
      }
    } else if (action === "UPDATE_ITEM") {
      if (realDbId && !realDbId.startsWith("cert_can_")) {
        await db
          .update(certifications)
          .set({ ...sanitizedPayload, updatedAt: new Date() })
          .where(and(eq(certifications.id, realDbId), eq(certifications.resumeId, resumeId)));
      }
    } else if (action === "DELETE_ITEM") {
      if (realDbId && !realDbId.startsWith("cert_can_")) {
        await db
          .delete(certifications)
          .where(and(eq(certifications.id, realDbId), eq(certifications.resumeId, resumeId)));
      }
    }
  } else if (section === "nonTechnicalSkills") {
    if (action === "ADD_ITEM") {
      await db.insert(skills).values({
        resumeId,
        name: String(sanitizedPayload.name || "Skill").trim(),
        category: "Non-Technical Skills",
      });
      if (canonicalResume) {
        if (!Array.isArray(canonicalResume.custom_sections)) canonicalResume.custom_sections = [];
        let cs = canonicalResume.custom_sections.find((s: any) => /non-technical|soft/i.test(s.title));
        if (!cs) {
          cs = { title: "Non-Technical Skills", section_type: "skills", items: [] };
          canonicalResume.custom_sections.push(cs);
        }
        if (!Array.isArray(cs.items)) cs.items = [];
        cs.items.push(sanitizedPayload.name);
      }
    }
  } else if (section === "achievements") {
    if (action === "ADD_ITEM") {
      await db.insert(achievements).values({
        resumeId,
        title: String(sanitizedPayload.title || "Achievement").trim(),
        description: sanitizedPayload.description || null,
      });
    } else if (action === "UPDATE_ITEM" && realDbId) {
      await db
        .update(achievements)
        .set({ ...sanitizedPayload, updatedAt: new Date() })
        .where(and(eq(achievements.id, realDbId), eq(achievements.resumeId, resumeId)));
    } else if (action === "DELETE_ITEM" && realDbId) {
      await db
        .delete(achievements)
        .where(and(eq(achievements.id, realDbId), eq(achievements.resumeId, resumeId)));
    }
  }

  // 5. Update updatedAt timestamp and synchronized canonicalResume on resumes table
  const resumeUpdatePayload: any = { updatedAt: new Date() };
  if (canonicalResume) {
    resumeUpdatePayload.canonicalResume = canonicalResume;
  }
  await db
    .update(resumes)
    .set(resumeUpdatePayload)
    .where(eq(resumes.id, resumeId));

  // 6. Rescore only when a confirmed level already exists.
  const newSnapshot = await getResumeSnapshot(resumeId);
  const rescored = await rescoreConfirmedResume(resumeId);
  const newAtsScore = rescored.updated ? rescored.score : (newSnapshot.resume?.atsScore ?? null);

  // 7. Create a version snapshot for history / rollback
  await db.insert(resumeVersions).values({
    resumeId,
    label: `AI Assistant: ${proposal.explanation}`,
    snapshot: JSON.stringify(newSnapshot),
  });

  return {
    success: true,
    newSnapshot,
    newAtsScore,
    message: proposal.explanation,
  };
}
