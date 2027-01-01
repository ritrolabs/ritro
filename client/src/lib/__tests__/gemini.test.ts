import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

import { generateTags, generateTagsAndCollection } from "../gemini";

const reply = (text: string, finishReason = "STOP") => ({ text, candidates: [{ finishReason }] });

describe("generateTags", () => {
  beforeEach(() => {
    process.env.GEMINI_API_KEY = "k";
    generateContent.mockReset();
  });

  it("returns cleaned tags", async () => {
    generateContent.mockResolvedValue(reply('["React", " "]'));
    await expect(generateTags("A", null)).resolves.toEqual(["react"]);
  });

  it("treats an empty array as a real answer", async () => {
    generateContent.mockResolvedValue(reply("[]"));
    await expect(generateTags("A", null)).resolves.toEqual([]);
  });

  it("throws on malformed output so the job can retry", async () => {
    generateContent.mockResolvedValue(reply("not json"));
    await expect(generateTags("A", null)).rejects.toThrow();
  });

  it("parses a tag containing a closing bracket", async () => {
    generateContent.mockResolvedValue(reply('["c[0]", "arrays"]'));
    await expect(generateTags("A", null)).resolves.toEqual(["c[0]", "arrays"]);
  });

  it("throws on a nonempty array with no strings", async () => {
    generateContent.mockResolvedValue(reply("[1, null]"));
    await expect(generateTags("A", null)).rejects.toThrow();
  });

  it("throws on a nonempty array with no usable tags", async () => {
    generateContent.mockResolvedValue(reply('[" ", 1]'));
    await expect(generateTags("A", null)).rejects.toThrow();
  });

  it("throws when generation did not finish", async () => {
    generateContent.mockResolvedValue(reply('["a"]', "MAX_TOKENS"));
    await expect(generateTags("A", null)).rejects.toThrow();
  });
});

describe("generateTagsAndCollection", () => {
  beforeEach(() => {
    process.env.GEMINI_API_KEY = "k";
    generateContent.mockReset();
  });

  const pick = async (collection: unknown, confident: unknown = true) => {
    generateContent.mockResolvedValue(reply(JSON.stringify({ tags: ["a"], collection, confident })));
    return (await generateTagsAndCollection("A", null, ["Recipes", "SQL"])).collectionIndex;
  };

  it("turns the model's 1-based pick into an index", async () => {
    await expect(pick(2)).resolves.toBe(1);
  });

  it("keeps the save unfiled for none, unsure or out-of-range picks", async () => {
    await expect(pick(0)).resolves.toBeNull();
    await expect(pick(1, false)).resolves.toBeNull();
    await expect(pick(3)).resolves.toBeNull();
    await expect(pick(1.5)).resolves.toBeNull();
    await expect(pick("1")).resolves.toBeNull();
  });

  it("throws on a reply without a tag list so the job can retry", async () => {
    generateContent.mockResolvedValue(reply('["a"]'));
    await expect(generateTagsAndCollection("A", null, ["SQL"])).rejects.toThrow();
  });
});
