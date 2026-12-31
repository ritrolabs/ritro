import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const { findMany, getUser } = vi.hoisted(() => ({ findMany: vi.fn(), getUser: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { bookmark: { findMany } } }));
vi.mock("@/lib/supabase/get-user", () => ({ getUserFromRequest: getUser }));
vi.mock("@/lib/ratelimit", () => ({ relatedRatelimit: {}, checkRatelimit: async () => ({ success: true }) }));

import { POST } from "../related/route";

const ask = (body: unknown) =>
  POST(new Request("http://localhost/api/bookmarks/related", {
    method: "POST",
    body: JSON.stringify(body),
  }) as unknown as NextRequest);

describe("POST /api/bookmarks/related", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ id: "user-1" });
  });

  it("rejects a signed-out request without reading anything", async () => {
    getUser.mockResolvedValue(null);
    expect((await ask({ url: "https://example.com" })).status).toBe(401);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("rejects a non-web address and a null body", async () => {
    expect((await ask({ url: "chrome://settings" })).status).toBe(400);
    expect((await ask(null)).status).toBe(400);
  });

  it("searches only the caller's saves, excluding this page", async () => {
    findMany.mockResolvedValue([
      { id: "b1", url: "https://a.com", title: "Cheat sheet", tags: [{ name: "sql" }] },
      { id: "b2", url: "https://example.com/x", title: "This page", tags: [{ name: "sql" }] },
    ]);
    const res = await ask({ url: "https://example.com/x", title: "SQL joins" });
    expect(findMany.mock.calls[0][0].where).toEqual({ userId: "user-1" });
    await expect(res.json()).resolves.toEqual([{ id: "b1", url: "https://a.com", title: "Cheat sheet" }]);
  });
});
