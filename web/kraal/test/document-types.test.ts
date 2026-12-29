import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { changeOf, draftOf, EMPTY_TYPE, newTypeOf, rebased, reviewersFor, typeGap, validitiesFor, withChange, type TypeDraft } from "@/lib/document-types/draft";
import { isSameText, paragraphs, reachesAdults, servedLanguage, textDraftOf, textGap, versionOf, withText, wordingsFor } from "@/lib/document-types/text";
import { GROUP_RULES, IMAGE_RIGHTS } from "@/lib/fake/document-types";
import { FAKE_SECTIONS } from "@/lib/fake/people";
import { uuidv7 } from "@/lib/uuid";
import { ask, newWorld, refusal } from "./contract";

const LIST = "/v1/kraal/document-types";
const written: TypeDraft = { ...EMPTY_TYPE, name: " Seguro ", explanation: "Para las salidas." };
const loaded: Schemas["DocumentType"] = { ...newTypeOf("1", written), archived: false, version: 1 };

describe("writing a type", () => {
  it("tells the first thing that is missing, in the order of the form", () => {
    expect(typeGap(EMPTY_TYPE)).toBe("no-name");
    expect(typeGap({ ...written, explanation: " " })).toBe("no-explanation");
    expect(typeGap({ ...written, isForAll: false })).toBe("no-sections");
    expect(typeGap(written)).toBeUndefined();
  });
  it("never offers the secretary something medical, and puts right what was chosen before", () => {
    expect(reviewersFor({ category: "medical" })).not.toContain("secretary");
    expect(withChange(written, { category: "medical" }).reviewer).toBe("section_coordinator");
  });
  it("what is signed is not medical nor expires on a date, and a yes or no lasts a round", () => {
    const medical = withChange(written, { category: "medical", validity: "expiry-date" });
    expect(withChange(medical, { documentClass: "read-and-sign" })).toMatchObject({ category: "administrative", validity: "round" });
    expect(validitiesFor({ documentClass: "read-and-sign", answerKind: "yes-no" })).toEqual(["round"]);
  });
  it("only sends the answer of what is signed", () => {
    expect(newTypeOf("1", written)).not.toHaveProperty("answerKind");
    expect(newTypeOf("1", withChange(written, { documentClass: "read-and-sign" }))).toMatchObject({ answerKind: "acknowledge", name: "Seguro" });
  });
  it("only sends what has changed", () => {
    expect(changeOf(loaded, draftOf(loaded))).toEqual({});
    expect(changeOf(loaded, { ...draftOf(loaded), name: "Seguro nuevo", isForAll: false, sectionIds: new Set(["t"]) })).toEqual({
      name: "Seguro nuevo",
      appliesTo: { allSections: false, sectionIds: ["t"] },
    });
  });
  it("over somebody else's change, keeps what was written here and takes the rest", () => {
    const now = { ...loaded, mandatory: false, name: "Otro", appliesTo: { allSections: false, sectionIds: ["t"] }, version: 2 };
    const next = rebased({ ...draftOf(loaded), name: "Mío" }, loaded, now);
    expect(next).toMatchObject({ name: "Mío", isMandatory: false, isForAll: false });
    expect(changeOf(now, next)).toEqual({ name: "Mío" });
  });
});

describe("writing the text", () => {
  const { troop, rovers } = FAKE_SECTIONS;
  const spanish = withText({}, "es-ES", "guardian", "Texto");
  it("knows whether it reaches adults, or that it cannot know", () => {
    const only = (...sectionIds: string[]) => reachesAdults({ allSections: false, sectionIds }, [troop, rovers]);
    expect(reachesAdults({ allSections: true }, [])).toBe("yes");
    expect([only(troop.id), only(troop.id, rovers.id), only("nobody-there")]).toEqual(["no", "yes", "unknown"]);
  });
  it("asks for the adults' wordings where there are adults, and offers them if it is not known", () => {
    expect(wordingsFor("no", {})).toEqual(["guardian"]);
    expect(wordingsFor("unknown", {})).toHaveLength(3);
    expect(textGap(spanish, "yes")).toEqual({ language: "es-ES", wording: "adult" });
    expect(textGap(spanish, "unknown")).toBeUndefined();
  });
  it("needs Spanish always, and finishing each language that is started", () => {
    expect(textGap(withText({}, "ca-ES", "guardian", "Text"), "no")).toEqual({ language: "es-ES", wording: "guardian" });
    expect(textGap(withText(spanish, "ca-ES", "adult", "Text"), "no")).toEqual({ language: "ca-ES", wording: "guardian" });
    expect(textGap(withText(spanish, "ca-ES", "guardian", "  "), "no")).toBeUndefined();
  });
  it("publishes exactly what was written, without the empty ones", () => {
    const draft = withText(withText(spanish, "es-ES", "guardian", " Con espacios \n"), "eu-ES", "guardian", "");
    expect(versionOf("1", draft, false).texts).toEqual([{ language: "es-ES", guardian: " Con espacios \n" }]);
    expect(isSameText(draft, spanish)).toBe(false);
  });
  it("says in which language it is read when one is missing", () => {
    const both = withText(spanish, "ca-ES", "guardian", "Text");
    expect(servedLanguage(both, "ca-ES-valencia", "guardian")).toBe("ca-ES");
    expect(servedLanguage(both, "eu-ES", "guardian")).toBe("es-ES");
  });
  it("parts it as the app does, and leaves the HTML as text", () => {
    expect(paragraphs("Uno\nsigue\n\n<b>Dos</b>\n- a\n- b")).toEqual(["Uno sigue", "<b>Dos</b>\n- a\n- b"]);
  });
});

describe("the invented server, as the contract says", () => {
  type Types = Schemas["DocumentTypes"];
  const types = (world = newWorld(), query?: Record<string, string>) => ask<Types>("GET", LIST, { world, query }).types;
  const versions = (id: string, world = newWorld()) => ask<Schemas["TextVersions"]>("GET", `${LIST}/${id}/versions`, { world }).versions;
  const texts = [{ language: "es-ES" as const, guardian: "a", adult: "b", onBehalf: "c" }];

  it("gives the archived ones only when asked", () => {
    expect(types().some(({ archived }) => archived)).toBe(false);
    expect(types(newWorld(), { archived: "true" }).some(({ archived }) => archived)).toBe(true);
  });
  it("creates once with the same id, and refuses the secretary for what is medical", () => {
    const world = newWorld();
    const body = newTypeOf(uuidv7(), written);
    for (let i = 0; i < 2; i++) ask("POST", LIST, { world, body });
    expect(types(world).filter(({ id }) => id === body.id)).toHaveLength(1);
    expect(refusal(() => ask("POST", LIST, { world, body: { ...body, id: uuidv7(), category: "medical" } }))).toBe("reviewer-not-allowed");
  });
  it("only whoever manages them changes them", () => {
    const change = (persona: "scouter" | "section-coordinator" | "secretary") => () =>
      ask("PATCH", `${LIST}/${GROUP_RULES.id}`, { world: newWorld(), persona, body: { archived: true } });
    expect(refusal(change("scouter"))).toBe("forbidden");
    expect(refusal(change("section-coordinator"))).toBe("forbidden");
    expect(change("secretary")).not.toThrow();
  });
  it("publishes over the last version, once with the same id, and leaves the others as they were", () => {
    const world = newWorld();
    const path = `${LIST}/${IMAGE_RIGHTS.id}/versions`;
    const [before] = versions(IMAGE_RIGHTS.id, world);
    const body = { id: uuidv7(), requiresNewSignature: true, texts };
    for (let i = 0; i < 2; i++) ask("POST", path, { world, body });
    expect(versions(IMAGE_RIGHTS.id, world).map(({ version }) => version)).toEqual([3, 2, 1]);
    expect(versions(IMAGE_RIGHTS.id, world)[1]).toEqual(before);
  });
  it("refuses a sample, a text without the adults' wordings and an archived type", () => {
    const world = newWorld();
    const path = `${LIST}/${IMAGE_RIGHTS.id}/versions`;
    const publish = (some: object[]) => () => ask("POST", path, { world, body: { id: uuidv7(), requiresNewSignature: false, texts: some } });
    expect(refusal(publish([{ ...texts[0], guardian: "BORRADOR a" }]))).toBe("draft-text-not-allowed");
    expect(refusal(publish([{ language: "es-ES", guardian: "a" }]))).toBe("wording-missing");
    ask("PATCH", `${LIST}/${IMAGE_RIGHTS.id}`, { world, body: { archived: true } });
    expect(refusal(publish(texts))).toBe("document-type-archived");
  });
});
