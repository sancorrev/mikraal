import { describe, expect, it } from "vitest";
import type { Right } from "@/lib/children/types";
import { splitRights } from "@/lib/children/describe";
import { countOf } from "@/lib/documents/describe";
import type { FamilyDocument } from "@/lib/documents/types";
import { pendingPlace } from "@/lib/home/describe";
import { ACTING, rightsToSend } from "@/lib/me/acting";

describe("who can act on behalf of an adult (package 03)", () => {
  const before: Right[] = ["view", "pickup", "sign"];
  it("what is not shown goes back exactly as it was", () => {
    expect(rightsToSend(before, before)).toEqual(["view", "sign", "pickup"]);
    expect(rightsToSend(before, [])).toEqual(["pickup"]);
    expect(rightsToSend(["view"], ["view", "pay"])).toEqual(["view", "pay"]);
  });
  it("picking up is never told", () => {
    const { can, cannot } = splitRights(before, ACTING);
    expect([...can, ...cannot]).toHaveLength(5);
    expect([...can, ...cannot]).not.toContain("rights.pickup");
  });
});

describe("one's own in the home and in Familia", () => {
  const target = (screen: string) => ({ screen, memberIds: ["m1"], referenceId: "t1", forMe: true });
  it.each([
    ["document-missing", "document", "/familia/yo/documentos/t1/entregar"],
    ["document-rejected", "document", "/familia/yo/documentos"],
    // The signature is of a person, whoever they are.
    ["signature-pending", "signature", "/firmar/t1/m1"],
  ])("%s", (kind, screen, place) => expect(pendingPlace({ kind, target: target(screen) } as never)).toBe(place));

  it("everything that waits is theirs to do", () => {
    const documents = [{ actionNeeded: true }, { actionNeeded: false }, { actionNeeded: false, lastRejected: {} }] as FamilyDocument[];
    expect(countOf({ memberId: "m1", upToDate: 1, total: 3, documents })).toEqual({ upToDate: 1, total: 3, yours: 2 });
  });
});

