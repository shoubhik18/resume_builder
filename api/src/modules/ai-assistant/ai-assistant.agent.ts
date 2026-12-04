import { streamText, stepCountIs, type LanguageModel, type ModelMessage } from "ai";
import { env } from "@/config/env";
import type { BuilderResumePayload } from "./assistant-resume";
import { AI_SYSTEM_INSTRUCTIONS, buildResumeContextSummary } from "./ai-assistant.instructions";
import { resolveAIProvider } from "./ai-assistant.provider";
import {
  ALLOWED_TEMPLATE_IDS,
  normalizeColorValue,
  normalizeSectionName,
  normalizeThemePayload,
  type StoredProposal,
  type SupportedSection,
} from "./ai-assistant.schemas";
import {
  analyzeJobDescriptionTool,
  createEditProposalTool,
  getAtsScoreTool,
  getResumeTool,
  resolveProfileLinkTool,
  type ProfileNavigationAction,
  type ProfilePlatform,
  type ResolveProfileLinkResult,
} from "./ai-assistant.tool-executor";
import { buildVercelAiToolset } from "./ai-assistant.tools";
import { suggestRoleAndJobOpeningsTool, type JobOpeningsSuggestionResult } from "./ai-assistant.job-openings";
import { searchJobs, type JobSearchResponse } from "@/modules/jobs/live-job-search.service";

export interface StreamEvent {
  event:
    | "meta"
    | "text-delta"
    | "tool-call"
    | "tool-result"
    | "proposal"
    | "navigation"
    | "job-suggestions"
    | "job-search"
    | "done"
    | "error";
  data: unknown;
}

const cooledDownModels = new Map<string, number>();

function isModelInCooldown(modelName: string): boolean {
  const until = cooledDownModels.get(modelName);
  if (!until) return false;
  if (Date.now() >= until) {
    cooledDownModels.delete(modelName);
    return false;
  }
  return true;
}

function markModelCooldown(modelName: string, message: string): void {
  const retryMatch = message.match(/try again in\s+(\d+(?:\.\d+)?)\s*(ms|s)\b/i);
  if (retryMatch) {
    const rawVal = Number(retryMatch[1]);
    const ms = retryMatch[2].toLowerCase() === "ms" ? rawVal : rawVal * 1000;
    cooledDownModels.set(modelName, Date.now() + Math.min(30_000, Math.max(2_000, Math.ceil(ms) + 1_000)));
    return;
  }
  const isPermanentOrDailyQuota = /no longer available|daily|credit|billing|RESOURCE_EXHAUSTED/i.test(message);
  const durationMs = isPermanentOrDailyQuota ? 10 * 60_000 : 20_000;
  cooledDownModels.set(modelName, Date.now() + durationMs);
}

function strengthenBullets(lines: string[]): string[] {
  const replacements: Array<[RegExp, string]> = [
    [/\bwas responsible for\b/gi, "Spearheaded"],
    [/\bworked on\b/gi, "Engineered"],
    [/\bhelped with\b/gi, "Collaborated on"],
    [/\bassisted in\b/gi, "Supported"],
    [/\bhandled\b/gi, "Orchestrated"],
    [/\bworked with\b/gi, "Leveraged"],
  ];
  return lines.map((line) => {
    let next = line.trim();
    for (const [pattern, rep] of replacements) {
      next = next.replace(pattern, rep);
    }
    if (!/^(Engineered|Built|Designed|Architected|Spearheaded|Implemented|Developed|Led|Optimized|Collaborated)/i.test(next)) {
      next = `Built and refined: ${next.charAt(0).toLowerCase()}${next.slice(1)}`;
    }
    return next;
  });
}

const NAVIGATION_FILLER_WORDS = new Set([
  "a",
  "an",
  "the",
  "my",
  "me",
  "mine",
  "this",
  "that",
  "these",
  "those",
  "particular",
  "specific",
  "user",
  "users",
  "candidate",
  "profile",
  "profiles",
  "account",
  "accounts",
  "page",
  "link",
  "url",
  "same",
  "his",
  "her",
  "their",
  "your",
  "our",
  "of",
  "for",
  "to",
  "at",
  "on",
  "in",
  "take",
  "go",
  "open",
  "visit",
  "navigate",
  "launch",
  "redirect",
  "show",
  "please",
  "linkedin",
  "linked",
  "github",
  "git",
  "hub",
]);

function extractTargetForPlatform(message: string, platform: ProfilePlatform): string | undefined {
  const urlMatch =
    platform === "linkedin"
      ? message.match(/https?:\/\/(?:[\w-]+\.)*linkedin\.com\/[^\s<>"')]+|(?:www\.)?linkedin\.com\/[^\s<>"')]+/i)
      : message.match(/https?:\/\/(?:[\w-]+\.)*github\.com\/[^\s<>"')]+|(?:www\.|gist\.)?github\.com\/[^\s<>"')]+/i);
  if (urlMatch?.[0]) return urlMatch[0];

  const handleMatch = message.match(/@([a-z0-9][a-z0-9._-]{0,100})/i);
  if (handleMatch?.[0]) return handleMatch[0];

  const platformRegex = platform === "linkedin" ? "linked\\s*in" : "git\\s*hub";
  const possessiveRe = new RegExp(`(?:^|\\b(?:to|for|of|open|visit)\\s+)([A-Za-z0-9._-]+(?:\\s+[A-Za-z0-9._-]+){0,2}?)(?:'s|s')\\s+${platformRegex}`, "i");
  const ofForRe = new RegExp(`${platformRegex}(?:\\s+(?:profile|account|page|link|url))?\\s+(?:of|for|user)\\s+(?:user\\s+)?([A-Za-z0-9._-]+(?:\\s+[A-Za-z0-9._-]+){0,2})`, "i");
  const prefixRe = new RegExp(`(?:take me to|go to|open|visit|navigate to|launch|show me)\\s+(?:the\\s+|that\\s+)?([A-Za-z0-9._-]+(?:\\s+[A-Za-z0-9._-]+){0,2}?)\\s+${platformRegex}`, "i");

  const rawCandidate =
    message.match(possessiveRe)?.[1] ||
    message.match(ofForRe)?.[1] ||
    message.match(prefixRe)?.[1];

  if (!rawCandidate) return undefined;
  const remainingTokens = rawCandidate
    .split(/\s+/)
    .map((tok) => tok.replace(/(?:'s|s')$/i, "").replace(/[,.;!?]+$/, "").trim())
    .filter((tok) => tok.length > 0 && !NAVIGATION_FILLER_WORDS.has(tok.toLowerCase()));

  if (remainingTokens.length === 0) return undefined;
  return remainingTokens.join(" ");
}

export async function runDeterministicAssistantFallback(input: {
  resumeId: string;
  userId: string;
  conversationId: string;
  message: string;
  jobDescription?: string;
  priorMessages?: ModelMessage[];
  onEvent: (ev: StreamEvent) => void;
}): Promise<{
  text: string;
  proposals: StoredProposal[];
  actions: ProfileNavigationAction[];
  jobSuggestions: JobOpeningsSuggestionResult | null;
  jobSearch: JobSearchResponse | null;
}> {
  const { resumeId, userId, conversationId, message, jobDescription, onEvent } = input;
  const lower = message.toLowerCase();
  const { resume } = await getResumeTool(resumeId, userId);
  const createdProposals: StoredProposal[] = [];
  const navigationActions: ProfileNavigationAction[] = [];
  let jobSuggestions: JobOpeningsSuggestionResult | null = null;
  let jobSearch: JobSearchResponse | null = null;

  const emitProposal = async (
    section: SupportedSection,
    operation: "add" | "update" | "remove" | "replace",
    proposedData: Record<string, unknown>,
    explanation: string,
    targetId?: string | null
  ) => {
    const proposal = await createEditProposalTool({
      resumeId,
      userId,
      conversationId,
      section,
      operation,
      targetId,
      proposedData,
      explanation,
    });
    createdProposals.push(proposal);
    onEvent({ event: "tool-call", data: { toolName: "create_edit_proposal", input: { section, operation, targetId } } });
    onEvent({ event: "tool-result", data: { toolName: "create_edit_proposal", output: proposal } });
    onEvent({ event: "proposal", data: proposal });
    return proposal;
  };

  let reply = "";

  // 0. Simple greetings, farewells, and polite acknowledgements from Rimo
  const socialReply = !(jobDescription && jobDescription.trim().length >= 30)
    ? getGreetingOrFarewellReply(message)
    : null;
  if (socialReply) {
    reply = socialReply;
  }
  // 1. Job description tailoring
  else if (jobDescription && jobDescription.trim().length >= 30) {
    const analysis = await analyzeJobDescriptionTool({
      resumeId,
      userId,
      jobDescription,
    });
    onEvent({ event: "tool-call", data: { toolName: "analyze_job_description", input: { length: jobDescription.length } } });
    onEvent({ event: "tool-result", data: { toolName: "analyze_job_description", output: analysis } });

    const matchedText = analysis.matchedKeywords.slice(0, 5).join(", ");
    const currentSummary = resume.summary || "";
    const tailoredSummary = currentSummary
      ? `${currentSummary.replace(/\.$/, "")}. Proven alignment with ${matchedText || "core engineering requirements"}.`
      : `Software Engineer with verified experience across ${matchedText || resume.skills.flatMap((g) => g.skills).slice(0, 5).join(", ")}.`;

    await emitProposal(
      "summary",
      "update",
      { summary: tailoredSummary },
      "Aligned your professional summary to emphasize keywords already verified in your existing resume that match the target job description."
    );

    const missingNote =
      analysis.missingKeywords.length > 0
        ? `\n\n**Missing JD keywords (not auto-added to keep your facts accurate):** ${analysis.missingKeywords.slice(0, 8).join(", ")}. If you genuinely have hands-on experience with any of these, you can add them manually.`
        : "";

    reply =
      `I analyzed the job description against your existing resume (**${analysis.matchScore}% keyword match**).\n` +
      `- **Matched strengths:** ${matchedText || "General engineering background"}\n` +
      `- I have staged a **Professional Summary** update highlighting those verified skills. Review the preview card below and click **Accept & Apply** when ready.${missingNote}`;
  }
  // 1b. Baseline ATS readiness score (no job description required)
  else if (
    /(ats\s*score|resume\s*score|score\s*(?:of|for)\s*(?:my|the|this)?\s*(?:present|current|basic)?\s*resume|(?:present|current|basic|overall)\s*ats|check\s*(?:my\s*)?ats(?:\s*score)?|what\s+is\s+(?:my|the)\s*ats)/i.test(
      lower
    )
  ) {
    onEvent({ event: "tool-call", data: { toolName: "get_ats_score", args: {} } });
    const ats = await getAtsScoreTool(resume.id, userId);
    onEvent({ event: "tool-result", data: { toolName: "get_ats_score", output: ats } });

    const breakdownLines = ats.breakdown
      .map((item) => `- **${item.category}:** ${item.detail}`)
      .join("\n");
    const strengthLines = ats.strengths.length > 0
      ? `\n\n**Strengths**\n${ats.strengths.map((s) => `- ${s}`).join("\n")}`
      : "";
    const improvementLines = ats.improvements.length > 0
      ? `\n\n**How to Improve**\n${ats.improvements.map((s) => `- ${s}`).join("\n")}`
      : "";

    reply =
      `**Baseline ATS Score: ${ats.score}/${ats.maxScore}** (${ats.grade})\n\n` +
      `**Section Breakdown**\n${breakdownLines}` +
      strengthLines +
      improvementLines +
      `\n\n*Tip: Ask me to fix any of these improvements, or paste a job description later if you want a job-specific keyword match.*`;
  }
  // 1c. Navigate / open LinkedIn or GitHub profile
  else if (
    /(linked\s*in|git\s*hub)/i.test(lower) &&
    /(take\s+me\s+to|go\s+to|open|visit|navigate\s+to|launch|redirect|show\s+me)/i.test(lower) &&
    !/\b(add|edit|change|update|remove|delete|replace|set)\b.*\b(on my resume|to my resume|in personal|in header|url on resume|link on resume)\b/i.test(
      lower
    )
  ) {
    const platforms: ProfilePlatform[] = [];
    if (/linked\s*in/i.test(message)) platforms.push("linkedin");
    if (/git\s*hub/i.test(message)) platforms.push("github");

    const foundLines: string[] = [];
    const missingLines: string[] = [];

    for (const platform of platforms) {
      const target = extractTargetForPlatform(message, platform);
      onEvent({ event: "tool-call", data: { toolName: "open_profile_link", input: { platform, target } } });
      const result = await resolveProfileLinkTool({ resumeId: resume.id, userId, platform, target });
      onEvent({ event: "tool-result", data: { toolName: "open_profile_link", output: result } });

      if (result.found && result.url) {
        const action: ProfileNavigationAction = {
          type: "open_url",
          platform: result.platform,
          url: result.url,
          label: result.label,
          source: result.source === "missing" ? "query" : result.source,
        };
        if (!navigationActions.some((a) => a.url === action.url)) {
          navigationActions.push(action);
        }
        onEvent({ event: "navigation", data: action });
        foundLines.push(`- [${result.label}](${result.url}) (\`${result.url}\`)`);
      } else {
        missingLines.push(
          `- ${result.reason || `No ${platform === "linkedin" ? "LinkedIn" : "GitHub"} profile URL is available.`} Share your username or full profile URL and I can open it or stage adding it to your resume.`
        );
      }
    }

    if (foundLines.length > 0) {
      reply = `Taking you to the requested profile${foundLines.length > 1 ? "s" : ""}:\n${foundLines.join("\n")}`;
      if (missingLines.length > 0) {
        reply += `\n\n${missingLines.join("\n")}`;
      }
    } else {
      reply = missingLines.join("\n");
    }
  }
  // Live job search. Asks for a city, and uses India when the user says anywhere.
  else if (
    (
      /(show\s+(?:me\s+)?.*?\bjobs?\b|jobs?\s+(?:for|in)\b|openings?\s+(?:for|in)\b|search\s+jobs)/i.test(lower) ||
      (input.priorMessages?.some(
        (m) => m.role === "assistant" && typeof m.content === "string" && /which city should i search in/i.test(m.content)
      ) &&
        !/\b(hi|hello|bye|ats|score|summary|skill|project|template|color|font|linkedin|github)\b/i.test(lower))
    ) &&
    !/\b(which|what|suggest)\b.*\broles?\b/i.test(lower) &&
    !/\buploaded\s+resume\b/i.test(lower)
  ) {
    const extractRoleFromText = (text: string): string => {
      const roleFromFor = text.match(/\b(?:jobs?|openings?)\s+for\s+([A-Za-z0-9.+/#&\s-]{2,60}?)(?=\s+\b(?:in|at|near|anywhere)\b|\s*$|[.?!])/i)?.[1]?.trim();
      const roleFromPrefix = text.match(/\bshow\s+(?:me\s+)?([A-Za-z0-9.+/#&\s-]{2,60}?)\s+(?:jobs?|openings?)\b/i)?.[1]?.trim();
      const wantsResumeRole = /\b(my\s+role|my\s+resume|matching\s+my\s+resume)\b/i.test(text);
      return (
        (wantsResumeRole ? resume.personal.jobTitle : "") ||
        (roleFromFor && !/\bmy\s+role\b/i.test(roleFromFor) ? roleFromFor : "") ||
        (roleFromPrefix && !/\b(any|some|live|the)\b/i.test(roleFromPrefix) ? roleFromPrefix : "") ||
        ""
      ).trim();
    };

    const lastAssistantText =
      [...(input.priorMessages || [])].reverse().find((m) => m.role === "assistant" && typeof m.content === "string")?.content || "";
    const isAnsweringCityPrompt = typeof lastAssistantText === "string" && /which city should i search in/i.test(lastAssistantText);
    const locMatch = message.match(/\b(?:in|at|near)\s+([A-Za-z][A-Za-z\s,]{1,40}?)(?=\s*$|[.?!])/i);
    const location = /\banywhere\b/i.test(lower)
      ? "India"
      : locMatch?.[1]?.trim() || (isAnsweringCityPrompt && /^[a-z][a-z\s,]{1,40}$/i.test(message.trim()) ? message.trim() : "");

    let role = extractRoleFromText(message);
    if (!role && isAnsweringCityPrompt) {
      const priorUserMsgs = [...(input.priorMessages || [])].reverse().filter((m) => m.role === "user");
      for (const prior of priorUserMsgs) {
        if (typeof prior.content === "string") {
          const prevRole = extractRoleFromText(prior.content);
          if (prevRole) {
            role = prevRole;
            break;
          }
        }
      }
    }

    if (!role) {
      reply = "Which role would you like me to search job openings for?";
    } else if (!location) {
      reply = "Which city should I search in?";
    } else {
      onEvent({ event: "tool-call", data: { toolName: "search_jobs", input: { role, location } } });
      const res = await searchJobs(role, location);
      jobSearch = res;
      onEvent({ event: "tool-result", data: { toolName: "search_jobs", output: res } });
      onEvent({ event: "job-search", data: res });
      if (res.jobs.length > 0) {
        const lines = res.jobs
          .map((job, idx) => `${idx + 1}. **${job.title}** — ${job.company_name} (${job.location}${job.posted_at ? ` · ${job.posted_at}` : ""}) — [Apply](${job.apply_link})`)
          .join("\n");
        reply = `Here are job openings for **${res.role}** in **${res.location}**:\n\n${lines}`;
      } else {
        reply = res.message;
      }
    }
  }
  else if (
    /(job\s*openings?|open\s*positions?|vacanc|hiring|suggest\s*(?:me\s+)?(?:the\s+)?(?:best\s+)?roles?|which\s+role|what\s+role|roles?\s+(?:fit|match|suit|for|based\s+on)|find\s+jobs|show\s+(?:me\s+)?(?:the\s+)?(?:matching\s+|best\s+)?jobs?|job\s+suggestions?|jobs?\s+(?:for|matching|based\s+on)\s+(?:my\s+|the\s+)?(?:uploaded\s+)?resume)/i.test(lower)
  ) {
    const locMatch = message.match(/\b(?:in|near|at)\s+([A-Za-z][A-Za-z\s,]{2,35}?)(?=\s+(?:for|remote|onsite|hybrid|$|[.?]))/i);
    const location = locMatch?.[1]?.trim();
    const workMode = /\bremote\b/i.test(lower) ? "remote" : /\bhybrid\b/i.test(lower) ? "hybrid" : /\bonsite|on-site\b/i.test(lower) ? "onsite" : "any";
    onEvent({ event: "tool-call", data: { toolName: "suggest_roles_and_openings", input: { location, workMode } } });
    const sug = await suggestRoleAndJobOpeningsTool({ resumeId: resume.id, userId, location, workMode });
    jobSuggestions = sug;
    onEvent({ event: "tool-result", data: { toolName: "suggest_roles_and_openings", output: sug } });
    onEvent({ event: "job-suggestions", data: sug });
    const roleLines = sug.suggestedRoles
      .map((item, index) => `${index + 1}. **${item.roleTitle}** (**${item.matchScore}% match**)\n   - *Matched skills:* ${item.matchedSkills.length ? item.matchedSkills.join(", ") : "Profile headline and experience"}\n   - *Why it fits:* ${item.reason}`)
      .join("\n");
    const openingLines = sug.liveOpenings.length > 0
      ? `\n\n**Live job openings**\n${sug.liveOpenings.map((opening) => `- [**${opening.title}** — ${opening.company}](${opening.url}) (${opening.location}${opening.salary ? ` · ${opening.salary}` : ""} · via ${opening.source})`).join("\n")}`
      : "";
    reply =
      `Based on your resume (**${sug.experienceLevel}** level · ${sug.detectedLocation}), here are the best-matching roles:\n\n` +
      roleLines +
      openingLines +
      `\n\nAsk me if you want the resume tailored for one of these roles.`;
  }
  // 2a. Section layout changes (swap, move, reorder, hide, show sections)
  else if (isLayoutIntent(lower)) {
    const layoutResult = buildLayoutFallbackDecision(message, resume);
    if ("reply" in layoutResult) {
      reply = layoutResult.reply;
    } else {
      await emitProposal(
        "layout",
        "update",
        layoutResult.proposedData,
        layoutResult.explanation
      );
      reply = layoutResult.chatReply;
    }
  }
  // 2. Template change
  else if (lower.includes("template") && (lower.includes("change") || lower.includes("switch") || lower.includes("use"))) {
    const matchedTemplate = ALLOWED_TEMPLATE_IDS.find((t) => lower.includes(t) || lower.includes(t.replace(/-/g, " ")));
    const targetTemplate = matchedTemplate || (lower.includes("ats") ? "jakes-resume" : "rezi-compact");
    await emitProposal(
      "template",
      "update",
      { templateId: targetTemplate },
      `Prepared template switch from "${resume.templateId}" to "${targetTemplate}" while preserving all existing resume content.`
    );
    reply = `I staged a template change to **${targetTemplate}**. Your resume content remains untouched; click **Accept & Apply** to update the preview and PDF.`;
  }
  // 2b. Specific line/bullet/summary inline formatting (bold, unbold, make shorter/smaller)
  else if (isLineFormatIntent(lower)) {
    const decision = buildLineFormatFallbackDecision(message, resume);
    if (decision.type === "proposal") {
      await emitProposal(
        decision.section,
        "update",
        decision.proposedData,
        decision.explanation,
        decision.targetId
      );
      reply = decision.chatReply;
    } else {
      reply = decision.reply;
    }
  }
  // 2c. Theme styling (fonts, sizes, font colors, text weight, divider line thickness/length, spacing, margin) independent of template
  else if (isThemeStylingIntent(lower)) {
    const decision = buildThemeFallbackDecision(message, resume);
    if (decision.type === "proposal") {
      await emitProposal("theme", "update", decision.patch, decision.explanation);
      reply = decision.chatReply;
    } else {
      reply = decision.reply;
    }
  }
  // 3. Add skills
  else if (
    (lower.includes("add") || lower.includes("include")) &&
    (lower.includes("skill") || lower.includes("python") || lower.includes("typescript") || lower.includes("docker"))
  ) {
    const afterAdd = message
      .replace(/^.*?\b(?:add|include)\b/i, "")
      .replace(/\b(?:to|in|into)\s+(?:my\s+)?(?:[\w-]+\s+)?skills?\b.*$/i, "")
      .replace(/\bskills?\b/gi, "")
      .trim();
    const parsedSkills = afterAdd
      .split(/,|and|\//i)
      .map((s) => s.replace(/^and\s+/i, "").replace(/[.!?]+$/, "").trim())
      .filter((s) => s.length > 0 && s.length <= 40);

    if (parsedSkills.length === 0) {
      reply = "Which specific skills would you like me to add to your Skills section (for example: Python, TypeScript, PostgreSQL)?";
    } else {
      await emitProposal(
        "skills",
        "add",
        { skills: parsedSkills },
        `Added ${parsedSkills.join(", ")} to your Skills section.`
      );
      reply = `I staged adding **${parsedSkills.join(", ")}** to your Skills section. Review the diff card and click **Accept & Apply** to save and regenerate the PDF.`;
    }
  }
  // 4. Delete whole section or remove specific item across resume sections
  else if (/\b(?:delete|remove|drop|clear|wipe|erase|get rid of)\b/i.test(lower)) {
    const deletionDecision = buildDeletionFallbackDecision(message, resume);
    if (deletionDecision.type === "proposal") {
      await emitProposal(
        deletionDecision.section,
        "remove",
        deletionDecision.proposedData,
        deletionDecision.explanation,
        deletionDecision.targetId
      );
      reply = deletionDecision.chatReply;
    } else {
      reply = deletionDecision.reply;
    }
  }
  // 5. Add new project
  else if ((lower.includes("add") || lower.includes("create")) && lower.includes("project")) {
    const titleMatch = message.match(/project(?:\s+called|\s+named|:)?\s+["']?([^"'\n,.]+)["']?/i);
    if (!titleMatch || /^(to my resume|please)$/i.test(titleMatch[1].trim())) {
      reply =
        "Please share these missing details to add the project:\n" +
        "1. Project title?\n" +
        "2. Technologies used?\n" +
        "3. Key deliverables or outcomes (and timeframe)?";
    } else {
      const title = titleMatch[1].trim();
      const techMatch = message.match(/(?:using|with|tech(?:nologies)?[:\s]+)([^.\n]+)/i);
      const technologies = techMatch
        ? techMatch[1].split(/,|and/i).map((t) => t.trim()).filter(Boolean)
        : [];
      await emitProposal(
        "projects",
        "add",
        {
          title,
          technologies,
          description: `Built ${title}${technologies.length ? ` using ${technologies.join(", ")}` : ""}.`,
          bullets: [`Built ${title}${technologies.length ? ` using ${technologies.join(", ")}` : ""}.`],
        },
        `Added project "${title}" to your Projects section.`
      );
      reply = `I staged a new project entry for **${title}**. Review the preview card and click **Accept & Apply** to save it.`;
    }
  }
  // 6. Improve summary / ATS-friendly / Backend Developer tailoring
  else if (
    lower.includes("summary") ||
    lower.includes("ats") ||
    lower.includes("backend developer") ||
    lower.includes("tailor") ||
    lower.includes("improve my resume")
  ) {
    const allSkills = resume.skills.flatMap((g) => g.skills);
    const skillHighlight = allSkills.slice(0, 5).join(", ");
    const roleLabel = lower.includes("backend")
      ? "Backend Developer"
      : resume.personal.jobTitle || "Software Engineer";
    const baseSummary = resume.summary.trim();
    const improvedSummary = baseSummary
      ? `${roleLabel} specializing in ${skillHighlight || "scalable software engineering"}. ${baseSummary
          .replace(/\bwas responsible for\b/gi, "Led")
          .replace(/\bworked on\b/gi, "Engineered")}`
      : `${roleLabel}${skillHighlight ? ` experienced in ${skillHighlight}` : ""}, focused on reliable architecture, clean APIs, and measurable engineering delivery.`;

    await emitProposal(
      "summary",
      "update",
      { summary: improvedSummary },
      lower.includes("ats")
        ? "Refined professional summary with ATS-friendly role alignment and verified existing skills without altering factual history."
        : "Enhanced professional summary clarity and impact using only facts already present in your resume."
    );
    reply =
      "I prepared an improved **Professional Summary** based strictly on your existing skills and background. Review the proposed text below and click **Accept & Apply** to apply it and refresh the PDF preview.";
  }
  // 6b. Rename role / job title
  else if (
    /(rename|change|update|set).*(role|title|headline)/i.test(lower) &&
    !/work experience description/i.test(lower)
  ) {
    const match = message.match(/\bto\s+["']?([^"'\n.]+)["']?$/i);
    const nextTitle = match ? match[1].trim() : "";
    if (!nextTitle) {
      reply = "What job title or role name would you like to set on your resume?";
    } else {
      await emitProposal(
        "personal",
        "update",
        { jobTitle: nextTitle },
        `Updated your target headline role title from "${resume.personal.jobTitle || "(none)"}" to "${nextTitle}".`
      );
      reply = `I staged updating your headline role to **${nextTitle}**. Click **Accept & Apply** on the preview card to save it and refresh the PDF.`;
    }
  }
  // 6c. Add work experience entry (offline fallback)
  else if (/(add|include|create).*(work\s*experience|experience|job|role\s+at)/i.test(lower)) {
    const compMatch =
      message.match(/\b(?:at|for)\s+([A-Z][\w.& -]{1,40}?)(?=\s+(?:where|as|from|since|in|on)\b|$|[.,])/i) ||
      message.match(/\b(?:at|for)\s+([^\s,]+(?:\s+[^\s,]+)?)/i);
    const roleMatch =
      message.match(/\bas\s+(?:a|an)\s+([^,.]+?)(?=\s+(?:from|at|for|since|in|using|with)\b|$|[.,])/i) ||
      message.match(/\brole\s+(?:of|as)?\s*([^,.]+?)(?=\s+(?:at|for|from|since)\b|$|[.,])/i);
    const company = compMatch?.[1]?.trim() || "";
    const jobTitle = roleMatch?.[1]?.trim() || "";
    if (!company || !jobTitle) {
      reply =
        "Please share the missing work experience details:\n" +
        "1. Company name and job title?\n" +
        "2. Start and end dates (month/year, or Present)?\n" +
        "3. Key responsibilities or achievements?";
    } else {
      await emitProposal(
        "experience",
        "add",
        {
          jobTitle,
          company,
          bullets: [`Worked as ${jobTitle} at ${company}.`],
          description: `Worked as ${jobTitle} at ${company}.`,
        },
        `Added work experience as "${jobTitle}" at "${company}" while preserving all existing work history.`
      );
      reply = `I staged adding **${jobTitle} at ${company}** to your Work Experience. Click **Accept & Apply** on the preview card to save it.`;
    }
  }
  // 6d. Direct field / optional-section updates (achievements, certifications, languages, interests, summary, personal contact)
  else if (
    /\b(?:add|include|append|update|change|set|edit|modify)\b/i.test(lower) &&
    /\b(?:achievements?|accomplishments?|awards?|certifications?|certificates?|certs?|languages?|interests?|hobbies|hobby|email|phone|location|linkedin|github|website|portfolio)\b/i.test(
      lower
    )
  ) {
    const decision = buildSectionUpdateFallbackDecision(message, resume);
    if (decision.type === "proposal") {
      await emitProposal(
        decision.section,
        decision.operation,
        decision.proposedData,
        decision.explanation,
        decision.targetId
      );
      reply = decision.chatReply;
    } else {
      reply = decision.reply;
    }
  }
  // 7. Improve work experience
  else if (lower.includes("experience") || lower.includes("work")) {
    const workList = resume.experience.filter((e) => !/intern/i.test(`${e.employmentType || ""} ${e.jobTitle}`));
    if (workList.length === 0) {
      reply = "You don't have any work experience entries yet. Share a role, company, and dates if you'd like me to add one.";
    } else {
      const target = workList[0];
      const existingBullets = target.bullets.length > 0
        ? target.bullets
        : target.description.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (existingBullets.length === 0) {
        reply = `Your role at **${target.company}** (${target.jobTitle}) has no description bullets yet. Tell me what you accomplished there so I can draft impactful bullets without fabricating facts.`;
      } else {
        const improvedBullets = strengthenBullets(existingBullets);
        await emitProposal(
          "experience",
          "update",
          { bullets: improvedBullets, description: improvedBullets.join("\n") },
          `Strengthened action verbs and ATS phrasing for "${target.jobTitle}" at "${target.company}" while preserving all underlying facts.`,
          target.id
        );
        reply = `I staged stronger, action-oriented wording for **${target.jobTitle} at ${target.company}**. Click **Accept & Apply** to save and update your PDF.`;
      }
    }
  }
  // 8. Refuse unrelated queries or summarize existing resume
  else if (
    isClearlyUnrelatedToResume(message, jobDescription) ||
    (!STOP_RESUME_TERMS.test(lower) && !/\b(hi|hello|hey|help|review|audit|overview|feedback|what can you|show)\b/i.test(lower))
  ) {
    reply = OUT_OF_SCOPE_REFUSAL;
  } else {
    const skillCount = resume.skills.reduce((acc, g) => acc + g.skills.length, 0);
    reply =
      `Here is what I currently see on **${resume.title}** (template: \`${resume.templateId}\`):\n` +
      `- **Candidate:** ${resume.personal.fullName || "Unnamed"} (${resume.personal.jobTitle || "No title set"})\n` +
      `- **Skills:** ${skillCount} listed\n` +
      `- **Work Experience:** ${resume.experience.length} entries\n` +
      `- **Projects:** ${resume.projects.length} entries\n` +
      `- **Education:** ${resume.education.length} entries\n\n` +
      `Ask me to add skills, rewrite your summary, improve experience bullets, add/remove projects, switch templates, or paste a job description to tailor your resume.`;
  }

  const tokens = reply.split(/(\s+)/);
  for (const token of tokens) {
    if (!token) continue;
    onEvent({ event: "text-delta", data: { delta: token } });
  }

  return { text: reply, proposals: createdProposals, actions: navigationActions, jobSuggestions, jobSearch };
}

const STOP_RESUME_TERMS =
  /\b(resume|cv|curriculum|summary|profile|skill|skills|experience|internship|work history|employment|job|role|title|headline|project|projects|education|degree|gpa|certification|certifications|certs|language|languages|achievement|achievements|accomplishment|award|awards|publication|publications|volunteer|leadership|interest|interests|hobbies|hobby|reference|references|template|theme|color|colour|font|heading|header|margin|spacing|size|bigger|larger|smaller|tiny|huge|bold|bolder|italic|thinner|thicker|lighter|heavier|weight|line|lines|divider|underline|border|thickness|width|length|typography|serif|sans|monospace|px|pt|ats|tailor|bullet|pdf|section|sections|layout|order|rearrange|reorder|re-order|re-arrange|swap|switch|hide|unhide|academics|portfolio|linkedin|linked\s+in|github|git\s+hub|proposal|apply|accept|decline)\b/i;

const THEME_COLOR_NAMES = [
  "dark blue", "sky blue", "royal blue", "dark green", "forest green",
  "navy", "blue", "indigo", "purple", "violet", "crimson", "burgundy",
  "maroon", "rose", "pink", "red", "emerald", "green", "teal", "cyan",
  "orange", "amber", "gold", "brown", "black", "charcoal", "slate", "gray", "grey", "sky",
];

const THEME_FONT_MAP: Array<[RegExp, string]> = [
  [/\bplus\s+jakarta(?:\s+sans)?\b/i, "Plus Jakarta Sans"],
  [/\btimes(?:\s+new\s+roman)?\b/i, "Times New Roman"],
  [/\bplayfair(?:\s+display)?\b/i, "Playfair Display"],
  [/\blibre\s+baskerville\b/i, "Libre Baskerville"],
  [/\bsource\s+sans(?:\s+3)?\b/i, "Source Sans 3"],
  [/\bsource\s+code(?:\s+pro)?\b/i, "Source Code Pro"],
  [/\bjetbrains\s+mono\b/i, "JetBrains Mono"],
  [/\bfira\s+code\b/i, "Fira Code"],
  [/\bfira\s+sans\b/i, "Fira Sans"],
  [/\broboto\s+mono\b/i, "Roboto Mono"],
  [/\bopen\s+sans\b/i, "Open Sans"],
  [/\bwork\s+sans\b/i, "Work Sans"],
  [/\bdm\s+sans\b/i, "DM Sans"],
  [/\bcrimson\s+text\b/i, "Crimson Text"],
  [/\bpt\s+serif\b/i, "PT Serif"],
  [/\bcourier(?:\s+new)?\b|\bmono(?:space)?\b/i, "Courier"],
  [/\bmerriweather\b/i, "Merriweather"],
  [/\bmontserrat\b/i, "Montserrat"],
  [/\bgaramond\b/i, "Garamond"],
  [/\bgeorgia\b/i, "Georgia"],
  [/\bhelvetica\b/i, "Helvetica"],
  [/\bpoppins\b/i, "Poppins"],
  [/\braleway\b/i, "Raleway"],
  [/\boutfit\b/i, "Outfit"],
  [/\bnunito\b/i, "Nunito"],
  [/\broboto\b/i, "Roboto"],
  [/\barial\b/i, "Arial"],
  [/\binter\b/i, "Inter"],
  [/\blato\b/i, "Lato"],
  [/\blora\b/i, "Lora"],
  [/\bbitter\b/i, "Bitter"],
  [/\bserif\b(?!.*sans)/i, "Times New Roman"],
  [/\bsans(?:-|\s)?serif\b/i, "Plus Jakarta Sans"],
];

function isDividerLineReference(lower: string): boolean {
  return /\b(?:divider|horizontal|separator|border|underline|rule)\b/i.test(lower) ||
    /\bline(?:s)?\s+(?:under|below|beneath)\b/i.test(lower) ||
    (/\blines?\b/i.test(lower) && !/\b(?:bullet|summary|experience|project|first\s+line|second\s+line|third\s+line|sentence)\b/i.test(lower));
}

function isLineFormatIntent(lower: string): boolean {
  if (lower.includes("template")) return false;
  if (isDividerLineReference(lower)) return false;
  const targetsContent =
    /\b(?:bullet|point|sentence|first\s+line|second\s+line|third\s+line|last\s+line|this\s+line)\b/i.test(lower) ||
    (/\b(?:bold|unbold|make\s+.*shorter|shorten|trim)\b/i.test(lower) &&
      /\b(?:summary|experience|project|projects|achievement|achievements|headline|job\s*title)\b/i.test(lower) &&
      !/\b(?:heading|headings|header|font|text\s+weight)\b/i.test(lower));
  return targetsContent && /\b(?:bold|unbold|thinner|lighter|normal|regular|smaller|shorter|shorten|trim|thicker|bolder|italic)\b/i.test(lower);
}

function stripBoldMarkers(text: string): string {
  return text.replace(/\*\*(.*?)\*\*/g, "$1");
}

function wrapBoldMarkers(text: string): string {
  const clean = stripBoldMarkers(text).trim();
  return clean ? `**${clean}**` : clean;
}

function shortenLineText(text: string): string {
  const trimmed = text.trim();
  const simplified = trimmed
    .replace(/\b(?:in order to|for the purpose of)\b/gi, "to")
    .replace(/\b(?:successfully|effectively|efficiently|proactively)\s+/gi, "")
    .replace(/\b(?:was responsible for|worked on)\b/gi, "Led")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (simplified !== trimmed && simplified.length < trimmed.length) {
    return simplified;
  }
  const words = trimmed.split(/\s+/);
  if (words.length > 10) {
    return `${words.slice(0, Math.max(7, Math.ceil(words.length * 0.72))).join(" ").replace(/[,:;]+$/, "")}.`;
  }
  return trimmed;
}

function extractOrdinalIndex(lower: string): number {
  if (/\b(?:last|final|bottom)\b/i.test(lower)) return -1;
  if (/\b(?:second|2nd|two|bullet\s*2|line\s*2)\b/i.test(lower)) return 1;
  if (/\b(?:third|3rd|three|bullet\s*3|line\s*3)\b/i.test(lower)) return 2;
  if (/\b(?:fourth|4th|four|bullet\s*4|line\s*4)\b/i.test(lower)) return 3;
  return 0;
}

type LineFormatDecision =
  | {
      type: "proposal";
      section: SupportedSection;
      proposedData: Record<string, unknown>;
      explanation: string;
      chatReply: string;
      targetId?: string;
    }
  | { type: "reply"; reply: string };

function buildLineFormatFallbackDecision(
  message: string,
  resume: BuilderResumePayload
): LineFormatDecision {
  const lower = message.toLowerCase();
  const wantUnbold = /\b(?:unbold|remove\s+bold|normal|regular|thinner|lighter)\b/i.test(lower);
  const wantShorten = /\b(?:shorter|shorten|smaller|trim|condense|concise)\b/i.test(lower) && !/\b(?:font\s*size|px|pt)\b/i.test(lower);
  const wantBold = !wantUnbold && !wantShorten && /\b(?:bold|bolder|thicker)\b/i.test(lower);
  const quoted = message.match(/["']([^"'\n]{3,160})["']/)?.[1]?.trim();

  const applyTransform = (line: string): string => {
    if (quoted && line.toLowerCase().includes(quoted.toLowerCase())) {
      const re = new RegExp(quoted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      return wantUnbold
        ? stripBoldMarkers(line)
        : wantBold
          ? line.replace(re, (m) => `**${stripBoldMarkers(m)}**`)
          : shortenLineText(line);
    }
    if (wantUnbold) return stripBoldMarkers(line);
    if (wantBold) return wrapBoldMarkers(line);
    if (wantShorten) return shortenLineText(line);
    return line;
  };

  // Summary line formatting
  if (/\bsummary\b/i.test(lower) && !/\b(?:project|experience|work)\b/i.test(lower)) {
    if (!resume.summary.trim()) {
      return { type: "reply", reply: "Your Professional Summary is currently empty." };
    }
    const lines = resume.summary.split(/\r?\n/);
    const idx = extractOrdinalIndex(lower);
    let nextSummary: string;
    if (/\b(?:first|second|third|last|\d+(?:st|nd|rd|th))\s+line\b/i.test(lower) && lines.length > 1) {
      const targetIdx = idx < 0 ? lines.length - 1 : Math.min(idx, lines.length - 1);
      lines[targetIdx] = applyTransform(lines[targetIdx]);
      nextSummary = lines.join("\n");
    } else {
      nextSummary = applyTransform(resume.summary);
    }
    return {
      type: "proposal",
      section: "summary",
      proposedData: { summary: nextSummary },
      explanation: `${wantUnbold ? "Removed bold formatting from" : wantShorten ? "Shortened" : "Bolded"} your Professional Summary text.`,
      chatReply: `I staged updating the formatting in your **Professional Summary**. Review Original vs. Changed Content and click **Accept & Apply** to preview the PDF.`,
    };
  }

  // Project bullet/line formatting
  const matchedProj =
    resume.projects.find((p) => lower.includes(p.title.toLowerCase())) ||
    (/\bproject\b/i.test(lower) ? resume.projects[0] : undefined);
  if (matchedProj) {
    const existingBullets = matchedProj.bullets?.length
      ? [...matchedProj.bullets]
      : matchedProj.description.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (existingBullets.length === 0) {
      return { type: "reply", reply: `Project **${matchedProj.title}** doesn't have any bullet lines yet.` };
    }
    const ord = extractOrdinalIndex(lower);
    const quoteIdx = quoted
      ? existingBullets.findIndex((b) => stripBoldMarkers(b).toLowerCase().includes(quoted.toLowerCase()))
      : -1;
    const targetIdx = quoteIdx >= 0 ? quoteIdx : ord < 0 ? existingBullets.length - 1 : Math.min(ord, existingBullets.length - 1);
    existingBullets[targetIdx] = applyTransform(existingBullets[targetIdx]);
    return {
      type: "proposal",
      section: "projects",
      targetId: matchedProj.id,
      proposedData: { bullets: existingBullets, description: existingBullets.join("\n") },
      explanation: `${wantUnbold ? "Removed bold" : wantShorten ? "Made bullet shorter" : "Made bullet bold"} in project "${matchedProj.title}".`,
      chatReply: `I staged updating bullet #${targetIdx + 1} in **${matchedProj.title}**. Click **Accept & Apply** to render the updated PDF.`,
    };
  }

  // Experience bullet/line formatting
  const matchedExp =
    resume.experience.find(
      (e) => lower.includes(e.company.toLowerCase()) || lower.includes(e.jobTitle.toLowerCase())
    ) || resume.experience[0];
  if (matchedExp) {
    const existingBullets = matchedExp.bullets.length
      ? [...matchedExp.bullets]
      : matchedExp.description.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (existingBullets.length === 0) {
      return { type: "reply", reply: `**${matchedExp.jobTitle} at ${matchedExp.company}** doesn't have any bullet lines yet.` };
    }
    const ord = extractOrdinalIndex(lower);
    const quoteIdx = quoted
      ? existingBullets.findIndex((b) => stripBoldMarkers(b).toLowerCase().includes(quoted.toLowerCase()))
      : -1;
    const targetIdx = quoteIdx >= 0 ? quoteIdx : ord < 0 ? existingBullets.length - 1 : Math.min(ord, existingBullets.length - 1);
    existingBullets[targetIdx] = applyTransform(existingBullets[targetIdx]);
    return {
      type: "proposal",
      section: "experience",
      targetId: matchedExp.id,
      proposedData: { bullets: existingBullets, description: existingBullets.join("\n") },
      explanation: `${wantUnbold ? "Removed bold" : wantShorten ? "Made bullet shorter" : "Made bullet bold"} in "${matchedExp.jobTitle}" at "${matchedExp.company}".`,
      chatReply: `I staged updating bullet #${targetIdx + 1} for **${matchedExp.jobTitle} at ${matchedExp.company}**. Click **Accept & Apply** to preview the PDF.`,
    };
  }

  return { type: "reply", reply: "Tell me which section or line you want to bold, unbold, or make shorter." };
}

function isThemeStylingIntent(lower: string): boolean {
  if (lower.includes("template")) return false;
  const hasStyleNoun =
    /\b(?:color|colour|font|typography|heading|headings|header|accent|font\s*size|text\s*size|spacing|margin|margins|line\s*height|line\s*spacing|divider|underline|border|rule|weight|thickness|width)\b/i.test(
      lower
    ) || /\b(?:text|lines?|name)\b/i.test(lower);
  const hasStyleVerbOrAdj =
    /\b(?:change|set|make|use|update|switch|apply|increase|decrease|reduce|enlarge|bigger|larger|smaller|tiny|huge|bold|bolder|thinner|thicker|lighter|heavier|slim|fine|normal|regular|remove|hide|px|pt)\b/i.test(
      lower
    ) || /#[0-9a-f]{3,6}\b/i.test(lower);
  return hasStyleNoun && hasStyleVerbOrAdj;
}

type ThemeFallbackDecision =
  | { type: "proposal"; patch: Record<string, unknown>; explanation: string; chatReply: string }
  | { type: "reply"; reply: string };

function extractClauseColors(clause: string, target: Record<string, unknown>) {
  const cl = clause.toLowerCase();
  const hexMatch = clause.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/i);
  const matchedColorName = THEME_COLOR_NAMES.find((c) => new RegExp(`\\b${c}\\b`, "i").test(cl));
  if (!hexMatch && !matchedColorName) return;
  const hex = normalizeColorValue(hexMatch ? hexMatch[0] : matchedColorName!);
  if (/\b(?:divider|underline|border|horizontal|rule)\b/i.test(cl)) {
    target.dividerColor = hex;
  } else if (/\bname\b/i.test(cl)) {
    target.nameColor = hex;
  } else if (/\b(?:heading|headings|header|section\s+title)\b/i.test(cl)) {
    target.headingColor = hex;
    if (/\b(?:accent|border|bullet|line)\b/i.test(cl)) target.primaryColor = hex;
  } else if (/\b(?:text|body|content|paragraph|font\s+colo[u]?r|letter)\b/i.test(cl)) {
    target.textColor = hex;
  } else {
    target.primaryColor = hex;
    target.headingColor = hex;
  }
}

function buildThemeFallbackDecision(
  message: string,
  resume: BuilderResumePayload
): ThemeFallbackDecision {
  const lower = message.toLowerCase();
  const rawPatch: Record<string, unknown> = {};
  const themeNow = resume.theme || {};
  const curFontSize = Number(themeNow.fontSize) || 14;
  const curHeadingSize = Number(themeNow.headingFontSize) || 14;
  const curNameSize = Number(themeNow.nameFontSize) || 22;
  const curLineHeight = Number(themeNow.lineHeight) || 1.45;
  const curSpacing = Number(themeNow.sectionSpacing) || 16;
  const curMargin = Number(themeNow.margin) || 36;

  // 1. Parse colors per clause so multi-color instructions ("headings navy and text black") work cleanly
  const clauses = message.split(/\s*(?:,|and|&)\s*/i).filter(Boolean);
  for (const clause of clauses) {
    extractClauseColors(clause, rawPatch);
  }
  if (!rawPatch.primaryColor && !rawPatch.headingColor && !rawPatch.textColor && !rawPatch.nameColor && !rawPatch.dividerColor) {
    extractClauseColors(message, rawPatch);
  }

  // 2. Parse font families per clause ("heading font Georgia and body font Inter")
  for (const clause of clauses) {
    const cl = clause.toLowerCase();
    const matchedFont = THEME_FONT_MAP.find(([re]) => re.test(clause))?.[1];
    if (!matchedFont) continue;
    if (/\b(?:heading|header|title|name)\b/i.test(cl)) {
      rawPatch.headingFont = matchedFont;
    } else if (/\b(?:body|text|content)\b/i.test(cl)) {
      rawPatch.fontFamily = matchedFont;
    } else {
      rawPatch.fontFamily = matchedFont;
      if (/\ball\s+fonts?\b|\beverything\b/i.test(cl)) {
        rawPatch.headingFont = matchedFont;
      }
    }
  }

  // 3. Parse font sizes per clause (explicit px/pt OR relative smaller/larger)
  for (const clause of clauses) {
    const cl = clause.toLowerCase();
    if (isDividerLineReference(cl) || /\bmargins?\b|\bspacing\b|\bline\s*height\b/i.test(cl)) continue;
    const explicitSizeMatch =
      clause.match(
        /(?:font\s*size|heading\s*(?:font\s*)?size|name\s*(?:font\s*)?size|text\s*size|size)\s*(?:to|as|of|=|:)?\s*(\d+(?:\.\d+)?)\s*(pt|px)?/i
      ) || clause.match(/(\d+(?:\.\d+)?)\s*(pt|px)\b/i);
    if (explicitSizeMatch) {
      const numVal = Number(explicitSizeMatch[1]);
      const unit = (explicitSizeMatch[2] || "").toLowerCase();
      const pxVal = unit === "pt" ? Math.round(((numVal * 14) / 9.5) * 10) / 10 : numVal;
      if (/\bname\b/i.test(cl)) {
        rawPatch.nameFontSize = pxVal;
      } else if (/\b(?:heading|headings|header)\b/i.test(cl)) {
        rawPatch.headingFontSize = pxVal;
      } else {
        rawPatch.fontSize = pxVal;
      }
      continue;
    }
    if (/\b(?:smaller|decrease|reduce|tiny|shrink|compact)\b/i.test(cl)) {
      if (/\bname\b/i.test(cl)) {
        rawPatch.nameFontSize = Math.max(14, curNameSize - 3);
      } else if (/\b(?:heading|headings|header)\b/i.test(cl)) {
        rawPatch.headingFontSize = Math.max(10, curHeadingSize - 2);
      } else {
        rawPatch.fontSize = Math.max(9.5, curFontSize - 2);
      }
    } else if (/\b(?:bigger|larger|increase|enlarge|grow)\b/i.test(cl)) {
      if (/\bname\b/i.test(cl)) {
        rawPatch.nameFontSize = Math.min(30, curNameSize + 3);
      } else if (/\b(?:heading|headings|header)\b/i.test(cl)) {
        rawPatch.headingFontSize = Math.min(22, curHeadingSize + 2);
      } else {
        rawPatch.fontSize = Math.min(20, curFontSize + 2);
      }
    }
  }

  // 4. Divider / horizontal line thickness, length, or removal per clause
  for (const clause of clauses) {
    const cl = clause.toLowerCase();
    if (!isDividerLineReference(cl)) continue;
    const explicitDividerWidth = clause.match(/(\d+(?:\.\d+)?)\s*(?:px|pt)\b/i);
    const explicitLen = clause.match(/(\d{2,3})\s*%/);
    if (/\b(?:remove|hide|none|off|no\s+lines?)\b/i.test(cl)) {
      rawPatch.dividerWidth = 0;
    } else if (explicitDividerWidth) {
      rawPatch.dividerWidth = Number(explicitDividerWidth[1]);
    } else if (/\b(?:thicker|thick|bold|heavy|bolder)\b/i.test(cl)) {
      rawPatch.dividerWidth = 2.5;
    } else if (/\b(?:thinner|thin|hairline|fine|slim|lighter)\b/i.test(cl)) {
      rawPatch.dividerWidth = 0.5;
    } else if (/\b(?:normal|regular|default|medium)\b/i.test(cl)) {
      rawPatch.dividerWidth = 1;
    }
    if (explicitLen) {
      rawPatch.dividerLength = Number(explicitLen[1]);
    } else if (/\b(?:shorter|smaller)\b/i.test(cl)) {
      rawPatch.dividerLength = 50;
      if (rawPatch.dividerWidth === undefined) rawPatch.dividerWidth = 0.7;
    } else if (/\b(?:longer|full\s*width)\b/i.test(cl)) {
      rawPatch.dividerLength = 100;
    }
  }

  // 5. Font weights per clause (bold / thicker vs thinner / lighter / normal / unbold)
  for (const clause of clauses) {
    const cl = clause.toLowerCase();
    if (isDividerLineReference(cl)) continue;
    if (!/\b(?:bold|bolder|thicker|heavy|thinner|thin|lighter|light|unbold|normal|regular)\b/i.test(cl)) continue;
    const targetWeight = /\b(?:ultra[-\s]?thin|very\s+thin)\b/i.test(cl)
      ? 300
      : /\b(?:unbold|normal|regular|thin|thinner|lighter|light)\b/i.test(cl)
        ? 400
        : 700;
    if (/\bname\b/i.test(cl)) {
      rawPatch.nameFontWeight = targetWeight;
    } else if (/\b(?:heading|headings|header)\b/i.test(cl)) {
      rawPatch.headingFontWeight = targetWeight;
    } else {
      rawPatch.bodyFontWeight = targetWeight;
    }
  }

  // 6. Line height, section spacing, page margins
  const lhMatch = message.match(/line\s*(?:height|spacing)\s*(?:to|of|=|:)?\s*(\d+(?:\.\d+)?)/i);
  if (lhMatch) rawPatch.lineHeight = Number(lhMatch[1]);
  else if (/\b(?:tighter|less)\s+line/i.test(lower)) rawPatch.lineHeight = Math.max(1.2, curLineHeight - 0.15);
  else if (/\b(?:more|wider|looser)\s+line/i.test(lower)) rawPatch.lineHeight = Math.min(1.8, curLineHeight + 0.15);

  const spacingMatch = message.match(/(?:section\s*)?spacing\s*(?:to|of|=|:)?\s*(\d+(?:\.\d+)?)/i);
  if (spacingMatch) rawPatch.sectionSpacing = Number(spacingMatch[1]);
  else if (/\b(?:tighter|less)\s+(?:section\s*)?spacing\b/i.test(lower)) rawPatch.sectionSpacing = Math.max(8, curSpacing - 4);
  else if (/\b(?:more|wider|larger)\s+(?:section\s*)?spacing\b/i.test(lower)) rawPatch.sectionSpacing = Math.min(26, curSpacing + 4);

  const marginMatch = message.match(/margins?\s*(?:to|of|=|:)?\s*(\d+(?:\.\d+)?)/i);
  if (marginMatch) rawPatch.margin = Number(marginMatch[1]);
  else if (/\b(?:smaller|narrower|tighter)\s+margins?\b/i.test(lower)) rawPatch.margin = Math.max(20, curMargin - 8);
  else if (/\b(?:larger|wider|bigger)\s+margins?\b/i.test(lower)) rawPatch.margin = Math.min(56, curMargin + 8);

  const patch = normalizeThemePayload(rawPatch);
  if (Object.keys(patch).length === 0) {
    return {
      type: "reply",
      reply:
        "Please specify what styling you want to change (for example: font Times New Roman, font size 12px or smaller, text color black, heading color navy, bold body text, or thinner/thicker divider lines).",
    };
  }

  const summaryParts = Object.entries(patch).map(([k, v]) => `${k}: ${String(v)}`);
  return {
    type: "proposal",
    patch,
    explanation: `Updated theme styling (${summaryParts.join(", ")}) while keeping template "${resume.templateId}" unchanged.`,
    chatReply: `I staged updating your resume styling (**${summaryParts.join(", ")}**). Review Original vs. Changed Content and click **Accept & Apply** to preview the updated PDF.`,
  };
}

interface MentionedSectionMatch {
  sectionKey: string;
  section: SupportedSection;
  label: string;
  customId?: string;
  index: number;
}

const SECTION_PHRASE_PATTERNS: Array<{ pattern: RegExp; rawAlias: string; label: string }> = [
  { pattern: /\bpersonal\s+(?:info|information|details)\b/i, rawAlias: "personal", label: "Personal Information" },
  { pattern: /\bcontact\s+(?:info|information|details)\b/i, rawAlias: "personal", label: "Personal Information" },
  { pattern: /\b(?:professional|career|executive|profile)\s+summary\b/i, rawAlias: "summary", label: "Professional Summary" },
  { pattern: /\b(?:about\s+me|career\s+objective|objective)\b/i, rawAlias: "summary", label: "Professional Summary" },
  { pattern: /\b(?:work|professional)\s+experience\b/i, rawAlias: "experience", label: "Work Experience" },
  { pattern: /\b(?:employment|work|career)\s+history\b/i, rawAlias: "experience", label: "Work Experience" },
  { pattern: /\binternships?\b/i, rawAlias: "internships", label: "Internships" },
  { pattern: /\b(?:key|academic|personal|side)\s+projects?\b/i, rawAlias: "projects", label: "Projects" },
  { pattern: /\b(?:technical|core|key|hard|soft)\s+skills?\b/i, rawAlias: "skills", label: "Skills" },
  { pattern: /\b(?:core\s+competencies|tech\s+stack)\b/i, rawAlias: "skills", label: "Skills" },
  { pattern: /\b(?:educational|academic)\s+background\b/i, rawAlias: "education", label: "Education" },
  { pattern: /\blicenses?\s+(?:&|and)\s+certifications?\b/i, rawAlias: "certifications", label: "Certifications" },
  { pattern: /\bhonou?rs?\s+(?:&|and)\s+awards?\b/i, rawAlias: "achievements", label: "Key Achievements" },
  { pattern: /\bkey\s+achievements?\b/i, rawAlias: "achievements", label: "Key Achievements" },
  { pattern: /\bhobbies?\s+(?:&|and)\s+interests?\b/i, rawAlias: "interests", label: "Interests" },
  { pattern: /\bvolunteer(?:ing)?(?:\s+experience)?\b/i, rawAlias: "volunteer", label: "Volunteer Experience" },
  { pattern: /\bleadership(?:\s+experience)?\b/i, rawAlias: "leadership", label: "Leadership" },
  { pattern: /\bcustom\s+sections?\b/i, rawAlias: "customSections", label: "Custom Section" },
  { pattern: /\bsummary\b/i, rawAlias: "summary", label: "Professional Summary" },
  { pattern: /\bexperience\b/i, rawAlias: "experience", label: "Work Experience" },
  { pattern: /\bprojects?\b/i, rawAlias: "projects", label: "Projects" },
  { pattern: /\bskills?\b/i, rawAlias: "skills", label: "Skills" },
  { pattern: /\beducation\b|\bacademics\b/i, rawAlias: "education", label: "Education" },
  { pattern: /\b(?:certifications?|certificates?|certs?)\b/i, rawAlias: "certifications", label: "Certifications" },
  { pattern: /\b(?:achievements?|accomplishments?|awards?)\b/i, rawAlias: "achievements", label: "Key Achievements" },
  { pattern: /\blanguages?\b/i, rawAlias: "languages", label: "Languages" },
  { pattern: /\b(?:interests?|hobbies|hobby)\b/i, rawAlias: "interests", label: "Interests" },
  { pattern: /\breferences?\b/i, rawAlias: "references", label: "References" },
  { pattern: /\bpublications?\b/i, rawAlias: "publications", label: "Publications" },
  { pattern: /\b(?:personal|header)\b/i, rawAlias: "personal", label: "Personal Information" },
];

function findMentionedSections(text: string, resume: BuilderResumePayload): MentionedSectionMatch[] {
  const matches: MentionedSectionMatch[] = [];
  const coveredRanges: Array<[number, number]> = [];
  const overlapsExisting = (start: number, end: number) =>
    coveredRanges.some(([s, e]) => start < e && end > s);

  for (const customSec of resume.customSections) {
    const title = customSec.title.trim();
    if (title.length < 3) continue;
    const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = new RegExp(`\\b${escaped}\\b`, "i").exec(text);
    if (m && !overlapsExisting(m.index, m.index + m[0].length)) {
      coveredRanges.push([m.index, m.index + m[0].length]);
      const sectionKey = customSec.id.startsWith("custom-") ? customSec.id : `custom-${customSec.id}`;
      matches.push({
        sectionKey,
        section: "customSections",
        label: title,
        customId: customSec.id,
        index: m.index,
      });
    }
  }

  for (const entry of SECTION_PHRASE_PATTERNS) {
    const flags = entry.pattern.flags.includes("g") ? entry.pattern.flags : `${entry.pattern.flags}g`;
    const re = new RegExp(entry.pattern.source, flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (overlapsExisting(start, end)) continue;
      // Avoid matching "header" inside "header color" or "header font"
      if (/\b(?:color|colour|font)\b/i.test(text.slice(end, end + 15))) continue;
      const normalized = normalizeSectionName(entry.rawAlias);
      if (!normalized || normalized === "layout" || normalized === "template" || normalized === "theme") continue;
      coveredRanges.push([start, end]);
      matches.push({
        sectionKey: normalized,
        section: normalized,
        label: entry.label,
        index: start,
      });
    }
  }

  matches.sort((a, b) => a.index - b.index);
  const seen = new Set<string>();
  return matches.filter((item) => {
    if (seen.has(item.sectionKey)) return false;
    seen.add(item.sectionKey);
    return true;
  });
}

function isLayoutIntent(lower: string): boolean {
  if (lower.includes("template") || /\b(?:color|colour|font|margin|spacing)\b/i.test(lower)) {
    return false;
  }
  const hasReorderVerb =
    /\b(?:swap|switch|exchange|interchange|trade|reorder|rearrange|re-order|re-arrange|arrange)\b/i.test(lower);
  const hasMoveVerb =
    /\b(?:move|put|place|bring|shift)\b/i.test(lower) &&
    /\b(?:above|before|below|after|under|behind|in front of|prior to|to\s+(?:the\s+)?top|to\s+(?:the\s+)?bottom|to\s+(?:the\s+)?end|first|last|\bup\b|\bdown\b)\b/i.test(lower);
  const hasHideShow =
    /\b(?:hide|unhide|show)\b/i.test(lower) &&
    /\b(?:section|sections|interests|hobbies|achievements|certifications|languages|references|projects|experience|skills|education|summary|publications|volunteer|leadership)\b/i.test(lower);
  return hasReorderVerb || hasMoveVerb || hasHideShow;
}

function buildLayoutFallbackDecision(
  message: string,
  resume: BuilderResumePayload
):
  | { proposedData: Record<string, unknown>; explanation: string; chatReply: string }
  | { reply: string } {
  const lower = message.toLowerCase();
  const mentioned = findMentionedSections(message, resume);

  // 1. Hide / show a section
  if (/\b(?:hide|unhide|show)\b/i.test(lower) && !/\b(?:swap|switch|reorder|rearrange|move)\b/i.test(lower)) {
    if (mentioned.length === 0) {
      return {
        reply: "Which resume section would you like to hide or show (for example: Interests, Achievements, or Certifications)?",
      };
    }
    const target = mentioned[0];
    const isHide = /\bhide\b/i.test(lower);
    if (isHide && target.section === "personal") {
      return {
        reply: "The Personal Information header is required on every resume and cannot be hidden.",
      };
    }
    return {
      proposedData: isHide ? { hideSection: target.sectionKey } : { showSection: target.sectionKey },
      explanation: `${isHide ? "Hid" : "Made visible"} the "${target.label}" section in your resume layout.`,
      chatReply: `I staged ${isHide ? "hiding" : "showing"} the **${target.label}** section. Click **Accept & Apply** to update the resume preview.`,
    };
  }

  // 2. Swap / switch / exchange two sections
  if (/\b(?:swap|switch|exchange|interchange|trade)\b/i.test(lower)) {
    if (mentioned.length < 2) {
      const orderPreview = resume.sectionOrder.join(" -> ");
      return {
        reply: `Please name the two resume sections you'd like to swap (for example: "swap projects and experience"). Your current order is: ${orderPreview}.`,
      };
    }
    const [first, second] = mentioned;
    return {
      proposedData: { swap: [first.sectionKey, second.sectionKey] },
      explanation: `Swapped the positions of "${first.label}" and "${second.label}" in your resume section order.`,
      chatReply: `I staged swapping **${first.label}** and **${second.label}** in your resume layout. Review the Original vs. Changed Section Order below and click **Accept & Apply** to update the preview.`,
    };
  }

  // 3. Move section relative to another or to top/bottom/up/down
  if (/\b(?:move|put|place|bring|shift)\b/i.test(lower)) {
    const positionMatch = lower.match(/\b(above|before|in front of|prior to|below|after|under|behind)\b/i);
    if (positionMatch && typeof positionMatch.index === "number") {
      const leftText = message.slice(0, positionMatch.index);
      const rightText = message.slice(positionMatch.index + positionMatch[0].length);
      const leftSections = findMentionedSections(leftText, resume);
      const rightSections = findMentionedSections(rightText, resume);
      const moving = leftSections[leftSections.length - 1];
      const anchor = rightSections[0];
      if (moving && anchor && moving.sectionKey !== anchor.sectionKey) {
        const isBefore = /^(?:above|before|in front of|prior to)$/i.test(positionMatch[1]);
        return {
          proposedData: isBefore
            ? { moveSection: moving.sectionKey, beforeSection: anchor.sectionKey }
            : { moveSection: moving.sectionKey, afterSection: anchor.sectionKey },
          explanation: `Moved "${moving.label}" ${isBefore ? "before" : "after"} "${anchor.label}" in your resume section order.`,
          chatReply: `I staged moving **${moving.label}** ${isBefore ? "above" : "below"} **${anchor.label}**. Review the Original vs. Changed Section Order and click **Accept & Apply** to save.`,
        };
      }
    }

    if (mentioned.length >= 1) {
      const target = mentioned[0];
      const position = /\b(?:to\s+(?:the\s+)?top|first)\b/i.test(lower)
        ? "top"
        : /\b(?:to\s+(?:the\s+)?bottom|to\s+(?:the\s+)?end|last)\b/i.test(lower)
          ? "bottom"
          : /\bup|higher|earlier\b/i.test(lower)
            ? "up"
            : /\bdown|lower|later\b/i.test(lower)
              ? "down"
              : null;
      if (position) {
        return {
          proposedData: { moveSection: target.sectionKey, position },
          explanation: `Moved "${target.label}" (${position}) in your resume section order.`,
          chatReply: `I staged moving **${target.label}** (${position}) in your resume layout. Click **Accept & Apply** to apply the new section order.`,
        };
      }
    }
  }

  // 4. Explicit reorder / rearrange sequence
  if (mentioned.length >= 2) {
    const requestedOrder = mentioned.map((m) => m.sectionKey).filter((k) => k !== "personal");
    const baseOrder = resume.sectionOrder.length > 0
      ? resume.sectionOrder
      : ["personal", "summary", "experience", "projects", "skills", "education"];
    const nextOrder = [
      "personal",
      ...requestedOrder,
      ...baseOrder.filter((k) => k !== "personal" && !requestedOrder.includes(k)),
    ];
    const labels = mentioned.map((m) => m.label).join(" -> ");
    return {
      proposedData: { sectionOrder: nextOrder },
      explanation: `Rearranged resume sections starting with ${labels}.`,
      chatReply: `I staged rearranging your resume sections. Review the Original vs. Changed Section Order below and click **Accept & Apply** to save.`,
    };
  }

  const currentList = (resume.sectionOrder.length > 0
    ? resume.sectionOrder
    : ["personal", "summary", "experience", "projects", "skills", "education"]
  ).join(" -> ");
  return {
    reply: `Your current section order is **${currentList}**. Tell me which sections to swap (e.g., "swap projects and experience") or move (e.g., "move skills above projects").`,
  };
}

function hasSectionContent(resume: BuilderResumePayload, section: SupportedSection, customId?: string): boolean {
  switch (section) {
    case "summary":
      return resume.summary.trim().length > 0;
    case "experience":
    case "internships":
      return resume.experience.length > 0;
    case "education":
      return resume.education.length > 0;
    case "skills":
      return resume.skills.some((g) => g.skills.length > 0);
    case "projects":
      return resume.projects.length > 0;
    case "certifications":
      return resume.certifications.length > 0;
    case "achievements":
      return resume.achievements.length > 0;
    case "languages":
      return resume.languages.length > 0;
    case "interests":
      return resume.interests.trim().length > 0;
    case "references":
      return resume.references.length > 0;
    case "publications":
    case "volunteer":
    case "leadership":
      return resume.customSections.some(
        (c) => c.id.toLowerCase().includes(section) || c.title.toLowerCase().includes(section)
      );
    case "customSections":
      return customId
        ? resume.customSections.some((c) => c.id === customId)
        : resume.customSections.length > 0;
    default:
      return false;
  }
}

type DeletionFallbackDecision =
  | {
      type: "proposal";
      section: SupportedSection;
      proposedData: Record<string, unknown>;
      explanation: string;
      chatReply: string;
      targetId?: string;
    }
  | { type: "reply"; reply: string };

function buildDeletionFallbackDecision(
  message: string,
  resume: BuilderResumePayload
): DeletionFallbackDecision {
  const lower = message.toLowerCase();
  const mentioned = findMentionedSections(message, resume);
  const targetSection = mentioned[0];

  const explicitWholeSection =
    /\b(?:whole|entire|complete|full)\b/i.test(lower) ||
    /\ball\s+(?:of\s+)?(?:the\s+|my\s+)?(?:skills|projects|experience|work\s+experience|internships|education|certifications|certificates|achievements|awards|languages|interests|hobbies|references|publications|volunteer|leadership|custom\s*sections?)\b/i.test(
      lower
    ) ||
    (/\bsection\b/i.test(lower) && !/\bfrom\b/i.test(lower) && !/\b(?:outdated|oldest|latest|first|last|one|this)\b/i.test(lower));

  // Check if user named a specific item to remove from a list section
  if (!explicitWholeSection) {
    // Specific skill removal (e.g. "remove Python from skills" / "delete Java skill")
    if (targetSection?.section === "skills" || /\bskills?\b/i.test(lower)) {
      const existingSkills = resume.skills.flatMap((g) => g.skills);
      const matchedSkills = existingSkills.filter((skill) => {
        const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(message);
      });
      if (matchedSkills.length > 0) {
        return {
          type: "proposal",
          section: "skills",
          proposedData: { skills: matchedSkills },
          explanation: `Removed ${matchedSkills.join(", ")} from your Skills section.`,
          chatReply: `I staged removing **${matchedSkills.join(", ")}** from your Skills section. Click **Accept & Apply** to confirm.`,
        };
      }
    }

    // Check matched item title across list sections
    const matchedProject = resume.projects.find((p) => lower.includes(p.title.toLowerCase()));
    if (matchedProject) {
      return {
        type: "proposal",
        section: "projects",
        proposedData: { title: matchedProject.title },
        explanation: `Removed project "${matchedProject.title}" from the Projects section.`,
        chatReply: `I staged removing the project **${matchedProject.title}**. Click **Accept & Apply** to confirm or **Reject** to keep it.`,
        targetId: matchedProject.id,
      };
    }

    const matchedAch = resume.achievements.find((a) => lower.includes(a.title.toLowerCase()));
    if (matchedAch) {
      return {
        type: "proposal",
        section: "achievements",
        proposedData: { title: matchedAch.title },
        explanation: `Removed achievement "${matchedAch.title}" from Key Achievements.`,
        chatReply: `I staged removing **${matchedAch.title}** from your **Key Achievements** section. Click **Accept & Apply** to confirm.`,
        targetId: matchedAch.id,
      };
    }

    const matchedCert = resume.certifications.find((c) => lower.includes(c.name.toLowerCase()));
    if (matchedCert) {
      return {
        type: "proposal",
        section: "certifications",
        proposedData: { name: matchedCert.name },
        explanation: `Removed certification "${matchedCert.name}" from Certifications.`,
        chatReply: `I staged removing **${matchedCert.name}** from **Certifications**. Click **Accept & Apply** to confirm.`,
        targetId: matchedCert.id,
      };
    }

    const matchedExp = resume.experience.find(
      (e) =>
        (e.company && lower.includes(e.company.toLowerCase())) ||
        (e.jobTitle && lower.includes(e.jobTitle.toLowerCase()))
    );
    if (matchedExp) {
      return {
        type: "proposal",
        section: "experience",
        proposedData: { jobTitle: matchedExp.jobTitle, company: matchedExp.company },
        explanation: `Removed "${matchedExp.jobTitle}" at "${matchedExp.company}" from Work Experience.`,
        chatReply: `I staged removing **${matchedExp.jobTitle} at ${matchedExp.company}** from **Work Experience**. Click **Accept & Apply** to confirm.`,
        targetId: matchedExp.id,
      };
    }

    const matchedEdu = resume.education.find(
      (ed) =>
        (ed.institution && lower.includes(ed.institution.toLowerCase())) ||
        (ed.degree && lower.includes(ed.degree.toLowerCase()))
    );
    if (matchedEdu) {
      return {
        type: "proposal",
        section: "education",
        proposedData: { institution: matchedEdu.institution, degree: matchedEdu.degree },
        explanation: `Removed "${matchedEdu.degree || matchedEdu.institution}" from Education.`,
        chatReply: `I staged removing **${matchedEdu.degree || matchedEdu.institution}** from **Education**. Click **Accept & Apply** to confirm.`,
        targetId: matchedEdu.id,
      };
    }

    // Legacy single-item phrasing for projects ("remove outdated project", "delete oldest project")
    if (
      targetSection?.section === "projects" &&
      (/\b(?:outdated|oldest|last|latest|first|this|one)\b/i.test(lower) ||
        (/\bproject\b/i.test(lower) && !/\bprojects\b|\bsection\b/i.test(lower)))
    ) {
      if (resume.projects.length === 0) {
        return { type: "reply", reply: "Your resume does not currently list any projects to remove." };
      }
      const pick =
        resume.projects.length === 1 || /\b(?:outdated|oldest|last)\b/i.test(lower)
          ? resume.projects[resume.projects.length - 1]
          : /\bfirst\b/i.test(lower)
            ? resume.projects[0]
            : undefined;
      if (!pick) {
        const names = resume.projects.map((p) => p.title).join(", ");
        return {
          type: "reply",
          reply: `Which project would you like to remove (${names})? Or say **"delete the whole projects section"** to remove all of them.`,
        };
      }
      return {
        type: "proposal",
        section: "projects",
        proposedData: { title: pick.title },
        explanation: `Removed project "${pick.title}" from the Projects section.`,
        chatReply: `I staged removing the project **${pick.title}**. Nothing has been deleted yet — click **Accept & Apply** to confirm or **Decline** to keep it.`,
        targetId: pick.id,
      };
    }
  }

  if (!targetSection) {
    return {
      type: "reply",
      reply:
        "Please tell me which section or entry you'd like to remove (for example: \"delete the whole achievements section\", \"remove interests\", or \"remove project <name>\").",
    };
  }

  if (targetSection.section === "personal") {
    return {
      type: "reply",
      reply:
        "The **Personal Information** header is required on resumes and cannot be deleted as a whole. Let me know which specific contact field (like phone, website, or LinkedIn) you'd like to clear.",
    };
  }

  if (!hasSectionContent(resume, targetSection.section, targetSection.customId)) {
    return {
      type: "reply",
      reply: `Your **${targetSection.label}** section is currently empty, so there is nothing to delete.`,
    };
  }

  return {
    type: "proposal",
    section: targetSection.section,
    proposedData: targetSection.customId
      ? { wholeSection: true, id: targetSection.customId }
      : { wholeSection: true },
    explanation: `Deleted the entire "${targetSection.label}" section and removed it from your resume layout.`,
    chatReply: `I staged deleting the entire **${targetSection.label}** section. Review the Original vs. Changed Content box below and click **Accept & Apply** to confirm, or **Reject** to keep it.`,
    targetId: targetSection.customId,
  };
}

type SectionUpdateFallbackDecision =
  | {
      type: "proposal";
      section: SupportedSection;
      operation: "add" | "update";
      proposedData: Record<string, unknown>;
      explanation: string;
      chatReply: string;
      targetId?: string;
    }
  | { type: "reply"; reply: string };

function extractTrailingValue(message: string, fieldPattern: RegExp): string {
  const afterTo = message.match(new RegExp(`${fieldPattern.source}.*?(?:to|as|:)\\s+["']?([^"'\\n]+)["']?$`, "i"));
  if (afterTo?.[1]) return afterTo[1].replace(/[.!?]+$/, "").trim();
  const afterVerb = message.match(/(?:add|include|append|set)\s+["']?([^"'\n]+?)["']?\s+(?:to|in|into|for)\s+(?:my\s+)?/i);
  if (afterVerb?.[1]) return afterVerb[1].replace(/[.!?]+$/, "").trim();
  return "";
}

function buildSectionUpdateFallbackDecision(
  message: string,
  resume: BuilderResumePayload
): SectionUpdateFallbackDecision {
  const lower = message.toLowerCase();

  // 1. Personal contact fields
  const personalFieldMap: Array<{ key: "email" | "phone" | "location" | "linkedin" | "github" | "website"; re: RegExp; label: string }> = [
    { key: "email", re: /\bemail(?:\s+address)?\b/i, label: "Email" },
    { key: "phone", re: /\b(?:phone|mobile|contact)(?:\s+number)?\b/i, label: "Phone" },
    { key: "location", re: /\b(?:location|city|address)\b/i, label: "Location" },
    { key: "linkedin", re: /\blinkedin\b/i, label: "LinkedIn URL" },
    { key: "github", re: /\bgithub\b/i, label: "GitHub URL" },
    { key: "website", re: /\b(?:website|portfolio(?:\s+url|\s+link)?)\b/i, label: "Website" },
  ];
  for (const field of personalFieldMap) {
    if (!field.re.test(lower)) continue;
    let val = extractTrailingValue(message, field.re);
    if (!val && field.key === "email") {
      val = message.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || "";
    }
    if (!val && (field.key === "linkedin" || field.key === "github" || field.key === "website")) {
      val = message.match(/https?:\/\/\S+/i)?.[0] || "";
    }
    if (!val) {
      return {
        type: "reply",
        reply: `What new **${field.label}** would you like me to put on your resume?`,
      };
    }
    return {
      type: "proposal",
      section: "personal",
      operation: "update",
      proposedData: { [field.key]: val },
      explanation: `Updated your ${field.label} in Personal Information.`,
      chatReply: `I staged updating your **${field.label}** in **Personal Information** to \`${val}\`. Click **Accept & Apply** to save.`,
    };
  }

  // 2. Interests / hobbies
  if (/\b(?:interests?|hobbies|hobby)\b/i.test(lower)) {
    const val = extractTrailingValue(message, /\b(?:interests?|hobbies|hobby)\b/i);
    if (!val) {
      return {
        type: "reply",
        reply: "Which interests or hobbies would you like to add or set on your resume?",
      };
    }
    const isAdd = /\b(?:add|include|append)\b/i.test(lower) && resume.interests.trim().length > 0;
    const nextInterests = isAdd ? `${resume.interests.trim().replace(/[,\s]+$/, "")}, ${val}` : val;
    return {
      type: "proposal",
      section: "interests",
      operation: resume.interests.trim() ? "update" : "add",
      proposedData: { interests: nextInterests },
      explanation: `${isAdd ? "Added to" : "Updated"} your Interests section.`,
      chatReply: `I staged updating your **Interests** section. Review the Original vs. Changed Content box and click **Accept & Apply** to save.`,
    };
  }

  // 3. Languages
  if (/\blanguages?\b/i.test(lower)) {
    const raw = extractTrailingValue(message, /\blanguages?\b/i);
    if (!raw) {
      return {
        type: "reply",
        reply: "Which language (and optional proficiency, e.g. `Spanish (Fluent)`) would you like to add?",
      };
    }
    const profMatch = raw.match(/^(.+?)\s*\(([^)]+)\)$/);
    const language = profMatch ? profMatch[1].trim() : raw;
    const proficiency = profMatch ? profMatch[2].trim() : "Proficient";
    return {
      type: "proposal",
      section: "languages",
      operation: "add",
      proposedData: { language, proficiency },
      explanation: `Added language "${language}" (${proficiency}) to Languages.`,
      chatReply: `I staged adding **${language}** to your **Languages** section. Click **Accept & Apply** to save.`,
    };
  }

  // 4. Achievements
  if (/\b(?:achievements?|accomplishments?|awards?)\b/i.test(lower)) {
    const val = extractTrailingValue(message, /\b(?:achievements?|accomplishments?|awards?)\b/i);
    if (!val) {
      return {
        type: "reply",
        reply: "Please share the achievement title (and optional short description) you'd like to add or update.",
      };
    }
    const [titlePart, ...descParts] = val.split(/\s*[:\-–]\s*/);
    const title = titlePart.trim();
    const description = descParts.join(" - ").trim();
    return {
      type: "proposal",
      section: "achievements",
      operation: "add",
      proposedData: description ? { title, description } : { title },
      explanation: `Added "${title}" to your Key Achievements section.`,
      chatReply: `I staged adding **${title}** to **Key Achievements**. Click **Accept & Apply** to save.`,
    };
  }

  // 5. Certifications
  if (/\b(?:certifications?|certificates?|certs?)\b/i.test(lower)) {
    const val = extractTrailingValue(message, /\b(?:certifications?|certificates?|certs?)\b/i);
    if (!val) {
      return {
        type: "reply",
        reply: "Please share the certification name (and optional issuer or year) you'd like to add or update.",
      };
    }
    const byMatch = val.match(/^(.+?)\s+(?:by|from)\s+(.+)$/i);
    const name = byMatch ? byMatch[1].trim() : val;
    const issuer = byMatch ? byMatch[2].trim() : "";
    return {
      type: "proposal",
      section: "certifications",
      operation: "add",
      proposedData: issuer ? { name, issuer } : { name },
      explanation: `Added certification "${name}" to Certifications.`,
      chatReply: `I staged adding **${name}** to your **Certifications** section. Click **Accept & Apply** to save.`,
    };
  }

  return {
    type: "reply",
    reply: "Tell me the exact section and text you'd like to update so I can stage a clear before/after diff.",
  };
}

const CLEARLY_UNRELATED_PATTERNS = [
  /\b(weather|forecast|temperature|rain today|climate in)\b/i,
  /\b(recipe|cook|bake|biryani|pasta|pizza|ingredients for)\b/i,
  /\b(tell me a joke|funny joke|riddle|poem|haiku|bedtime story|write a story)\b/i,
  /\b(capital of|president of|prime minister of|who won the|world cup|ipl|score of|cricket match|football match)\b/i,
  /\b(horoscope|zodiac|astrology)\b/i,
  /\b(bitcoin price|stock price|crypto prediction|invest in)\b/i,
  /\b(solve this math|integral of|derivative of|what is \d+\s*[+\-*/]\s*\d+)\b/i,
  /\b(symptoms of|medical advice|diagnose|prescribe)\b/i,
  /\b(movie recommendation|song lyrics|netflix show)\b/i,
];

export const CHATBOT_NAME = "Rimo";

export const OUT_OF_SCOPE_REFUSAL =
  "I can't help with questions unrelated to your resume. I'm **Rimo**, your GetHired AI Resume Assistant, so I can only assist with inspecting or editing your resume sections, ATS optimization, tailoring to a job description, styling (colors, fonts, templates), profile links, and PDF export.";

export function getGreetingOrFarewellReply(message: string): string | null {
  const cleaned = message
    .toLowerCase()
    .replace(/[!.,?~'"`]+/g, " ")
    .replace(/\b(?:rimo|chatbot|bot|assistant|ai|there|friend|buddy|please)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return /\brimo\b/i.test(message)
      ? "Hi! I'm **Rimo**, your GetHired AI Resume Assistant. How can I help with your resume today?"
      : null;
  }

  const normalizedFarewell = cleaned
    .replace(/\b(?:ok|okay|alright|thanks|thank you|thankyou|ty|thx)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (
    /^(?:b+y+e+|good\s*bye|good\s+night|gn|see\s+(?:you|ya|u)(?:\s+(?:later|soon))?|cya|take\s+care|talk\s+(?:to\s+you\s+)?later|ttyl|catch\s+(?:you|ya)\s+later|have\s+a\s+(?:good|great|nice)\s+(?:day|evening|night|one))(?:\s+(?:b+y+e+|take\s+care))*$/i.test(
      normalizedFarewell || cleaned
    )
  ) {
    return "Bye! Best of luck with your applications — reach out to **Rimo** anytime you need help with your resume.";
  }

  if (
    /^(?:h+i+|h+e+y+|h+e+l+o+|hola|namaste|yo|sup|greetings|gm|ge|good\s+(?:morning|afternoon|evening|day)|how\s+are\s+(?:you|u)(?:\s+doing)?|what'?s\s+up|whats\s+up|who\s+are\s+(?:you|u)|what(?:'?s|\s+is)\s+(?:your|ur)\s+name)(?:\s+(?:h+i+|h+e+y+|h+e+l+o+|how\s+are\s+(?:you|u)(?:\s+doing)?|good\s+(?:morning|afternoon|evening)))*$/i.test(
      cleaned
    )
  ) {
    return "Hi! I'm **Rimo**, your GetHired AI Resume Assistant. How can I help you with your resume today?";
  }

  if (/^(?:thanks?(?:\s+you)?(?:\s+(?:so\s+much|very\s+much|a\s+lot))?|ty|thx)$/i.test(cleaned)) {
    return "You're welcome! Ask **Rimo** anytime if you want any more resume updates, or say bye when you're done.";
  }

  return null;
}

export function isClearlyUnrelatedToResume(message: string, jobDescription?: string): boolean {
  if (jobDescription && jobDescription.trim().length >= 30) return false;
  if (getGreetingOrFarewellReply(message)) return false;
  if (STOP_RESUME_TERMS.test(message)) return false;
  return CLEARLY_UNRELATED_PATTERNS.some((re) => re.test(message));
}

export async function executeAgentLoop(input: {
  resumeId: string;
  userId: string;
  conversationId: string;
  resume: BuilderResumePayload;
  priorMessages: ModelMessage[];
  isNewDaySession?: boolean;
  currentDateLabel?: string;
  message: string;
  jobDescription?: string;
  modelOverride?: LanguageModel;
  maxToolSteps?: number;
  onEvent: (ev: StreamEvent) => void;
}): Promise<{
  assistantText: string;
  proposalsCreated: StoredProposal[];
  actions: ProfileNavigationAction[];
  jobSuggestions: JobOpeningsSuggestionResult | null;
  jobSearch: JobSearchResponse | null;
  provider: string;
  modelName: string;
}> {
  const resolved = resolveAIProvider({ modelOverride: input.modelOverride });
  input.onEvent({
    event: "meta",
    data: { conversationId: input.conversationId, provider: resolved.provider, model: resolved.modelName },
  });

  const proposalsCreated: StoredProposal[] = [];
  const navigationActions: ProfileNavigationAction[] = [];
  const recordNavigationAction = (action: ProfileNavigationAction) => {
    if (!navigationActions.some((a) => a.url === action.url)) {
      navigationActions.push(action);
      input.onEvent({ event: "navigation", data: action });
    }
  };
  let assistantText = "";
  let jobSuggestions: JobOpeningsSuggestionResult | null = null;
  let jobSearch: JobSearchResponse | null = null;

  if (!resolved.model) {
    if (env.nodeEnv !== "test") {
      throw new Error("AI_PROVIDER_NOT_CONFIGURED");
    }
    const res = await runDeterministicAssistantFallback({
      resumeId: input.resumeId,
      userId: input.userId,
      conversationId: input.conversationId,
      message: input.message,
      jobDescription: input.jobDescription,
      priorMessages: input.priorMessages,
      onEvent: input.onEvent,
    });
    assistantText = res.text;
    proposalsCreated.push(...res.proposals);
    navigationActions.push(...res.actions);
    return {
      assistantText,
      proposalsCreated,
      actions: navigationActions,
      jobSuggestions: res.jobSuggestions,
      jobSearch: res.jobSearch,
      provider: resolved.provider,
      modelName: resolved.modelName,
    };
  }

  let proposalsCreatedCountCheck = 0;
  let textAfterLastProposal = false;

  const tools = buildVercelAiToolset({
    resumeId: input.resumeId,
    userId: input.userId,
    conversationId: input.conversationId,
    onProposalCreated: (proposal) => {
      proposalsCreated.push(proposal);
      proposalsCreatedCountCheck = proposalsCreated.length;
      textAfterLastProposal = false;
      input.onEvent({ event: "proposal", data: proposal });
    },
  });

  const jdBlock = input.jobDescription?.trim()
    ? `\n\n[TARGET JOB DESCRIPTION PROVIDED BY USER]:\n${input.jobDescription.trim().slice(0, 12000)}`
    : "";

  const dayNote = input.currentDateLabel
    ? `Current Date: ${input.currentDateLabel}${input.isNewDaySession ? " (The user resumed this chat on a new day. Treat unfinished questions from earlier days as closed unless they refer to them.)" : ""}\n`
    : "";
  const messages: ModelMessage[] = [
    ...input.priorMessages,
    {
      role: "user",
      content: `${dayNote}Current Resume Context:\n${buildResumeContextSummary(input.resume)}${jdBlock}\n\nUser Request:\n${input.message}`,
    },
  ];

  const allCandidates: Array<{ provider: string; modelName: string; model: LanguageModel }> = [
    { provider: resolved.provider, modelName: resolved.modelName, model: resolved.model },
    ...(resolved.fallbackModels || []),
  ];
  const candidateModels = input.modelOverride
    ? allCandidates
    : allCandidates.filter((c) => !isModelInCooldown(c.modelName));

  const maxSteps = Math.min(12, Math.max(1, input.maxToolSteps ?? env.aiMaxToolSteps));

  let lastStreamErr: unknown =
    candidateModels.length === 0
      ? new Error("All live AI models are temporarily cooled down after quota/503.")
      : null;

  for (let idx = 0; idx < candidateModels.length; idx += 1) {
    const candidate = candidateModels[idx];
    let emittedTextToUser = false;
    let toolCallsExecuted = 0;
    try {
      const result = streamText({
        model: candidate.model,
        system: AI_SYSTEM_INSTRUCTIONS,
        messages,
        tools,
        stopWhen: stepCountIs(maxSteps),
        maxRetries: 0,
        onError: ({ error }) => {
          const message = error instanceof Error ? error.message : String(error || "model request failed");
          console.warn(`[ai-assistant] ${candidate.modelName}: ${message.split("\n")[0].slice(0, 180)}`);
        },
        abortSignal: input.modelOverride ? undefined : AbortSignal.timeout(25_000),
      });

      for await (const part of result.fullStream) {
        if (part.type === "text-delta") {
          emittedTextToUser = true;
          if (proposalsCreatedCountCheck > 0 && part.text.trim()) {
            textAfterLastProposal = true;
          }
          assistantText += part.text;
          input.onEvent({ event: "text-delta", data: { delta: part.text } });
        } else if (part.type === "tool-call") {
          toolCallsExecuted += 1;
          input.onEvent({
            event: "tool-call",
            data: { toolName: part.toolName, input: part.input },
          });
        } else if (part.type === "tool-result") {
          input.onEvent({
            event: "tool-result",
            data: { toolName: part.toolName, output: part.output },
          });
          if (part.toolName === "open_profile_link" && part.output && typeof part.output === "object") {
            const out = part.output as ResolveProfileLinkResult;
            if (out.found && out.url) {
              recordNavigationAction({
                type: "open_url",
                platform: out.platform,
                url: out.url,
                label: out.label,
                source: out.source === "missing" ? "query" : out.source,
              });
            }
          } else if (part.toolName === "suggest_roles_and_openings" && part.output && typeof part.output === "object") {
            jobSuggestions = part.output as JobOpeningsSuggestionResult;
            input.onEvent({ event: "job-suggestions", data: jobSuggestions });
          } else if (part.toolName === "search_jobs" && part.output && typeof part.output === "object") {
            jobSearch = part.output as JobSearchResponse;
            input.onEvent({ event: "job-search", data: jobSearch });
          }
        } else if (part.type === "error") {
          const rawErr = part.error as any;
          if (rawErr instanceof Error) throw rawErr;
          const nestedMsg =
            rawErr?.message ||
            rawErr?.data?.error?.message ||
            rawErr?.responseBody ||
            (typeof rawErr === "string" ? rawErr : JSON.stringify(rawErr || "AI stream error"));
          throw new Error(String(nestedMsg));
        } else if ((part as any).type === "abort") {
          throw new Error("AI model request aborted/timed out.");
        }
      }
      if (!assistantText.trim() && proposalsCreated.length === 0) {
        if (toolCallsExecuted > 0) {
          assistantText =
            "I finished inspecting your resume details and reached the maximum tool-step limit for this turn. Please let me know the specific change you would like me to propose.";
          input.onEvent({ event: "text-delta", data: { delta: assistantText } });
        } else {
          throw new Error("AI model returned empty output.");
        }
      }
      lastStreamErr = null;
      break;
    } catch (err) {
      lastStreamErr = err;
      const msg = err instanceof Error ? err.message : String(err || "");
      const isRetryableError =
        /high demand|no longer available|not found|does not exist|not have access|model_not_found|404|503|429|quota|exceeded|rate.?limit|RESOURCE_EXHAUSTED|overloaded|deprecated|unsupported|timeout|timed out|aborted|fetch failed|ECONNRESET|ETIMEDOUT|empty output/i.test(
          msg
        );
      if (isRetryableError && !input.modelOverride) {
        markModelCooldown(candidate.modelName, msg);
      }
      if (!emittedTextToUser && isRetryableError) {
        continue;
      }
      if (proposalsCreated.length > 0 && isRetryableError) {
        lastStreamErr = null;
        break;
      }
      throw err;
    }
  }

  if (lastStreamErr) {
    throw lastStreamErr;
  }

  if (proposalsCreated.length > 0 && !textAfterLastProposal) {
    const bulletSummary = proposalsCreated
      .map((p) => `- **${p.section}** (${p.operation}): ${p.explanation}`)
      .join("\n");
    const appendix =
      `\n\nHere is what I staged for your review:\n${bulletSummary}\n\n` +
      `Nothing has been saved yet — click **Accept & Apply** on each card (or **Accept All** if multiple edits are staged) to update your resume and PDF.`;
    const suffix = assistantText.trim() ? appendix : appendix.trimStart();
    assistantText += suffix;
    input.onEvent({ event: "text-delta", data: { delta: suffix } });
  }

  return {
    assistantText,
    proposalsCreated,
    actions: navigationActions,
    jobSuggestions,
    jobSearch,
    provider: resolved.provider,
    modelName: resolved.modelName,
  };
}
