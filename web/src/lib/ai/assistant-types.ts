export type ProposalStatus = "pending" | "applied" | "rejected";
export type ProposalOperation = "add" | "update" | "remove" | "replace";

export interface AiProposal {
  proposalId: string;
  resumeId: string;
  userId: string;
  conversationId?: string | null;
  section: string;
  operation: ProposalOperation;
  targetId?: string | null;
  existingContent: unknown;
  proposedContent: unknown;
  changes: Record<string, unknown>;
  explanation: string;
  status: ProposalStatus;
  baseVersion: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiNavigationAction {
  type: "open_url";
  platform: "linkedin" | "github";
  url: string;
  label: string;
  source?: "resume" | "query" | "search";
}

export interface JobPortalSearchLink {
  portal: string;
  label: string;
  url: string;
}

export interface RoleSuggestionItem {
  roleTitle: string;
  searchQuery: string;
  matchScore: number;
  matchedSkills: string[];
  skillsToStrengthen: string[];
  reason: string;
  portalLinks: JobPortalSearchLink[];
}

export interface LiveJobOpeningItem {
  id: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  employmentType: string;
  salary?: string;
  postedAt?: string;
  url: string;
  source: string;
  matchedRole: string;
  matchedSkills: string[];
}

export interface AiJobSuggestions {
  resumeSource: "uploaded" | "built";
  uploadedFileName?: string;
  experienceLevel: "fresher" | "entry" | "experienced" | "senior";
  detectedLocation: string;
  workMode: "any" | "remote" | "onsite" | "hybrid";
  detectedSkills: string[];
  suggestedRoles: RoleSuggestionItem[];
  liveOpenings: LiveJobOpeningItem[];
  portalSearchLinks: JobPortalSearchLink[];
  liveFeedStatus: "live" | "offline_or_empty";
  disclaimer: string;
}

export interface NormalizedJobListing {
  title: string;
  company_name: string;
  location: string;
  posted_at: string | null;
  apply_link: string;
}

export interface AiJobSearchResult {
  role: string;
  location: string;
  jobs: NormalizedJobListing[];
  next_page_token: string | null;
  cached: boolean;
  error?: "MISSING_API_KEY" | "INVALID_API_KEY" | "RATE_LIMIT_REACHED" | "NETWORK_ERROR" | "NO_RESULTS" | "LOCATION_NOT_SUPPORTED";
  message: string;
  portal_links?: { portal: string; label: string; url: string }[];
}

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  proposalIds?: string[];
  actions?: AiNavigationAction[];
  jobSuggestions?: AiJobSuggestions;
  jobSearch?: AiJobSearchResult;
  createdAt: string;
}

export interface JdTailorAnalysis {
  jobDescriptionId: string;
  matchScore: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  relevantExperienceIds: string[];
  manualSkillRecommendations: string[];
  guidance: string[];
}
