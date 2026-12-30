import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const { findUnique, findMany, updateMany, txUpdateMany, createMany, generateTags, queueTaggingBatch, findCollections, countFiled, fileInto, generateTagsAndCollection } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findMany: vi.fn(),
  updateMany: vi.fn(),
  txUpdateMany: vi.fn(),
  createMany: vi.fn(),
  generateTags: vi.fn(),
  queueTaggingBatch: vi.fn(),
  findCollections: vi.fn(),
  countFiled: vi.fn(),
  fileInto: vi.fn(),
  generateTagsAndCollection: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    bookmark: { findUnique, findMany, updateMany },
    collection: { findMany: findCollections },
    collectionBookmark: { count: countFiled, createMany: fileInto },
    $transaction: vi.fn(async (run) =>
run({ bookmark: { updateMany: txUpdateMany }, tag: { createMany } }),
    ),
  },
}));
vi.mock("@/lib/gemini", () => ({ generateTags, generateTagsAndCollection }));
vi.mock("@/lib/tag-queue", () => ({ queueTaggingBatch }));
vi.mock("@upstash/qstash/nextjs", () => ({
  verifySignatureAppRouter: (handler: (req: Request) => Promise<Response>) => handler,
}));

import { POST as tagBookmark } from "../tag-bookmark/route";
import { GET as requeue } from "../requeue-untagged/route";

const runJob = () =>
  tagBookmark(new Request("http://localhost/api/jobs/tag-bookmark", {
    method: "POST",
    body: JSON.stringify({ bookmarkId: "b1" }),
  }));

const pending = { id: "b1", title: "A", description: null, taggingStatus: "pending" };

const claim = (taggingStatus: string) => ({
  where: { id: "b1", taggingStatus: "pending" },
  data: { taggingStatus },
});

describe("tag-bookmark job", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    txUpdateMany.mockResolvedValue({ count: 1 });
    findCollections.mockResolvedValue([]);
    countFiled.mockResolvedValue(0);
  });

  const collections = [{ id: "c1", name: "Recipes" }, { id: "c2", name: "SQL" }];

  it("files into the collection the model picked, offering only the owner's", async () => {
    findUnique.mockResolvedValue({ ...pending, userId: "u1" });
    findCollections.mockResolvedValue(collections);
    generateTagsAndCollection.mockResolvedValue({ tags: ["sql"], collectionIndex: 1 });
    await runJob();
    expect(findCollections.mock.calls[0][0].where).toEqual({ userId: "u1" });
    expect(fileInto.mock.calls[0][0].data).toEqual([{ collectionId: "c2", bookmarkId: "b1" }]);
    expect(generateTags).not.toHaveBeenCalled();
  });

  it("keeps the tags when the picked collection was deleted meanwhile", async () => {
    findUnique.mockResolvedValue(pending);
    findCollections.mockResolvedValue(collections);
    fileInto.mockRejectedValueOnce(new Error("foreign key"));
    generateTagsAndCollection.mockResolvedValue({ tags: ["sql"], collectionIndex: 0 });
    expect((await runJob()).status).toBe(200);
    expect(createMany).toHaveBeenCalledOnce();
  });

  it("leaves it unfiled when the model is unsure", async () => {
    findUnique.mockResolvedValue(pending);
    findCollections.mockResolvedValue(collections);
    generateTagsAndCollection.mockResolvedValue({ tags: ["sql"], collectionIndex: null });
    await runJob();
    expect(fileInto).not.toHaveBeenCalled();
  });

  it("never overrides a collection the user already chose", async () => {
    findUnique.mockResolvedValue(pending);
    findCollections.mockResolvedValue(collections);
    countFiled.mockResolvedValue(1);
    generateTagsAndCollection.mockResolvedValue({ tags: ["sql"], collectionIndex: 0 });
    await runJob();
    expect(fileInto).not.toHaveBeenCalled();
  });

  it("skips a bookmark that has left pending, so removed tags stay removed", async () => {
    findUnique.mockResolvedValue({ ...pending, taggingStatus: "tagged" });
    await runJob();
    expect(generateTags).not.toHaveBeenCalled();
  });

  it("still tags a pending bookmark the user added a manual tag to", async () => {
    findUnique.mockResolvedValue(pending);
    generateTags.mockResolvedValue(["react"]);
    await runJob();
    expect(txUpdateMany).toHaveBeenCalledWith(claim("tagged"));
    expect(createMany).toHaveBeenCalledOnce();
  });

  it("records empty when the model has no tags to offer", async () => {
    findUnique.mockResolvedValue(pending);
    generateTags.mockResolvedValue([]);
    await runJob();
    expect(txUpdateMany).toHaveBeenCalledWith(claim("empty"));
    expect(createMany).not.toHaveBeenCalled();
  });

  it("adds no tags when another delivery already claimed the bookmark", async () => {
    findUnique.mockResolvedValue(pending);
    generateTags.mockResolvedValue(["react"]);
    txUpdateMany.mockResolvedValue({ count: 0 });
    await runJob();
    expect(createMany).not.toHaveBeenCalled();
  });

  it("lets a Gemini failure reach QStash and stays pending", async () => {
    findUnique.mockResolvedValue(pending);
    generateTags.mockRejectedValue(new Error("bad response"));
    await expect(runJob()).rejects.toThrow("bad response");
    expect(txUpdateMany).not.toHaveBeenCalled();
  });
});

describe("requeue-untagged cron", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "s";
    findMany.mockResolvedValue([]);
    updateMany.mockResolvedValue({ count: 0 });
  });

  it("selects by status, never by tag count, and fails jobs past the retry window", async () => {
    await requeue(new Request("http://localhost/api/jobs/requeue-untagged", {
      headers: { Authorization: "Bearer s" },
    }) as unknown as NextRequest);

    const where = findMany.mock.calls[0][0].where;
    expect(where.taggingStatus).toBe("pending");
    expect(where.tags).toBeUndefined();
    expect(updateMany.mock.calls[0][0].data).toEqual({ taggingStatus: "failed" });
    expect(updateMany.mock.calls[0][0].where.taggingStatus).toBe("pending");
    expect(updateMany.mock.calls[0][0].where.createdAt.lt).toEqual(where.createdAt.gte);
  });
});
