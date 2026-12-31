import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/supabase/get-user";
import { checkRatelimit, searchRatelimit } from "@/lib/ratelimit";
import { embedText, toPgVector } from "@/lib/embeddings";
import { mergeSearchResults } from "@/lib/search";

const RESULT_LIMIT = 20;
const MEANING_LIMIT = 10;
// Cosine distance: 0 is identical. Above this, saves are not really related. Starting value, tune with real searches.
const MEANING_MAX_DISTANCE = 0.5;

// POST /api/bookmarks/search with { "q": "..." }. The query goes in the body, not the URL, so it stays out of logs.
export async function POST(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { success } = await checkRatelimit(searchRatelimit, user.id);
  if (!success)
    return NextResponse.json({ error: "too many requests - slow down" }, { status: 429 });

  let body: { q?: unknown } | null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const q = typeof body?.q === "string" ? body.q.trim() : "";
  if (!q || q.length > 200)
    return NextResponse.json({ error: "q must be 1 to 200 characters" }, { status: 400 });

  const include = { tags: true, collections: { select: { collectionId: true } } } as const;

  const keywordRows = await prisma.bookmark.findMany({
    where: {
      userId: user.id,
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { url: { contains: q, mode: "insensitive" } },
      ],
    },
    include,
    orderBy: { createdAt: "desc" },
    take: RESULT_LIMIT,
  });

  // If the meaning search fails (Gemini down, quota used up), keyword results still come back
  let meaningRows: typeof keywordRows = [];
  let meaningAvailable = true;
  try {
    const vector = await embedText(q);
    const nearest = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Bookmark"
      WHERE "userId" = ${user.id}
        AND embedding IS NOT NULL
        AND embedding <=> ${toPgVector(vector)}::vector < ${MEANING_MAX_DISTANCE}
      ORDER BY embedding <=> ${toPgVector(vector)}::vector
      LIMIT ${MEANING_LIMIT}`;
    const found = await prisma.bookmark.findMany({
      where: { id: { in: nearest.map((r) => r.id) }, userId: user.id },
      include,
    });
    // Keep the nearest-first order from the database
    const order = new Map(nearest.map((r, i) => [r.id, i]));
    meaningRows = found.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  } catch (err) {
    meaningAvailable = false;
    console.error("Meaning search failed, returning keyword matches only:", err);
  }

  // Same shape the dashboard already uses
  const toItem = ({ collections, createdAt, ...b }: (typeof keywordRows)[number]) => ({
    ...b,
    createdAt: createdAt.toISOString(),
    collectionIds: collections.map((c) => c.collectionId),
  });

  const results = mergeSearchResults(keywordRows, meaningRows, RESULT_LIMIT).map(toItem);
  return NextResponse.json({ results, meaningAvailable });
}
