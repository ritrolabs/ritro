// "What have I saved related to this page?" Plain word matching on titles and tags:
// no model call, and the page itself is never fetched.

const STOPWORDS = new Set(
  ("a about all also an and any are as at be best but by can com could do does for free from get guide has have how " +
    "html http https in index into is it its learn more most my new not of on one or our out page php so " +
    "than that the their then there these they this to top tutorial up use using vs was way we what when where " +
    "which who why will with www you your").split(" "),
);

// Keeps "c++", "c#" and two-letter terms like "go" or "ai"
export function words(text: string): Set<string> {
  const found = text.toLowerCase().match(/[\p{L}\p{N}]+[+#]*/gu) ?? [];
  return new Set(found.filter((w) => w.length > 1 && !STOPWORDS.has(w)));
}

export function pageWords(title: string, url: URL): Set<string> {
  // Path only: query strings and fragments carry tokens and tracking ids, not topics
  return words(`${title} ${decodePath(url.pathname)}`);
}

// "/caf%C3%A9" must read as "café". A malformed escape ("/100%") is left as written.
function decodePath(path: string): string {
  return path.replace(/(%[0-9a-f]{2})+/gi, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run;
    }
  });
}

type Candidate = { title: string | null; tags: { name: string }[] };

// A tag counts when all its words are on the page (2 points), and so does each other
// shared title word (1 point). One shared title word alone is too weak to show.
function score(page: Set<string>, item: Candidate): number {
  let points = 0;
  const counted = new Set<string>();
  for (const tag of item.tags) {
    const tagWords = [...words(tag.name)];
    if (tagWords.length && tagWords.every((w) => page.has(w)) && !tagWords.some((w) => counted.has(w))) {
      points += 2;
      tagWords.forEach((w) => counted.add(w));
    }
  }
  for (const word of words(item.title ?? "")) {
    if (page.has(word) && !counted.has(word)) points += 1;
  }
  return points;
}

// Best matches first; ties keep the order given (newest first)
export function rankRelated<T extends Candidate>(
  page: Set<string>,
  items: T[],
  limit = 3,
  minPoints = 2,
): T[] {
  return items
    .map((item) => ({ item, points: score(page, item) }))
    .filter((m) => m.points >= minPoints)
    .sort((a, b) => b.points - a.points)
    .slice(0, limit)
    .map((m) => m.item);
}
