import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/http";
import { completeAll, saveStep, withNewer } from "@/lib/renewal/save";
import { isDone, stepsShown, textsOf, whereNow, type Able } from "@/lib/renewal/steps";
import { fromRenewal } from "@/lib/renewal/places";
import type { FamilyRenewal, RenewalActor, RenewalConsent, RenewalMember, SavedStep } from "@/lib/renewal/types";

// Package 10. The people are invented.
const by = (name = "Carla", at = "2027-09-05T10:00:00Z"): RenewalActor => ({ name, isMe: name === "Carla", capacity: "guardian", at });
const consent = (changes: Partial<RenewalConsent> = {}): RenewalConsent => ({ documentTypeId: "rules", name: "Normas", answerKind: "acknowledge", mandatory: true, versionId: "v2", wording: "guardian", ...changes });
const ORDER = ["decision", "data", "health", "documents"] as const;
function member(name: string, done: SavedStep[] = [], changes: Partial<RenewalMember> = {}): RenewalMember {
  const consents = changes.consents ?? [consent()];
  const signed = !consents.some((c) => c.mandatory && !c.answer);
  return {
    member: { id: name.toLowerCase(), name, surnames: "Vidal" }, isMe: false, to: { id: "s", name: "Tropa", type: "troop" }, status: done.length ? "in_progress" : "pending",
    currentStep: ORDER.find((s) => !done.includes(s)) ?? (signed ? "summary" : "consents"), version: done.length,
    steps: Object.fromEntries(done.map((s) => [s, { answer: s === "decision" ? "continues" : s === "documents" ? "reviewed" : "unchanged", by: by() }])),
    consents, missing: [...(["decision", "data", "health"] as const).filter((s) => !done.includes(s)), ...(signed ? [] : (["consents"] as const))],
    canAct: true, canSign: true, canAnswerHealth: true, healthOpened: false, whoCanSign: [], sharedWith: [], withdrawn: false, ...changes,
  };
}
const able: Able = { seesData: () => true, needsDocuments: () => false };
const signed = [consent({ answer: "signed", by: by() })];

describe("where a renewal goes on", () => {
  it("asks first who continues, and only goes on when all have an answer", () => {
    expect(whereNow([member("Nora", ["decision"]), member("Mario")], able)).toEqual({ at: "decision" });
  });
  it("goes to the first step that is left for somebody", () => {
    expect(whereNow([member("Nora", ["decision", "data", "health"]), member("Mario", ["decision", "data"])], able)).toEqual({ at: "health" });
  });
  it("skips the documents if nothing has to be delivered, and never the server's own order", () => {
    const nora = member("Nora", ["decision", "data", "health"]);
    expect(whereNow([nora], able)).toEqual({ at: "consents" });
    expect(whereNow([nora], { ...able, needsDocuments: () => true })).toEqual({ at: "documents" });
    expect(stepsShown([nora], able)).not.toContain("documents");
    expect(stepsShown([nora], able, true)).toContain("documents");
  });
  it("ends in the summary, though a text that is not mandatory has no answer", () => {
    const consents = [...signed, consent({ documentTypeId: "image", versionId: "v3", mandatory: false })];
    expect(whereNow([member("Nora", ["decision", "data", "health"], { consents })], able)).toEqual({ at: "summary" });
  });
  it("whoever cannot sign waits, with who is left", () => {
    const place = whereNow([member("Nora", ["decision", "data", "health"], { canSign: false })], able);
    expect(place).toMatchObject({ at: "waiting", left: [{ step: "consents" }] });
  });
  it("whoever does not continue has no more steps", () => {
    const leaving = member("Mario", ["decision"], { status: "not_continuing", currentStep: "summary", missing: [] });
    leaving.steps.decision!.answer = "not-continuing";
    expect(whereNow([leaving], able)).toEqual({ at: "finished" });
    expect(whereNow([leaving, member("Nora", ["decision"])], able)).toEqual({ at: "data" });
  });
  it("a signature of the round before is not one: without an answer the step is not done", () => {
    expect(isDone(member("Nora"), "consents")).toBe(false);
  });
  it("reads once a text that is the same for several", () => {
    expect(textsOf([member("Nora"), member("Mario")])).toHaveLength(1);
    expect(textsOf([member("Nora"), member("Sofía", [], { consents: [consent({ wording: "adult" })] })])).toHaveLength(2);
  });
});

describe("saving a step", () => {
  const same = { step: "data", answer: "unchanged" } as const;
  const changedMeanwhile = () => Promise.reject(new ApiError("renewal-changed", 409));
  const renewalWith = (...members: RenewalMember[]) => ({ members }) as unknown as FamilyRenewal;

  it("sends one for each, with the version that was on screen", async () => {
    const save = vi.fn((id: string) => Promise.resolve(member(id === "nora" ? "Nora" : "Mario", ["decision", "data"])));
    const result = await saveStep([member("Nora", ["decision"]), member("Mario", ["decision"])].map((m) => ({ member: m, answer: same })), { save, mine: vi.fn() });
    expect(save.mock.calls).toEqual([["nora", 1, same], ["mario", 1, same]]);
    expect(result).toMatchObject({ saved: ["nora", "mario"], overtaken: [] });
  });
  it("what arrived is kept if the next one fails", async () => {
    const save = vi.fn().mockResolvedValueOnce(member("Nora", ["decision", "data"])).mockRejectedValueOnce(new ApiError("offline", 0));
    expect(await saveStep([member("Nora"), member("Mario")].map((m) => ({ member: m, answer: same })), { save, mine: vi.fn() })).toMatchObject({ saved: ["nora"], problem: "offline" });
  });
  it("another step answered meanwhile does not get in the way", async () => {
    const now = member("Nora", ["decision", "health"]);
    const save = vi.fn().mockImplementationOnce(changedMeanwhile).mockResolvedValueOnce(member("Nora", ["decision", "data", "health"]));
    const result = await saveStep([{ member: member("Nora", ["decision"]), answer: same }], { save, mine: () => Promise.resolve(renewalWith(now)) });
    expect(save.mock.calls[1]).toEqual(["nora", 2, same]);
    expect(result.saved).toEqual(["nora"]);
  });
  it("the same step with something else is told and not overwritten", async () => {
    const now = member("Nora", ["decision", "data"]);
    now.steps.data = { answer: "changed", changeRequestId: "c1", by: by("Sergio") };
    const save = vi.fn().mockImplementationOnce(changedMeanwhile);
    const result = await saveStep([{ member: member("Nora", ["decision"]), answer: same }], { save, mine: () => Promise.resolve(renewalWith(now)) });
    expect(save).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ saved: [], overtaken: [{ by: { name: "Sergio" } }] });
  });
  it("the same step with the same answer is already done", async () => {
    const now = member("Nora", ["decision", "data"]);
    now.steps.data!.by = by("Sergio");
    const result = await saveStep([{ member: member("Nora", ["decision"]), answer: same }], { save: changedMeanwhile, mine: () => Promise.resolve(renewalWith(now)) });
    expect(result).toMatchObject({ saved: ["nora"], overtaken: [] });
  });
  it("two people never disagree on health: it is only that it was looked at", async () => {
    const now = member("Nora", ["decision", "health"]);
    now.steps.health = { answer: "changed", by: by("Sergio") };
    const result = await saveStep([{ member: member("Nora", ["decision"]), answer: { step: "health", answer: "unchanged" } }], { save: changedMeanwhile, mine: () => Promise.resolve(renewalWith(now)) });
    expect(result).toMatchObject({ saved: ["nora"], overtaken: [] });
  });
  it("does not insist for ever", async () => {
    const save = vi.fn(changedMeanwhile);
    const result = await saveStep([{ member: member("Nora"), answer: same }], { save, mine: () => Promise.resolve(renewalWith(member("Nora"))) });
    expect(save).toHaveBeenCalledTimes(3);
    expect(result.problem).toBe("busy");
  });
  it.each([["renewal-closed", "moved"], ["renewal-already-completed", "moved"], ["member-withdrawn", "moved"], ["text-version-outdated", "text-changed"], ["health-record-not-opened", "not-opened"]])("%s is %s", async (code, problem) => {
    const save = () => Promise.reject(new ApiError(code, 409));
    expect((await saveStep([{ member: member("Nora"), answer: same }], { save, mine: vi.fn() })).problem).toBe(problem);
  });
  it("finishes one by one, and what came back replaces what there was", async () => {
    const done = { ...member("Nora"), status: "completed" as const };
    const result = await completeAll([member("Nora")], () => Promise.resolve(done));
    expect(withNewer(renewalWith(member("Nora"), member("Mario")), result.members).members.map((m) => m.status)).toEqual(["completed", "pending"]);
  });
});

it("the address to come back carries no data", () => {
  expect(fromRenewal("/familia/0193/datos/cambiar", "datos")).toBe("/familia/0193/datos/cambiar?renovacion=datos");
});
