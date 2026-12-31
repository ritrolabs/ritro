import { describe, it, expect, vi, beforeEach } from "vitest";

const embedContent = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { embedContent };
  },
}));

import { embedText, toPgVector, EMBEDDING_DIMENSIONS } from "../embeddings";

describe("embeddings", () => {
  beforeEach(() => {
    embedContent.mockReset();
    process.env.GEMINI_API_KEY = "test-key";
  });

  it("formats a vector for pgvector", () => {
    expect(toPgVector([0.1, 0.2, -0.3])).toBe("[0.1,0.2,-0.3]");
  });

  it("returns the vector when Gemini gives the right size", async () => {
    const values = Array(EMBEDDING_DIMENSIONS).fill(0.5);
    embedContent.mockResolvedValue({ embeddings: [{ values }] });
    await expect(embedText("a recipe for pancakes")).resolves.toEqual(values);
  });

  it("throws when the vector has the wrong size", async () => {
    embedContent.mockResolvedValue({ embeddings: [{ values: [1, 2, 3] }] });
    await expect(embedText("hello")).rejects.toThrow("unexpected embedding size");
  });

  it("refuses empty text without calling Gemini", async () => {
    await expect(embedText("   \n ")).rejects.toThrow("nothing to embed");
    expect(embedContent).not.toHaveBeenCalled();
  });
});
