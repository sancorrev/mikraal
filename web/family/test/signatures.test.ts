import { describe, expect, it } from "vitest";
import { SignatureIds } from "@/lib/signatures/attempt";
import { groupByText, paragraphs } from "@/lib/signatures/same-text";
import type { SignableText } from "@/lib/signatures/types";

const text = (personId: string, changes: Partial<SignableText> = {}): SignableText => ({
  documentTypeId: "t", name: "Derechos de imagen", answerKind: "yes-no", versionId: "v1", version: 1, language: "es-ES", wording: "guardian", text: "Texto", sha256: "a",
  member: { personId, name: personId, surnames: "" }, roundName: "2026–27", canSign: true, whoCanSign: [], ...changes,
});

describe("signing for several (package 06)", () => {
  it("only those with exactly the same text go together", () => {
    const groups = groupByText([text("a"), text("b"), text("c", { wording: "adult" }), text("d", { sha256: "b" }), text("e", { language: "ca-ES" })]);
    expect(groups.map((g) => g.map((t) => t.member.personId))).toEqual([["a", "b"], ["c"], ["d"], ["e"]]);
  });

  it("the same answer keeps its id, and another answer or another text gets another", () => {
    const ids = new SignatureIds();
    const id = (choice: "yes" | "no", t = text("a")) => ids.items([t], { a: choice })[0]!.id;
    const first = id("yes");
    expect(id("yes")).toBe(first);
    expect(id("no")).not.toBe(first);
    expect(id("yes", text("a", { sha256: "b" }))).not.toBe(first);
    ids.clear();
    expect(id("yes")).not.toBe(first);
  });

  it("who has no answer is not sent, and signing as read carries no answer", () => {
    const items = new SignatureIds().items([text("a"), text("b")], { b: "read" });
    expect(items).toEqual([{ id: expect.any(String), memberId: "b" }]);
  });
});

describe("the text to read", () => {
  it("joins the lines the source cut, and keeps paragraphs and lists", () => {
    expect(paragraphs("Uno y\ndos.\n\nTres:\n- cuatro\n- cinco\n")).toEqual(["Uno y dos.", "Tres:\n- cuatro\n- cinco"]);
  });
  it("a line with its own label starts a line, as the day and the place of an activity", () => {
    expect(paragraphs("Empieza: sábado, 9:00\nTermina: domingo, 13:00\nLugar: Refugio de\nLa Calzada")).toEqual(["Empieza: sábado, 9:00\nTermina: domingo, 13:00\nLugar: Refugio de La Calzada"]);
  });
  it("never changes a word", () => {
    const words = (t: string) => t.split(/\s+/).filter(Boolean);
    const original = "BORRADOR · Texto.\n\nAutorizo que «mi hijo»\n  aparezca (web,\nredes).\n\n\nFin.";
    expect(words(paragraphs(original).join(" "))).toEqual(words(original));
  });
});
