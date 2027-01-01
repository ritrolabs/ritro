import { NextResponse } from "next/server";
import { verifySignatureAppRouter } from "@upstash/qstash/nextjs";
import { prisma } from "@/lib/prisma";
import { generateTags, generateTagsAndCollection } from "@/lib/gemini";
import { embedText, toPgVector } from "@/lib/embeddings";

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
  const claimed = await prisma.$transaction(async (tx) => {
    const { count } = await tx.bookmark.updateMany({
      where: { id: bookmarkId, taggingStatus: "pending" },
      data: { taggingStatus: tagNames.length > 0 ? "tagged" : "empty" },
    });
    if (count !== 1) return false;
    if (tagNames.length > 0) {
      await tx.tag.createMany({
        data: tagNames.map((name) => ({ name, bookmarkId })),
        skipDuplicates: true,
      });
    }
    return true;
  });

  // Filing is optional and runs after the tags are committed: a collection deleted while
  // Gemini was answering must not roll them back
  if (claimed && collection) {
    try {
      // A collection the user already chose wins over the AI
      if ((await prisma.collectionBookmark.count({ where: { bookmarkId } })) === 0) {
        await prisma.collectionBookmark.createMany({
          data: [{ collectionId: collection.id, bookmarkId }],
          skipDuplicates: true,
        });
      }
    } catch (err) {
      console.error("Failed to file the bookmark (non-fatal):", err);
    }
  }

  // Meaning vector for search. A failure is logged, not retried: the save and its tags already stand,
  // and a retry would be skipped anyway because the row is no longer pending
  try {
    // Title and description only: the link can carry tokens in its query string
    const vector = await embedText([bookmark.title, bookmark.description].filter(Boolean).join(". "));
    await prisma.$executeRaw`UPDATE "Bookmark" SET embedding = ${toPgVector(vector)}::vector WHERE id = ${bookmarkId}`;
  } catch (err) {
    console.error("Failed to embed bookmark (non-fatal):", err);
  }

  return NextResponse.json({ tags: tagNames.length });
}

// Wrapped per request: building the verifier at import reads the signing keys,
// which breaks `next build` wherever they aren't set (CI, preview builds)
export const POST = (req: Request) => verifySignatureAppRouter(handler)(req);
