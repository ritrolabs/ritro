// Keyword matches come first because they are exact. Meaning matches fill in after,
// skipping anything already shown. The list is capped at `limit`.
export function mergeSearchResults<T extends { id: string }>(
  keywordMatches: T[],
  meaningMatches: T[],
  limit: number,
): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const item of [...keywordMatches, ...meaningMatches]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
    if (merged.length === limit) break;
  }
  return merged;
}
