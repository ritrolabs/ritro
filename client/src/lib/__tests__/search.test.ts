import { describe, it, expect } from "vitest";
import { mergeSearchResults } from "../search";

describe("mergeSearchResults", () => {
  it("puts keyword matches first and skips duplicates", () => {
    const keyword = [{ id: "a" }, { id: "b" }];
    const meaning = [{ id: "b" }, { id: "c" }];
    expect(mergeSearchResults(keyword, meaning, 10).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });

  it("caps the list at the limit", () => {
    const keyword = [{ id: "a" }, { id: "b" }];
    const meaning = [{ id: "c" }, { id: "d" }];
    expect(mergeSearchResults(keyword, meaning, 3).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });

  it("works when one side is empty", () => {
    expect(mergeSearchResults([], [{ id: "x" }], 5)).toEqual([{ id: "x" }]);
  });
});
