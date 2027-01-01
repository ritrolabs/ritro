import { describe, expect, it } from "vitest";
import { reconcileMembershipOverrides } from "../membership-overrides";

const server = [{ id: "b1", collectionIds: ["server"] }];

describe("reconcileMembershipOverrides", () => {
  it("lets the server win once no save is in flight, even if the values differ", () => {
    const prev = new Map([["b1", ["from-other-tab"]]]);
    expect(reconcileMembershipOverrides(prev, server, new Map()).size).toBe(0);
  });

  it("keeps an override while its save is in flight", () => {
    const prev = new Map([["b1", ["optimistic"]]]);
    const next = reconcileMembershipOverrides(prev, server, new Map([["b1", 1]]));
    expect(next.get("b1")).toEqual(["optimistic"]);
  });

  it("keeps an override the server data doesn't cover, such as an older search match", () => {
    const prev = new Map([["older", ["c1"]]]);
    expect(reconcileMembershipOverrides(prev, server, new Map()).get("older")).toEqual(["c1"]);
  });

  it("returns the same map when nothing changes, so React skips the update", () => {
    const prev = new Map<string, string[]>();
    expect(reconcileMembershipOverrides(prev, server, new Map())).toBe(prev);
  });
});
