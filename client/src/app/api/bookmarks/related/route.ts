import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/supabase/get-user";
import { checkRatelimit, relatedRatelimit } from "@/lib/ratelimit";
import { pageWords, rankRelated } from "@/lib/related";

// POST so the address of the page being read stays out of request logs.
// The address and title are only compared, never stored or fetched.
export async function POST(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { success } = await checkRatelimit(relatedRatelimit, user.id);
  if (!success)
    return NextResponse.json(
      { error: "too many requests - slow down" },
      { status: 429 },
    );

  let body: { url?: unknown; title?: unknown } | null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const url = typeof body?.url === "string" ? URL.parse(body.url) : null;
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:"))
    return NextResponse.json({ error: "invalid url" }, { status: 400 });

  const title = typeof body?.title === "string" ? body.title.slice(0, 500) : "";
  const page = pageWords(title, url);

  try {
    // shortcut: scores the newest 500 saves in memory; move to database search if archives outgrow it
    const saved = await prisma.bookmark.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: { id: true, url: true, title: true, tags: { select: { name: true } } },
    });
    return NextResponse.json(
      // Excluded here, not in the query, so the address never reaches database or error logs
      rankRelated(page, saved.filter((s) => s.url !== url.href)).map(({ id, url, title }) => ({ id, url, title })),
    );
  } catch (err) {
    console.error("Failed to find related saves:", err);
    return NextResponse.json({ error: "failed to find related saves" }, { status: 500 });
  }
}
