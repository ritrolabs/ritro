type ServerBookmark = { id: string; collectionIds: string[] };

// Fresh server data replaces overrides, except those with a save still in flight. A bookmark the
// server data doesn't cover (an older search match) keeps its override: nothing fresher exists
export function reconcileMembershipOverrides(
  prev: Map<string, string[]>,
  bookmarks: ServerBookmark[],
  pending: ReadonlyMap<string, number>,
) {
  const ids = new Set(bookmarks.map((b) => b.id));
  const next = new Map([...prev].filter(([id]) => !ids.has(id) || pending.has(id)));
  return next.size === prev.size ? prev : next;
}
