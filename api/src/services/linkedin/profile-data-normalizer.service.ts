import {
  NormalizedProfile,
  NormalizedExperience,
  NormalizedEducation,
  NormalizedProject,
  NormalizedCertification,
} from './types/linkedin-scoring.types';

export function normalizeProfileData(raw: Record<string, any>, fallbackUrl = ''): NormalizedProfile {
  // 1. Basic Info
  const fullName =
    raw.full_name ||
    raw.fullName ||
    raw.display_name ||
    raw.unformatted_full_name ||
    raw.name ||
    [raw.first_name || raw.firstName, raw.last_name || raw.lastName].filter(Boolean).join(' ') ||
    'LinkedIn Member';

  const headline =
    raw.profile_headline ||
    raw.headline ||
    raw.raw_job_title ||
    raw.job_title ||
    raw.title ||
    raw.sub_title ||
    '';

  const about = raw.description || raw.summary || raw.about || '';

  const profilePictureUrl =
    raw.profile_picture_url ||
    raw.avatar_url ||
    (Array.isArray(raw.profile_pictures) && raw.profile_pictures[0]?.url) ||
    (Array.isArray(raw.avatar_all_dimensions) && raw.avatar_all_dimensions[0]?.image) ||
    undefined;

  const backgroundPicture =
    raw.background_picture ||
    (Array.isArray(raw.background_pictures) && raw.background_pictures[0]?.url) ||
    (Array.isArray(raw.background_picture_all_dimensions) && raw.background_picture_all_dimensions[0]?.image) ||
    undefined;

  const location =
    raw.location ||
    raw.location_city ||
    raw.address_without_country ||
    raw.location_name ||
    raw.city ||
    undefined;

  const country = raw.country || raw.address_country_only || raw.country_code || undefined;
  const industry = raw.industry || raw.industry_name || raw.company_industry || undefined;

  const followersCount =
    typeof raw.followers === 'number'
      ? raw.followers
      : typeof raw.followersCount === 'number'
      ? raw.followersCount
      : typeof raw.followers_count === 'number'
      ? raw.followers_count
      : undefined;

  const connectionsCount =
    typeof raw.connections === 'number'
      ? raw.connections
      : typeof raw.connectionsCount === 'number'
      ? raw.connectionsCount
      : typeof raw.connections_count === 'number'
      ? raw.connections_count
      : undefined;

  // 2. Experience
  const rawExperiences = raw.experience || raw.positionHistory || raw.position_history || raw.positions || [];
  const experiences: NormalizedExperience[] = Array.isArray(rawExperiences)
    ? rawExperiences.map((exp: any) => {
        const title = exp.raw_job_title || exp.job_title || exp.title || exp.position || 'Professional';
        const companyName = exp.raw_company_name || exp.company_name || exp.companyName || exp.company || 'Company';
        const locationStr = exp.job_location || exp.location || exp.location_name || undefined;
        const startDate = exp.job_started_on || exp.startDate || exp.start_date || undefined;
        const endDate = exp.job_ended_on || exp.endDate || exp.end_date || undefined;
        const isCurrent = exp.job_still_working === true || exp.isCurrent === true || exp.is_current === true;

        let description = '';
        if (Array.isArray(exp.job_description)) {
          description = exp.job_description.filter(Boolean).join('\n\n');
        } else if (typeof exp.job_description === 'string') {
          description = exp.job_description;
        } else if (typeof exp.description === 'string') {
          description = exp.description;
        }

        return {
          title,
          companyName,
          companyUrl: exp.company_url || exp.companyUrl || undefined,
          companyImage: exp.company_image || exp.companyLogo || undefined,
          location: locationStr,
          startDate,
          endDate,
          isCurrent,
          employmentType: exp.employment_type || undefined,
          description: description.trim() || undefined,
        };
      })
    : [];

  // 3. Education
  const rawEducations = raw.education || raw.educationHistory || raw.education_history || raw.educations || [];
  const educations: NormalizedEducation[] = Array.isArray(rawEducations)
    ? rawEducations.map((edu: any) => {
        const schoolName =
          edu.raw_university_name ||
          edu.university_name ||
          edu.schoolName ||
          edu.school_name ||
          edu.school ||
          'Institution';
        const degree = edu.degree || edu.degree_name || undefined;

        let fieldOfStudy = '';
        if (Array.isArray(edu.fields_of_study)) {
          fieldOfStudy = edu.fields_of_study.join(', ');
        } else if (typeof edu.fields_of_study === 'string') {
          fieldOfStudy = edu.fields_of_study;
        } else if (typeof edu.fieldOfStudy === 'string') {
          fieldOfStudy = edu.fieldOfStudy;
        }

        const parseDate = (d: any) => {
          if (!d) return undefined;
          if (typeof d === 'object' && d.year) {
            return d.month ? `${d.month}/${d.year}` : `${d.year}`;
          }
          return String(d);
        };

        return {
          schoolName,
          degree,
          fieldOfStudy: fieldOfStudy || undefined,
          startDate: parseDate(edu.started_on || edu.startDate),
          endDate: parseDate(edu.ended_on || edu.endDate),
          logo: edu.logo || undefined,
          description: edu.description || undefined,
        };
      })
    : [];

  // 4. Skills
  const rawSkills = raw.skills || [];
  const skills: string[] = Array.isArray(rawSkills)
    ? rawSkills.map((s: any) => (typeof s === 'string' ? s.trim() : String(s?.name || s?.title || ''))).filter(Boolean)
    : [];

  // 5. Projects (incl. featured as fallback)
  let rawProjects = raw.project || raw.projects || [];
  if ((!Array.isArray(rawProjects) || rawProjects.length === 0) && Array.isArray(raw.featured)) {
    rawProjects = raw.featured;
  }
  const projects: NormalizedProject[] = Array.isArray(rawProjects)
    ? rawProjects.map((p: any) => {
        const parseDate = (d: any) => {
          if (!d) return undefined;
          if (typeof d === 'object' && d.year) {
            return d.month ? `${d.month}/${d.year}` : `${d.year}`;
          }
          return String(d);
        };

        const contributors = Array.isArray(p.contributors)
          ? p.contributors.map((c: any) => ({
              name: [c.first_name, c.last_name].filter(Boolean).join(' ') || c.name || 'Contributor',
              url: c.url || undefined,
              headline: c.headline || undefined,
            }))
          : undefined;

        return {
          title: p.title || p.name || 'Project',
          subtitle: p.subtitle || undefined,
          description: p.description || undefined,
          url: p.url || undefined,
          startDate: parseDate(p.start),
          endDate: parseDate(p.end) || p.date,
          contributors,
        };
      })
    : [];

  // 6. Certifications
  const rawCerts = raw.certification || raw.certifications || [];
  const certifications: NormalizedCertification[] = Array.isArray(rawCerts)
    ? rawCerts.map((c: any) => {
        const parseDate = (d: any) => {
          if (!d) return undefined;
          if (typeof d === 'object' && d.year) {
            return d.month ? `${d.month}/${d.year}` : `${d.year}`;
          }
          return String(d);
        };

        return {
          name: c.name || c.title || 'Certification',
          issuer: c.issuer || c.company_name || c.authority || 'Issuing Authority',
          issuedDate: parseDate(c.issued_on || c.started_on),
          expirationDate: parseDate(c.expires_on || c.end_date),
          credentialId: c.credential_id || undefined,
          credentialUrl: c.credential_url || c.url || undefined,
          issuerLogo: c.issuer_logo || c.company_logo || undefined,
        };
      })
    : [];

  // 7. Publications
  const rawPubs = raw.publication || raw.publications || [];
  const publications = Array.isArray(rawPubs)
    ? rawPubs.map((pub: any) => ({
        title: pub.name || pub.title || 'Publication',
        publisher: pub.publisher || undefined,
        date: pub.publishing_date || pub.published_on || undefined,
        url: pub.url || undefined,
        description: pub.description || undefined,
      }))
    : [];

  // 8. Languages & Volunteering
  const languages = Array.isArray(raw.language || raw.languages)
    ? (raw.language || raw.languages).map((l: any) => (typeof l === 'string' ? l : String(l?.name || ''))).filter(Boolean)
    : [];

  const volunteering = Array.isArray(raw.volunteering)
    ? raw.volunteering.map((v: any) => ({
        role: v.role || v.title || 'Volunteer',
        organization: v.organization || v.company || undefined,
        description: v.description || undefined,
      }))
    : [];

  return {
    profileUrl: raw.sourceUrl || raw.profile_link || raw.profileUrl || fallbackUrl,
    fullName,
    firstName: raw.first_name || raw.firstName || undefined,
    lastName: raw.last_name || raw.lastName || undefined,
    headline,
    about,
    location,
    country,
    industry,
    followersCount,
    connectionsCount,
    profilePictureUrl,
    backgroundPicture,
    experiences,
    educations,
    skills,
    projects,
    certifications,
    publications,
    languages,
    volunteering,
    raw,
  };
}
