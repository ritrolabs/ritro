import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/supabase/get-user";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { DELETE_CONFIRMATION } from "@/lib/account";
import { deleteAccountData } from "@/lib/account-data";
import { queueAccountDataDeletion } from "@/lib/tag-queue";

// GET /api/account — download everything stored for this account as JSON
export async function GET(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const [bookmarks, collections, digestSchedule] = await Promise.all([
    prisma.bookmark.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
      include: {
        tags: { select: { name: true } },
        collections: { select: { collectionId: true } },
      },
    }),
    prisma.collection.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, createdAt: true },
    }),
    prisma.digestSchedule.findUnique({
      where: { userId: user.id },
      select: { timeZone: true, nextDigestAt: true, lastSentAt: true },
    }),
  ]);

  const data = {
    exportedAt: new Date().toISOString(),
    account: {
      email: user.email ?? null,
      createdAt: user.created_at,
      digestOptOut: user.user_metadata?.digest_opt_out === true,
      // Time zone reported by the browser and when the daily digest is next due (null if never set up)
      digestSchedule,
      // Profile details from Google or GitHub sign-in (name, picture), as stored by the auth provider
      profile: user.user_metadata ?? {},
    },
    collections,
    bookmarks: bookmarks.map((b) => ({
      url: b.url,
      title: b.title,
      description: b.description,
      thumbnail: b.thumbnail,
      createdAt: b.createdAt,
      tags: b.tags.map((t) => t.name),
      // Collection ids, so two collections with the same name stay distinguishable
      collections: b.collections.map((c) => c.collectionId),
    })),
  };

  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="ritro-export-${data.exportedAt.slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

// DELETE /api/account — permanently delete the account and everything in it
export async function DELETE(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  // Guards against an accidental or scripted call: the client must send the exact phrase
  const confirm = typeof body === "object" && body !== null ? (body as { confirm?: unknown }).confirm : undefined;
  if (confirm !== DELETE_CONFIRMATION) {
    return NextResponse.json({ error: "confirmation phrase does not match" }, { status: 400 });
  }

  // Auth user first. Once it's gone, every token for it is rejected (getUserFromRequest checks
  // with the auth server), so no save can race in after the data is wiped. If this step fails,
  // nothing has been deleted and the user can simply retry.
  const { error } = await getSupabaseAdmin().auth.admin.deleteUser(user.id);
  if (error) {
    console.error("Account deletion: auth user removal failed:", error);
    return NextResponse.json({ error: "could not delete your account. Try again." }, { status: 500 });
  }

  try {
    await deleteAccountData(user.id);
  } catch (err) {
    // The user can't retry now that the login is gone, so a background job finishes the removal
    console.error(`Account deletion: data removal failed for user ${user.id}, queueing retry:`, err);
    try {
      await queueAccountDataDeletion(user.id);
    } catch (queueErr) {
      // Both failed: log the id so the rows can be removed by hand
      console.error(`Account deletion: retry not queued for user ${user.id}:`, queueErr);
      return NextResponse.json(
        { error: "your account was deleted, but some saves could not be removed. Contact support." },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({ deleted: true });
}
