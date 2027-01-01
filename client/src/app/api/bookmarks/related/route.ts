import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/supabase/get-user";
import { autoRelatedRatelimit, checkRatelimit, relatedRatelimit } from "@/lib/ratelimit";
import { pageWords, rankRelated } from "@/lib/related";

// Nobody asked for an automatic suggestion, so it needs a stronger match than the button does
const AUTO_MIN_POINTS = 4;

// POST so the address of the page being read stays out of request logs.
// The address and title are only compared, never stored or fetched.
export async function POST(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: { url?: unknown; title?: unknown; auto?: unknown; dismissed?: unknown } | null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  // Automatic lookups have their own limit, so browsing can't use up the Related saves button
  const auto = body?.auto === true;
  const { success } = await checkRatelimit(auto ? autoRelatedRatelimit : relatedRatelimit, user.id);
  if (!success)
    return NextResponse.json(
      { error: "too many requests - slow down" },
      { status: 429 },
    );

  const url = typeof body?.url === "string" ? URL.parse(body.url) : null;
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:"))
    return NextResponse.json({ error: "invalid url" }, { status: 400 });

  const title = typeof body?.title === "string" ? body.title.slice(0, 500) : "";
  const page = pageWords(title, url);
  // Saves marked "Not useful" are left out before the limit, so the next best match can take their place
  const dismissed = new Set(auto && Array.isArray(body?.dismissed) ? body.dismissed.slice(-500) : []);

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
      rankRelated(page, saved.filter((s) => s.url !== url.href && !dismissed.has(s.id)), 3, auto ? AUTO_MIN_POINTS : undefined).map(({ id, url, title }) => ({ id, url, title })),
    );
  } catch (err) {
    console.error("Failed to find related saves:", err);
    return NextResponse.json({ error: "failed to find related saves" }, { status: 500 });
  }
}
