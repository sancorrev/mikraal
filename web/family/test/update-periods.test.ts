import { t as text } from "@mikraal/common/i18n";
import { describe, expect, it } from "vitest";
import type { FamilyDocument } from "@/lib/documents/types";
import type { Translate } from "@/lib/health/describe";
import { answerText, dataLines, documentLines } from "@/lib/update-periods/describe";
import { byAnswer, confirmationsOf, thingsLeft, toAnswer, withoutAnswer, type Answers } from "@/lib/update-periods/review";
import type { Blocks, PeriodMember } from "@/lib/update-periods/types";

const t: Translate = (key, values) => text(key, "es-ES", values);
const member = (id: string, more: Partial<PeriodMember> = {}): PeriodMember => ({ member: { id, name: id, surnames: "Vidal" }, isMe: false, canConfirm: true, healthOpened: false, ...more });
const [nora, mario] = [member("Nora"), member("Mario")];
const SAME: Blocks = { data: "unchanged", guardians: "unchanged", documents: "unchanged", health: "unchanged" };
const confirmation = { blocks: SAME, confirmedAt: "2026-11-14T11:00:00Z", confirmedBy: { name: "Sergio", isMe: false } };

describe("what is left to answer (package 08)", () => {
  it("a card for everybody is one thing, and each health record another", () => {
    expect(thingsLeft([nora, mario], {})).toBe(5);
    expect(thingsLeft([nora], {})).toBe(4);
    // One of the two is not enough for a card.
    expect(thingsLeft([nora, mario], { Nora: { data: "changed", health: "unchanged" } })).toBe(4);
    expect(withoutAnswer([nora, mario], { Nora: { data: "changed" } }, "data")).toEqual([mario]);
  });
  it("only for those nobody has answered for, and the account can", () => {
    const members = [nora, member("Mario", { confirmation }), member("Leo", { canConfirm: false })];
    expect(toAnswer({ id: "p", message: "", deadline: "2026-11-20", openedAt: "2026-11-09T09:00:00Z", members })).toEqual([nora]);
  });
  it("nothing is sent until everything is answered", () => {
    const answers: Answers = { Nora: SAME, Mario: { ...SAME, health: undefined } };
    expect(confirmationsOf([nora, mario], answers)).toBeUndefined();
    expect(confirmationsOf([], {})).toBeUndefined();
    expect(confirmationsOf([nora, mario], { ...answers, Mario: { ...SAME, health: "changed" } })).toEqual([
      { memberId: "Nora", blocks: SAME },
      { memberId: "Mario", blocks: { ...SAME, health: "changed" } },
    ]);
  });
  it("a health record left empty is told apart before sending it, and whether it is empty is for the server to say", () => {
    const answers: Answers = { Nora: { ...SAME, health: "not-filled" }, Mario: SAME };
    expect(thingsLeft([nora, mario], answers)).toBe(0);
    expect(confirmationsOf([nora, mario], answers)!.map((c) => c.blocks)).toEqual([SAME, SAME]);
    expect(byAnswer([nora, mario], (m) => answers[m.member.id]?.health).map((g) => g.answer)).toEqual(["unchanged", "not-filled"]);
    expect(answerText(t, "health", "not-filled", nora)).toBe("Sin rellenar");
    expect(answerText(t, "health", "not-filled", nora, false)).toBe("Sin rellenar");
  });
  it("different answers are told apart, each with whose it is", () => {
    const answers: Answers = { Nora: { data: "changed" }, Mario: { data: "unchanged" } };
    expect(byAnswer([nora, mario], (m) => answers[m.member.id]?.data).map((g) => [g.answer, g.members.map((m) => m.member.id)])).toEqual([["unchanged", ["Mario"]], ["changed", ["Nora"]]]);
  });
  it("who did not send the change is not told that they did", () => {
    expect(answerText(t, "data", "changed", nora)).toMatch(/^Enviaste/);
    expect(answerText(t, "data", "changed", nora, false)).toBe("Ha cambiado");
    expect(answerText(t, "documents", "unchanged", nora)).toBe("Visto");
  });
});

describe("what the cards say", () => {
  const home = { line: "Calle Inventada 1", postalCode: "28801", municipality: "Alcalá" };
  const data = { birthDate: "2014-05-14", address: home, phone: "600 000 002" };
  it("the address once for those who share it", () => {
    const lines = dataLines(t, "es-ES", [{ name: "Nora", data }, { name: "Mario", data: { birthDate: "2018-02-02", address: home, pendingDataFields: ["phone"] } }]);
    expect(lines.map((l) => l.names)).toEqual([["Nora", "Mario"], ["Nora"], ["Mario"]]);
    expect(lines[2]!.lines).toEqual(["2 de febrero de 2018 · Sin teléfono", "Teléfono, en revisión."]);
  });
  it("an address each if they live apart, and everything together for one alone", () => {
    const apart = dataLines(t, "es-ES", [{ name: "Nora", data }, { name: "Mario", data: { ...data, address: undefined } }]);
    expect(apart.slice(0, 2).map((l) => [l.names, l.lines])).toEqual([[["Nora"], ["Calle Inventada 1\n28801 Alcalá"]], [["Mario"], ["Sin domicilio"]]]);
    expect(dataLines(t, "es-ES", [{ name: "Nora", data }])).toHaveLength(1);
  });
  it("only the documents that are delivered and ask for something", () => {
    const document = (name: string, status: string, documentClass = "provide") => ({ type: { id: name, name, documentClass }, status, expiresOn: "2026-11-30" }) as FamilyDocument;
    expect(documentLines(t, "es-ES", [document("DNI", "up-to-date"), document("Normas", "missing", "read-and-sign")])).toEqual(["Ninguno caduca pronto"]);
    expect(documentLines(t, "es-ES", [document("Tarjeta", "expiring-soon"), document("DNI", "missing")])).toEqual(["Tarjeta: caduca el 30\u00a0nov", "DNI: falta entregarlo"]);
  });
});
