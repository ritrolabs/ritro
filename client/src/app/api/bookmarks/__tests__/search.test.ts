import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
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
});
