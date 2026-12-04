import { AvailabilityStatus, NormalizedProfile } from './types/linkedin-scoring.types';

export function getSectionAvailability(
  sectionId: string,
  profile: NormalizedProfile
): AvailabilityStatus {
  switch (sectionId) {
    case 'headline':
      if (profile.headline && profile.headline.trim().length > 0) return 'PRESENT';
      if (profile.raw && ('profile_headline' in profile.raw || 'headline' in profile.raw)) return 'CONFIRMED_EMPTY';
      return 'NOT_RETURNED';

    case 'about':
      if (profile.about && profile.about.trim().length > 0) return 'PRESENT';
      if (profile.raw && ('description' in profile.raw || 'summary' in profile.raw || 'about' in profile.raw))
        return 'CONFIRMED_EMPTY';
      return 'NOT_RETURNED';

    case 'experience':
      if (profile.experiences && profile.experiences.length > 0) return 'PRESENT';
      if (profile.raw && ('experience' in profile.raw || 'positionHistory' in profile.raw))
        return 'CONFIRMED_EMPTY';
      return 'NOT_RETURNED';

    case 'skills':
      if (profile.skills && profile.skills.length > 0) return 'PRESENT';
      if (profile.raw && 'skills' in profile.raw) return 'CONFIRMED_EMPTY';
      return 'NOT_RETURNED';

    case 'projects':
      if (profile.projects && profile.projects.length > 0) return 'PRESENT';
      if (profile.raw && ('project' in profile.raw || 'projects' in profile.raw))
        return 'CONFIRMED_EMPTY';
      return 'NOT_RETURNED';

    case 'education':
      if (profile.educations && profile.educations.length > 0) return 'PRESENT';
      if (profile.raw && ('education' in profile.raw || 'educationHistory' in profile.raw))
        return 'CONFIRMED_EMPTY';
      return 'NOT_RETURNED';

    case 'certifications':
      if (profile.certifications && profile.certifications.length > 0) return 'PRESENT';
      if (profile.raw && ('certification' in profile.raw || 'certifications' in profile.raw))
        return 'CONFIRMED_EMPTY';
      return 'NOT_RETURNED';

    case 'additional':
      const hasAny = Boolean(
        profile.location ||
        profile.industry ||
        (profile.publications && profile.publications.length > 0) ||
        (profile.languages && profile.languages.length > 0) ||
        (profile.volunteering && profile.volunteering.length > 0) ||
        profile.profileUrl
      );
      return hasAny ? 'PRESENT' : 'NOT_RETURNED';

    default:
      return 'UNKNOWN';
  }
}
