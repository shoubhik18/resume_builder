'use client';

const conversationKey = (resumeId: string) => `gethired:ai-conversation:${resumeId}`;

export function getSavedConversationId(resumeId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem(conversationKey(resumeId));
  } catch {
    return null;
  }
}

export function setSavedConversationId(resumeId: string, conversationId: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (conversationId) sessionStorage.setItem(conversationKey(resumeId), conversationId);
    else sessionStorage.removeItem(conversationKey(resumeId));
  } catch {
    // Ignore private-mode storage failures.
  }
}
