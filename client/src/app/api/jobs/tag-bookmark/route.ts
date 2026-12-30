import { NextResponse } from "next/server";
import { verifySignatureAppRouter } from "@upstash/qstash/nextjs";
import { prisma } from "@/lib/prisma";
import { generateTags, generateTagsAndCollection } from "@/lib/gemini";

// QStash calls this after a bookmark is saved. Throwing returns 500, so QStash retries.
async function handler(req: Request) {
  const { bookmarkId } = await req.json();

  const bookmark = await prisma.bookmark.findUnique({ where: { id: bookmarkId } });
  // Deleted before the job ran: nothing to tag, and a retry won't change that
  if (!bookmark) return NextResponse.json({ skipped: true });
  // Only pending bookmarks get tagged, so a repeat delivery can't pay for Gemini twice
  // and tags the user removed don't come back
  if (bookmark.taggingStatus !== "pending") return NextResponse.json({ skipped: true });

  // Only existing collections are offered: filing never creates a new one
  const collections = await prisma.collection.findMany({
    where: { userId: bookmark.userId },
    select: { id: true, name: true },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  const { tags: tagNames, collectionIndex } =
    collections.length > 0
      ? await generateTagsAndCollection(
          bookmark.title,
          bookmark.description,
          collections.map((c) => c.name),
        )
      : { tags: await generateTags(bookmark.title, bookmark.description), collectionIndex: null };
  const collection = collectionIndex === null ? null : collections[collectionIndex];

  // Only one delivery can move this row out of pending, and only that one adds tags
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.bookmark.updateMany({
      where: { id: bookmarkId, taggingStatus: "pending" },
      data: { taggingStatus: tagNames.length > 0 ? "tagged" : "empty" },
    });
    if (count !== 1) return;
    if (tagNames.length > 0) {
      await tx.tag.createMany({
        data: tagNames.map((name) => ({ name, bookmarkId })),
        skipDuplicates: true,
      });
    }
    // A collection the user already chose wins over the AI
    if (collection && (await tx.collectionBookmark.count({ where: { bookmarkId } })) === 0) {
      await tx.collectionBookmark.createMany({
        data: [{ collectionId: collection.id, bookmarkId }],
        skipDuplicates: true,
      });
    }
  });

  return NextResponse.json({ tags: tagNames.length });
}

// Wrapped per request: building the verifier at import reads the signing keys,
// which breaks `next build` wherever they aren't set (CI, preview builds)
export const POST = (req: Request) => verifySignatureAppRouter(handler)(req);
