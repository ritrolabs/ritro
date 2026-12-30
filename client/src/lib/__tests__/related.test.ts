import { describe, expect, it } from "vitest";
import { pageWords, rankRelated, words } from "../related";

const item = (title: string, ...tags: string[]) => ({ title, tags: tags.map((name) => ({ name })) });
const page = pageWords("How to write SQL window functions", new URL("https://example.com/postgres?utm=recipes"));

describe("related saves", () => {
  it("ignores filler words and keeps short technical terms", () => {
    expect([...words("How to use the C++ and Go APIs")]).toEqual(["c++", "go", "apis"]);
  });

  it("reads the path but not the query string", () => {
    expect(page.has("postgres")).toBe(true);
    expect(page.has("recipes")).toBe(false);
  });

  it("matches on a whole tag or two title words, not one", () => {
    const byTag = item("Cheat sheet", "sql");
    const byTitle = item("Window functions explained");
    const oneWord = item("Window cleaning");
    const halfTag = item("Notes", "sql injection");
    expect(rankRelated(page, [oneWord, halfTag, byTag, byTitle])).toEqual([byTag, byTitle]);
  });

  it("puts the strongest match first and returns at most three", () => {
    const strong = item("SQL window functions", "sql", "postgres");
    const weak = item("Intro", "sql");
    const result = rankRelated(page, [weak, weak, weak, strong]);
    expect(result).toHaveLength(3);
    expect(result[0]).toBe(strong);
  });
});
