import { describe, expect, it } from "vitest";
import { applyPlace, groupPlace, refOf } from "@/lib/groups/place";

const LINK = "Retama_enlace-Inventado";

describe("which group is being looked at (package 04)", () => {
  it("by its id or by its link, and «Pedir plaza» carries the link", () => {
    expect(groupPlace({ groupId: "g1" })).toBe("/grupos/g1");
    expect(groupPlace({ linkCode: LINK })).toBe(`/enlaces/${LINK}`);
    expect(applyPlace("g1", { groupId: "g1" })).toBe("/solicitud/nueva?grupo=g1");
    expect(applyPlace("g1", { linkCode: LINK })).toBe(`/solicitud/nueva?grupo=g1&enlace=${LINK}`);
  });
  it("from «Pedir plaza» it is known how to go back to it", () => {
    const from = (query: string) => refOf(new URLSearchParams(query));
    expect(from(`grupo=g1&enlace=${LINK}`)).toEqual({ linkCode: LINK });
    expect(from("grupo=g1")).toEqual({ groupId: "g1" });
    expect(from("")).toBeUndefined();
  });
});
