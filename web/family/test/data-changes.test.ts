import { describe, expect, it } from "vitest";
import { inFront, rebased, requestOf, saysMore, stampOf, wrongIn } from "@/lib/data-changes/request";
import type { DataChange, DataChanges, MemberData } from "@/lib/data-changes/types";

const HOME = { line: "Calle Inventada 1", postalCode: "28801", municipality: "Alcalá de Henares" };
const NEW_HOME = { line: "Calle Nueva 8", postalCode: "28802", municipality: "Alcalá de Henares" };
const current: MemberData = { name: "Nora", surnames: "Vidal Molina", birthDate: "2014-05-14", address: HOME, phone: "600 000 002", school: "CEIP Inventado" };
const phoneAsked: DataChange = {
  id: "open", status: "submitted", fields: ["phone"], before: { phone: "600 000 002" }, value: { phone: "600 000 003" }, decisions: [], submittedAt: "2026-11-05T12:00:00Z",
  submittedBy: { name: "Carla", isMe: true },
};
const usual: DataChanges = { changeRequests: [], current, schoolAsked: true };
const inReview: DataChanges = { ...usual, changeRequests: [phoneAsked] };

describe("what is asked for", () => {
  it("only what changes, with what there was", () => {
    expect(requestOf(usual, { ...current, name: " Nora Inés " })).toEqual({ fields: ["name"], before: { name: "Nora" }, value: { name: "Nora Inés" } });
  });
  it("what was under review goes again, because a new request takes its place", () => {
    const written = { ...inFront(inReview), address: NEW_HOME };
    expect(requestOf(inReview, written)).toEqual({ fields: ["address", "phone"], before: { address: HOME, phone: "600 000 002" }, value: { address: NEW_HOME, phone: "600 000 003" } });
  });
  it("what is emptied is asked to be cleared", () => {
    expect(requestOf(usual, { ...current, phone: "  " })).toEqual({ fields: ["phone"], before: { phone: "600 000 002" }, value: {} });
  });
  it("nothing written over is nothing to send, also with something under review", () => {
    expect(requestOf(usual, current)).toBeUndefined();
    expect(saysMore(inReview, inFront(inReview))).toBe(false);
    expect(saysMore(inReview, { ...inFront(inReview), phone: "600 000 004" })).toBe(true);
  });
  it("the school only if the group asks for it", () => {
    expect(requestOf({ ...usual, schoolAsked: false }, { ...current, school: "Otro" })).toBeUndefined();
  });
});

describe("somebody else at the same time", () => {
  it("what the other one asked for stays, beside what this one wrote", () => {
    expect(rebased({ ...current, address: NEW_HOME }, usual, inReview)).toEqual({ written: { ...current, phone: "600 000 003", address: NEW_HOME }, both: [] });
  });
  it("the same datum changed by both is said, and what this one wrote stays on screen", () => {
    const { written, both } = rebased({ ...current, phone: "600 000 009" }, usual, inReview);
    expect(both).toEqual(["phone"]);
    expect(written.phone).toBe("600 000 009");
  });
  it("is told by the open request, the last answer or the record", () => {
    expect(stampOf(inReview)).not.toBe(stampOf(usual));
    expect(stampOf({ ...usual, current: { ...current, phone: undefined } })).not.toBe(stampOf(usual));
    expect(stampOf(structuredClone(inReview))).toBe(stampOf(inReview));
  });
});

it("what the server would refuse is told before sending", () => {
  const today = new Date("2026-12-29T10:00:00Z");
  expect(wrongIn(current, today)).toEqual({});
  expect(wrongIn({ ...current, name: " ", phone: "seis", birthDate: "2027-01-01" }, today)).toEqual({ name: true, phone: true, birthDate: true });
});
