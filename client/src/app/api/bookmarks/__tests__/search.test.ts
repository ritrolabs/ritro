import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { findMany, queryRaw } = vi.hoisted(() => ({
  findMany: vi.fn(async (_args: { where: object }) => []),
  queryRaw: vi.fn(async (_sql: TemplateStringsArray, ..._values: unknown[]) => []),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { bookmark: { findMany }, $queryRaw: queryRaw } }));
vi.mock("@/lib/supabase/get-user", () => ({ getUserFromRequest: async () => ({ id: "u1" }) }));
vi.mock("@/lib/ratelimit", () => ({ checkRatelimit: async () => ({ success: true }), searchRatelimit: {} }));
vi.mock("@/lib/embeddings", () => ({ embedText: vi.fn(), toPgVector: vi.fn() }));

import { POST } from "../search/route";

const post = (body: string) =>
  POST(new NextRequest("http://localhost/api/bookmarks/search", { method: "POST", body }));

describe("POST /api/bookmarks/search", () => {
  it.each(["null", "{}", '{"q": 3}'])("rejects the body %s with 400", async (body) => {
    expect((await post(body)).status).toBe(400);
  });

  it("applies the active filters before the limits, in both searches", async () => {
    await post(JSON.stringify({ q: "joins", collectionId: "c1", tag: "sql" }));
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      userId: "u1",
      collections: { some: { collectionId: "c1" } },
      tags: { some: { name: "sql" } },
    });
    expect(queryRaw.mock.calls[0].slice(1)).toEqual(expect.arrayContaining(["u1", "c1", "sql"]));
  });
});
