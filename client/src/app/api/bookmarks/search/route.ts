import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/supabase/get-user";
import { checkRatelimit, searchRatelimit } from "@/lib/ratelimit";
import { embedText, toPgVector } from "@/lib/embeddings";
import { mergeSearchResults } from "@/lib/search";

const RESULT_LIMIT = 20;
const MEANING_LIMIT = 10;

// GET /api/bookmarks/search?q=... : keyword matches first, then matches by meaning
export async function GET(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { success } = await checkRatelimit(searchRatelimit, user.id);
  if (!success)
    return NextResponse.json({ error: "too many requests - slow down" }, { status: 429 });

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (!q || q.length > 200)
    return NextResponse.json({ error: "q must be 1 to 200 characters" }, { status: 400 });

  const select = { id: true, url: true, title: true, description: true, thumbnail: true, createdAt: true };

  const keywordMatches = await prisma.bookmark.findMany({
    where: {
      userId: user.id,
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { url: { contains: q, mode: "insensitive" } },
      ],
    },
    select,
    orderBy: { createdAt: "desc" },
    take: RESULT_LIMIT,
  });

  // If the meaning search fails (Gemini down, quota used up), keyword results still come back
  let meaningMatches: typeof keywordMatches = [];
  let meaningAvailable = true;
  try {
    const vector = await embedText(q);
    const nearest = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Bookmark"
      WHERE "userId" = ${user.id} AND embedding IS NOT NULL
      ORDER BY embedding <=> ${toPgVector(vector)}::vector
      LIMIT ${MEANING_LIMIT}`;
    const found = await prisma.bookmark.findMany({
      where: { id: { in: nearest.map((r) => r.id) }, userId: user.id },
      select,
    });
    // Keep the distance order from the database
    const order = new Map(nearest.map((r, i) => [r.id, i]));
    meaningMatches = found.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  } catch (err) {
    meaningAvailable = false;
    console.error("Meaning search failed, returning keyword matches only:", err);
  }

  return NextResponse.json({
    results: mergeSearchResults(keywordMatches, meaningMatches, RESULT_LIMIT),
    meaningAvailable,
  });
}
