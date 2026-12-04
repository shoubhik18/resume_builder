import { and, asc, desc, eq, or } from "drizzle-orm";
import type { LanguageModel, ModelMessage } from "ai";
import { db } from "@/db";
import { aiResumeProposals, chatConversations, chatMessages } from "@/db/schema";
import { getOwnedResumeRow } from "./assistant-resume";
import { AI_SYSTEM_INSTRUCTIONS } from "./ai-assistant.instructions";
import { executeAgentLoop, type StreamEvent } from "./ai-assistant.agent";
import { isNewLocalDay, promptHistory, completeChatTurn } from "./chat-context";
import { resolveAIProvider } from "./ai-assistant.provider";
import { normalizeSectionName, type StoredProposal } from "./ai-assistant.schemas";
import {
  analyzeJobDescriptionTool,
  applyApprovedEditTool,
  applyResumeEditTool,
  createEditProposalTool,
  declineEditProposalTool,
  generateResumePDFTool,
  getAtsScoreTool,
  getPendingProposalsTool,
  getProposalTool,
  getResumeSectionTool,
  getResumeTool,
  mapProposalRow,
  normalizeSocialProfileUrl,
  proposeResumeEditTool,
  rejectResumeEditTool,
  resolveProfileLinkTool,
  undoResumeEditTool,
  type ProfileNavigationAction,
} from "./ai-assistant.tool-executor";

export { AI_SYSTEM_INSTRUCTIONS, type StreamEvent };

async function ensureConversation(resumeId: string, userId: string, conversationId?: string) {
  if (conversationId) {
    const [existing] = await db
      .select()
      .from(chatConversations)
      .where(
        and(
          eq(chatConversations.id, conversationId),
          eq(chatConversations.resumeId, resumeId),
          eq(chatConversations.userId, userId)
        )
      )
      .limit(1);
    if (!existing) throw new Error("CONVERSATION_NOT_FOUND");
    return existing.id;
  }

  const [existingForResume] = await db
    .select()
    .from(chatConversations)
    .where(and(eq(chatConversations.resumeId, resumeId), eq(chatConversations.userId, userId)))
    .orderBy(desc(chatConversations.updatedAt))
    .limit(1);
  if (existingForResume) return existingForResume.id;

  const [created] = await db
    .insert(chatConversations)
    .values({ resumeId, userId, title: "Resume Assistant Chat" })
    .returning();
  return created.id;
}

export async function getConversationHistory(resumeId: string, userId: string, conversationId?: string) {
  const owned = await getOwnedResumeRow(resumeId, userId);
  if (!owned) throw new Error("RESUME_NOT_FOUND");

  const convRows = conversationId
    ? await db
        .select()
        .from(chatConversations)
        .where(
          and(
            eq(chatConversations.id, conversationId),
            eq(chatConversations.resumeId, resumeId),
            eq(chatConversations.userId, userId)
          )
        )
        .limit(1)
    : await db
        .select()
        .from(chatConversations)
        .where(and(eq(chatConversations.resumeId, resumeId), eq(chatConversations.userId, userId)))
        .orderBy(desc(chatConversations.updatedAt))
        .limit(1);

  const resolvedMeta = resolveAIProvider();

  const conv = convRows[0];
  if (!conv) {
    const pendingProposals = await getPendingProposalsTool(resumeId, userId);
    return {
      conversationId: null,
      provider: resolvedMeta.provider,
      model: resolvedMeta.modelName,
      messages: [],
      proposals: pendingProposals,
    };
  }

  const messages = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.conversationId, conv.id))
    .orderBy(asc(chatMessages.createdAt));

  // Include both conversation proposals and any pending proposals for this resume so pending state always survives refreshes
  const proposals = await db
    .select()
    .from(aiResumeProposals)
    .where(
      and(
        eq(aiResumeProposals.resumeId, resumeId),
        eq(aiResumeProposals.userId, userId),
        or(eq(aiResumeProposals.conversationId, conv.id), eq(aiResumeProposals.status, "pending"))
      )
    )
    .orderBy(asc(aiResumeProposals.createdAt));

  return {
    conversationId: conv.id,
    provider: resolvedMeta.provider,
    model: resolvedMeta.modelName,
    messages: messages.map((m) => ({
      id: m.id,
      role: m.role as "user" | "assistant",
      content: m.content,
      message: m.content,
      proposalIds:
        m.metadata && typeof m.metadata === "object" && Array.isArray((m.metadata as any).proposalIds)
          ? ((m.metadata as any).proposalIds as string[])
          : undefined,
      actions:
        m.metadata && typeof m.metadata === "object" && Array.isArray((m.metadata as any).actions)
          ? ((m.metadata as any).actions as ProfileNavigationAction[])
          : undefined,
      jobSuggestions:
        m.metadata && typeof m.metadata === "object" && (m.metadata as any).jobSuggestions
          ? (m.metadata as any).jobSuggestions
          : undefined,
      jobSearch:
        m.metadata && typeof m.metadata === "object" && (m.metadata as any).jobSearch
          ? (m.metadata as any).jobSearch
          : undefined,
      metadata: m.metadata ?? undefined,
      createdAt: m.createdAt.toISOString(),
    })),
    proposals: proposals.map(mapProposalRow),
  };
}

export async function clearConversationHistory(resumeId: string, userId: string, _conversationId?: string) {
  const owned = await getOwnedResumeRow(resumeId, userId);
  if (!owned) throw new Error("RESUME_NOT_FOUND");

  await db
    .delete(aiResumeProposals)
    .where(and(eq(aiResumeProposals.resumeId, resumeId), eq(aiResumeProposals.userId, userId)));
  await db
    .delete(chatConversations)
    .where(and(eq(chatConversations.resumeId, resumeId), eq(chatConversations.userId, userId)));
  return { cleared: true };
}

export async function streamAssistantChat(input: {
  resumeId: string;
  userId: string;
  message: string;
  conversationId?: string;
  jobDescription?: string;
  modelOverride?: LanguageModel;
  maxToolSteps?: number;
  onEvent: (ev: StreamEvent) => void;
}): Promise<{
  conversationId: string;
  message: string;
  proposals: StoredProposal[];
  actions: ProfileNavigationAction[];
  jobSuggestions: unknown;
  jobSearch: unknown;
}> {
  const owned = await getOwnedResumeRow(input.resumeId, input.userId);
  if (!owned) throw new Error("RESUME_NOT_FOUND");

  const conversationId = await ensureConversation(input.resumeId, input.userId, input.conversationId);
  const { resume } = await getResumeTool(input.resumeId, input.userId);

  const recentHistoryDesc = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.conversationId, conversationId))
    .orderBy(desc(chatMessages.createdAt))
    .limit(10);
  const rawHistory = [...recentHistoryDesc].reverse();
  const completed = promptHistory(rawHistory, input.message);
  const lastAssistant = [...completed].reverse().find((row) => row.role === "assistant");
  const priorMessages: ModelMessage[] = completed.map((row) => ({
    role: row.role === "assistant" ? "assistant" : "user",
    content: row.content,
  }));
  const currentDateLabel = new Date().toLocaleDateString("en-CA");
  const isNewDaySession = isNewLocalDay(lastAssistant?.createdAt ?? null);

  const turn = await completeChatTurn(
    () => executeAgentLoop({
      resumeId: input.resumeId,
      userId: input.userId,
      conversationId,
      resume,
      priorMessages,
      isNewDaySession,
      currentDateLabel,
      message: input.message,
      jobDescription: input.jobDescription,
      modelOverride: input.modelOverride,
      maxToolSteps: input.maxToolSteps,
      onEvent: input.onEvent,
    }),
    async ({ assistantText, proposalsCreated, actions, jobSuggestions, jobSearch }) => {
      const userCreatedAt = new Date();
      await db.insert(chatMessages).values({
        conversationId,
        role: "user",
        content: input.message,
        createdAt: userCreatedAt,
      });
      await db.insert(chatMessages).values({
        conversationId,
        role: "assistant",
        content: assistantText,
        metadata: {
          proposalIds: proposalsCreated.map((p) => p.proposalId),
          ...(actions.length > 0 ? { actions } : {}),
          ...(jobSuggestions ? { jobSuggestions } : {}),
          ...(jobSearch ? { jobSearch } : {}),
        },
      });
    }
  );
  const { assistantText, proposalsCreated, actions, jobSuggestions, jobSearch } = turn;

  await db
    .update(chatConversations)
    .set({ updatedAt: new Date() })
    .where(eq(chatConversations.id, conversationId));

  input.onEvent({
    event: "done",
    data: {
      conversationId,
      message: assistantText,
      proposals: proposalsCreated,
      actions,
      jobSuggestions,
      jobSearch,
      createdAt: new Date().toISOString(),
    },
  });

  return { conversationId, message: assistantText, proposals: proposalsCreated, actions, jobSuggestions, jobSearch };
}

export async function listProposals(resumeId: string, userId: string) {
  const owned = await getOwnedResumeRow(resumeId, userId);
  if (!owned) throw new Error("RESUME_NOT_FOUND");

  const rows = await db
    .select()
    .from(aiResumeProposals)
    .where(and(eq(aiResumeProposals.resumeId, resumeId), eq(aiResumeProposals.userId, userId)))
    .orderBy(desc(aiResumeProposals.createdAt));

  return rows.map(mapProposalRow);
}

export {
  analyzeJobDescriptionTool,
  applyApprovedEditTool,
  applyResumeEditTool,
  createEditProposalTool,
  declineEditProposalTool,
  generateResumePDFTool,
  getAtsScoreTool,
  getPendingProposalsTool,
  getProposalTool,
  getResumeSectionTool,
  getResumeTool,
  normalizeSectionName,
  normalizeSocialProfileUrl,
  proposeResumeEditTool,
  rejectResumeEditTool,
  resolveProfileLinkTool,
  undoResumeEditTool,
};
