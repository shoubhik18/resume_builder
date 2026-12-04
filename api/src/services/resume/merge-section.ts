export type Stamped<T> = { items: T[]; updatedAt: number };

/**
 * Merge one section present in canonical JSON and relational rows.
 * Empty never overrides non-empty; when both have content, newer wins.
 */
export function mergeSection<T>(json: Stamped<T>, table: Stamped<T>): T[] {
  if (table.items.length === 0 && json.items.length > 0) return json.items;
  if (json.items.length === 0) return table.items;
  return table.updatedAt >= json.updatedAt ? table.items : json.items;
}