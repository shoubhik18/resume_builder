export type ChatTurnRow = { role: string; content: string; createdAt: Date };

export function isGreetingMessage(message: string): boolean {
  return /^(?:hi|hello|hey|good morning|good evening|bye|goodbye)\b/i.test(message.trim());
}

export function pairCompleteTurns(rows: ChatTurnRow[]): ChatTurnRow[] {
  const paired: ChatTurnRow[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const current = rows[i];
    const next = rows[i + 1];
    if (current?.role === "user" && next?.role === "assistant") {
      paired.push(current, next);
      i += 1;
    }
  }
  return paired;
}

export function isNewLocalDay(lastAssistantAt: Date | null, now = new Date()): boolean {
  if (!lastAssistantAt) return false;
  return lastAssistantAt.toLocaleDateString("en-CA") !== now.toLocaleDateString("en-CA");
}

export async function completeChatTurn<T>(run: () => Promise<T>, persist: (result: T) => Promise<void>): Promise<T> {
  const result = await run();
  await persist(result);
  return result;
}

export function promptHistory(rows: ChatTurnRow[], message: string): ChatTurnRow[] {
  if (isGreetingMessage(message)) return [];
  return pairCompleteTurns(rows).slice(-6);
}
