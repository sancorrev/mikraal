import { describe, expect, it } from "vitest";
import { withSection } from "@/lib/sections";

const EVERY = ["cubs", "troop", "rovers"];
const some = (...ids: string[]) => ({ isForAll: false, sectionIds: new Set(ids) });
const ALL = { isForAll: true, sectionIds: new Set<string>() };

describe("choosing the sections one by one", () => {
  it("marks and unmarks", () => {
    expect(withSection(some(), "troop", EVERY, true)).toEqual(some("troop"));
    expect(withSection(some("cubs", "troop"), "troop", EVERY, true)).toEqual(some("cubs"));
  });
  it("with the last one it is for everybody, also for whoever comes later", () => {
    expect(withSection(some("cubs", "troop"), "rovers", EVERY, true)).toEqual(ALL);
  });
  it("whoever cannot choose everybody keeps the ones they have", () => {
    expect(withSection(some("cubs"), "troop", ["cubs", "troop"], false)).toEqual(some("cubs", "troop"));
  });
  it("unmarking one of everybody leaves the rest", () => {
    expect(withSection(ALL, "troop", EVERY, true)).toEqual(some("cubs", "rovers"));
  });
});
