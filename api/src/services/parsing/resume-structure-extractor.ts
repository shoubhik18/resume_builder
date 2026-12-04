import type { getResumeSnapshot } from "@/services/resume/resume-snapshot";

type ResumeSnapshot = Awaited<ReturnType<typeof getResumeSnapshot>>;

export interface StructuredResumeData {
  personal: {
    fullName?: string | null;
    professionalTitle?: string | null;
    email?: string | null;
    phone?: string | null;
    location?: string | null;
    linkedin?: string | null;
    github?: string | null;
    portfolio?: string | null;
  };
  summary: string;
  education: Array<{
    id: string;
    institution: string;
    degree: string;
    fieldOfStudy?: string | null;
    location?: string | null;
    startDate?: string | Date | null;
    endDate?: string | Date | null;
    gpa?: string | null;
    relevantCoursework?: string | null;
  }>;
  skills: Array<{
    id: string;
    name: string;
    category?: string;
  }>;
  groupedSkills: Record<string, string[]>;
  projects: Array<{
    id: string;
    name: string;
    technologies?: string | null;
    description?: string | null;
    projectUrl?: string | null;
    githubUrl?: string | null;
  }>;
  workExperiences: Array<{
    id: string;
    jobTitle: string;
    company: string;
    location?: string | null;
    startDate?: string | Date | null;
    endDate?: string | Date | null;
    currentlyWorking?: boolean;
    description?: string | null;
  }>;
  internships: Array<{
    id: string;
    role: string;
    company: string;
    location?: string | null;
    startDate?: string | Date | null;
    endDate?: string | Date | null;
    dates?: string | null;
    description?: string | null;
  }>;
  courses: Array<{
    id: string;
    title: string;
    institution?: string | null;
    dates?: string | null;
    description?: string | null;
  }>;
  certifications: Array<{
    id: string;
    name: string;
    issuer?: string | null;
    issueDate?: string | Date | null;
    credentialUrl?: string | null;
  }>;
  nonTechnicalSkills: string[];
  customSections: Array<{
    title: string;
    section_type?: string;
    items?: string[];
    content?: string | null;
  }>;
  sectionTitles?: Record<string, string>;
  sectionOrder?: string[];
}

export function extractStructuredResumeData(snapshot: ResumeSnapshot): StructuredResumeData {
  const canonical = (snapshot.resume as any)?.canonicalResume || {};

  // 1. Personal details
  const personal = {
    fullName:
      snapshot.personal?.fullName ||
      canonical.contact_information?.full_name?.value ||
      snapshot.resume.name ||
      "Your Full Name",
    professionalTitle:
      snapshot.personal?.professionalTitle ||
      canonical.professional_summary?.target_role ||
      snapshot.resume.targetRole ||
      null,
    email: snapshot.personal?.email || canonical.contact_information?.email?.value || null,
    phone: snapshot.personal?.phone || canonical.contact_information?.phone?.value || null,
    location: snapshot.personal?.location || canonical.contact_information?.location?.value || null,
    linkedin: snapshot.personal?.linkedin || canonical.contact_information?.linkedin?.value || null,
    github: snapshot.personal?.github || canonical.contact_information?.github?.value || null,
    portfolio: snapshot.personal?.portfolio || canonical.contact_information?.portfolio?.value || null,
  };

  // 2. Summary
  const summary =
    snapshot.resume?.professionalSummary ||
    canonical.professional_summary?.raw_text ||
    "";

  // 3. Education
  let education: StructuredResumeData["education"] = (snapshot.education || []).map((e) => ({
    id: e.id,
    institution: e.institution,
    degree: e.degree,
    fieldOfStudy: e.fieldOfStudy || null,
    location: e.location || null,
    startDate: e.startDate || null,
    endDate: e.endDate || null,
    gpa: e.gpa || null,
    relevantCoursework: e.relevantCoursework || null,
  }));

  if (!education.length && Array.isArray(canonical.education)) {
    education = canonical.education.map((e: any, idx: number) => ({
      id: `edu_can_${idx}`,
      institution: e.institution || "Institution",
      degree: e.degree || "Degree",
      fieldOfStudy: e.field_of_study || null,
      location: e.location || null,
      startDate: e.start_date || null,
      endDate: e.end_date || e.graduation_year || null,
      gpa: e.cgpa || e.percentage || null,
      relevantCoursework: Array.isArray(e.relevant_coursework) ? e.relevant_coursework.join(", ") : null,
    }));
  }

  // 4. Skills & Grouped Skills
  let skills: StructuredResumeData["skills"] = (snapshot.skills || []).map((s) => ({
    id: s.id,
    name: s.name,
    category: s.category || "Technical Skills",
  }));

  if (!skills.length && canonical.skills) {
    const list: StructuredResumeData["skills"] = [];
    if (canonical.skills.categorized) {
      for (const [cat, items] of Object.entries(canonical.skills.categorized)) {
        if (Array.isArray(items)) {
          items.forEach((name, i) => list.push({ id: `sk_can_${cat}_${i}`, name, category: cat }));
        }
      }
    }
    if (!list.length && Array.isArray(canonical.skills.normalized)) {
      canonical.skills.normalized.forEach((name: string, i: number) =>
        list.push({ id: `sk_can_${i}`, name, category: "Technical Skills" })
      );
    }
    skills = list;
  }

  const groupedSkills: Record<string, string[]> = {};
  skills.forEach((s) => {
    // Skip soft skills from technical skills group if user has a dedicated non-technical skills section
    if (/soft|non-technical/i.test(s.category || "")) return;
    const cat = s.category?.trim() || "Technical Skills";
    if (!groupedSkills[cat]) groupedSkills[cat] = [];
    if (!groupedSkills[cat].includes(s.name)) {
      groupedSkills[cat].push(s.name);
    }
  });

  // 5. Projects
  let projects: StructuredResumeData["projects"] = (snapshot.projects || []).map((p) => ({
    id: p.id,
    name: p.name,
    technologies: p.technologies || null,
    description: p.description || null,
    projectUrl: p.projectUrl || null,
    githubUrl: p.githubUrl || null,
  }));

  if (!projects.length && Array.isArray(canonical.projects)) {
    projects = canonical.projects.map((p: any, idx: number) => ({
      id: `proj_can_${idx}`,
      name: p.name || "Project",
      technologies: Array.isArray(p.technologies) ? p.technologies.join(", ") : p.technologies || null,
      description:
        Array.isArray(p.responsibilities) && p.responsibilities.length > 0
          ? p.responsibilities.join("\n")
          : p.description || p.original_description || null,
      projectUrl: p.url || null,
      githubUrl: null,
    }));
  }

  // 6. Separate Work Experience vs Internship Experience
  const rawExperiences = snapshot.experiences || [];
  const canonicalProExp = Array.isArray(canonical.professional_experience) ? canonical.professional_experience : [];
  const canonicalInternExp = Array.isArray(canonical.internship_experience) ? canonical.internship_experience : [];

  let workExperiences: StructuredResumeData["workExperiences"] = [];
  let internships: StructuredResumeData["internships"] = [];

  if (canonicalProExp.length > 0 || canonicalInternExp.length > 0) {
    workExperiences = canonicalProExp.map((exp: any, idx: number) => ({
      id: `exp_can_${idx}`,
      jobTitle: exp.job_title || "Role",
      company: exp.company || "Company",
      location: exp.location || null,
      startDate: exp.dates?.split("–")?.[0]?.trim() || exp.dates || null,
      endDate: exp.dates?.split("–")?.[1]?.trim() || (exp.current_status ? "Present" : null),
      currentlyWorking: Boolean(exp.current_status),
      description:
        Array.isArray(exp.responsibilities) && exp.responsibilities.length > 0
          ? exp.responsibilities.join("\n")
          : exp.description || null,
    }));

    internships = canonicalInternExp.map((intern: any, idx: number) => ({
      id: `intern_can_${idx}`,
      role: intern.role || "Intern",
      company: intern.company || "Organization",
      location: null,
      startDate: intern.dates?.split("–")?.[0]?.trim() || intern.dates || null,
      endDate: intern.dates?.split("–")?.[1]?.trim() || null,
      dates: intern.dates || null,
      description:
        Array.isArray(intern.responsibilities) && intern.responsibilities.length > 0
          ? intern.responsibilities.join("\n")
          : intern.description || null,
    }));
  } else {
    for (const exp of rawExperiences) {
      const isIntern =
        /intern|trainee/i.test(exp.jobTitle) ||
        /internship/i.test(exp.description || "");

      if (isIntern) {
        internships.push({
          id: exp.id,
          role: exp.jobTitle.replace(/\s*\(Intern\)/i, ""),
          company: exp.company,
          location: exp.location,
          startDate: exp.startDate,
          endDate: exp.endDate,
          dates: exp.startDate
            ? `${new Date(exp.startDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })} – ${
                exp.currentlyWorking
                  ? "Present"
                  : exp.endDate
                  ? new Date(exp.endDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })
                  : "Present"
              }`
            : null,
          description: exp.description,
        });
      } else {
        workExperiences.push({
          id: exp.id,
          jobTitle: exp.jobTitle,
          company: exp.company,
          location: exp.location,
          startDate: exp.startDate,
          endDate: exp.endDate,
          currentlyWorking: exp.currentlyWorking,
          description: exp.description,
        });
      }
    }

    const achInterns = (snapshot.achievements || []).filter((a) => a.type === "internship");
    achInterns.forEach((a, idx) => {
      internships.push({
        id: a.id || `ach_intern_${idx}`,
        role: a.title,
        company: a.organization || "Organization",
        location: null,
        startDate: null,
        endDate: a.achievementDate,
        dates: a.achievementDate
          ? new Date(a.achievementDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })
          : null,
        description: a.description,
      });
    });
  }

  // 7. Courses
  const customSections = (Array.isArray((snapshot.resume as any)?.customSections) && (snapshot.resume as any).customSections.length > 0)
    ? (snapshot.resume as any).customSections
    : (Array.isArray(canonical.custom_sections) ? canonical.custom_sections : []);
  const coursesSection = customSections.find((cs: any) => /course/i.test(cs.title));
  let courses: StructuredResumeData["courses"] = [];

  if (coursesSection) {
    const rawContent = coursesSection.content || "";
    const titleMatch = rawContent.split("—");
    const courseTitle = titleMatch[0]?.trim() || coursesSection.title;
    const orgAndDates = titleMatch[1]?.trim() || "";
    const dateMatch = orgAndDates.match(/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s*\d{4}.*$/i);
    const dates = dateMatch ? dateMatch[0].trim() : null;
    const inst = dates ? orgAndDates.replace(dates, "").trim() : orgAndDates;

    courses = [
      {
        id: "course_0",
        title: courseTitle,
        institution: inst || null,
        dates: dates || null,
        description: Array.isArray(coursesSection.items) ? coursesSection.items.join("\n") : null,
      },
    ];
  } else {
    courses = (snapshot.achievements || [])
      .filter((a) => a.type === "course" || /course/i.test(a.title))
      .map((a) => ({
        id: a.id,
        title: a.title,
        institution: a.organization || null,
        dates: a.achievementDate
          ? new Date(a.achievementDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })
          : null,
        description: a.description,
      }));
  }

  // 8. Certifications
  let certifications: StructuredResumeData["certifications"] = (snapshot.certifications || []).map((c) => ({
    id: c.id,
    name: c.name,
    issuer: c.issuer || null,
    issueDate: c.issueDate || null,
    credentialUrl: c.credentialUrl || null,
  }));

  if (!certifications.length && Array.isArray(canonical.certifications)) {
    certifications = canonical.certifications.map((c: any, idx: number) => ({
      id: `cert_can_${idx}`,
      name: c.name || "Certification",
      issuer: c.issuer || null,
      issueDate: c.date || c.year || null,
      credentialUrl: c.credential_url || null,
    }));
  }

  // 9. Non-Technical Skills
  const nonTechSection = customSections.find((cs: any) => /non-technical|soft/i.test(cs.title));
  let nonTechnicalSkills: string[] = [];
  if (nonTechSection && Array.isArray(nonTechSection.items)) {
    nonTechnicalSkills = nonTechSection.items.filter(Boolean);
  } else {
    nonTechnicalSkills = (snapshot.skills || [])
      .filter((s) => /soft|non-technical/i.test(s.category || ""))
      .map((s) => s.name);
  }

  // 10. Remaining custom sections
  const otherCustomSections = customSections.filter(
    (cs: any) => !/course/i.test(cs.title) && !/non-technical|soft/i.test(cs.title)
  );

  return {
    personal,
    summary,
    education,
    skills,
    groupedSkills,
    projects,
    workExperiences,
    internships,
    courses,
    certifications,
    nonTechnicalSkills,
    customSections: otherCustomSections,
    sectionTitles: canonical.sectionTitles || {},
    sectionOrder: Array.isArray(canonical.sectionOrder) ? canonical.sectionOrder : [],
  };
}

