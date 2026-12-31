import { t as text } from "@mikraal/common/i18n";
import { describe, expect, it } from "vitest";
import type { Translate } from "@/lib/health/describe";
import { placeOf, readOpened } from "@/lib/notifications/open";
import { answerDay, erasureDay, kept, lastOfEach, leftAlone, peopleText, requestState, requestTitle, weight, worthTelling } from "@/lib/privacy/describe";
import { chosenPlace, isChoice, leavePlace, legalOf } from "@/lib/privacy/places";
import type { DataExport, RetentionRule, RightsRequest } from "@/lib/privacy/types";

const t: Translate = (key, values) => text(key, "es-ES", values);
const es = "es-ES";
const said = (s: string) => s.replaceAll("\u00a0", " ");
const nora = { id: "nora", name: "Nora", surnames: "Vidal", isMe: false };
const me = { id: "sofia", name: "Sofía", surnames: "Prieto", isMe: true };
const request = (more: Partial<RightsRequest> = {}): RightsRequest => ({
  id: "r", kind: "withdrawal", status: "submitted", member: nora, submittedAt: "2026-11-05T18:30:00Z", submittedByMe: true, answerBy: "2026-12-05", canCancel: true, ...more,
});
const rule = (category: RetentionRule["category"], keepFor: number, unit: RetentionRule["unit"], onErasure: RetentionRule["onErasure"]): RetentionRule => ({ category, keepFor, unit, onErasure });

describe("how long each thing is kept", () => {
  it("says once what is kept as long and goes the same way, in the server's order", () => {
    const rules = [rule("profile", 5, "rounds", "erase"), rule("signatures", 5, "rounds", "keep"), rule("health", 5, "rounds", "erase"), rule("payments", 1, "years", "keep")];
    expect(kept(t, es, rules).map((k) => [k.time, k.unit, k.what, k.why])).toEqual([
      ["5", "rondas", "Ficha y salud", "Se borran antes si lo pides."],
      ["5", "rondas", "Firmas", "Demuestran qué autorizaste. No se borran antes."],
      ["1", "año", "Pagos y recibos", "Las cuentas del grupo hay que guardarlas. No se borran antes."],
    ]);
  });
});

describe("the copy", () => {
  const copy = (id: string, status: DataExport["status"], member?: typeof nora): DataExport => ({ id, status, requestedAt: "2026-11-05T18:28:00Z", ...(member ? { member } : {}) });
  it("tells that one failed or is gone only if nothing newer happened with that person", () => {
    const told = worthTelling([copy("a", "ready"), copy("b", "failed", nora), copy("c", "expired"), copy("d", "expired", nora), copy("e", "ready", nora)]);
    expect(told.map((c) => c.id)).toEqual(["a", "b", "e"]);
  });
  it("never says it weighs less than it does", () => {
    expect([weight(es, 10), weight(es, 999_001), weight(es, 17_300_000)].map(said)).toEqual(["1 KB", "1000 KB", "18 MB"]);
  });
});

describe("leaving the group", () => {
  it("counts whole months, up to the last day there is", () => {
    expect([answerDay(1, "2026-11-05"), answerDay(1, "2027-01-31"), answerDay(1, "2026-12-31")]).toEqual(["2026-12-05", "2027-02-28", "2027-01-31"]);
  });
  it("starts deleting after a whole day, from the last one or from the answer", () => {
    expect(erasureDay({ lastDay: "2026-11-15", resolvedAt: "2026-11-12T18:00:00Z" })).toBe("2026-11-17");
    expect(erasureDay({ lastDay: "2026-06-30", resolvedAt: "2026-11-12T18:00:00Z" })).toBe("2026-11-13");
    expect(erasureDay({})).toBeUndefined();
  });
  it("speaks of leaving only if the person was still in", () => {
    const erasure = request({ kind: "erasure" });
    expect(requestTitle(t, request(), true)).toBe("Baja de Nora");
    expect(requestTitle(t, erasure, true)).toBe("Baja y borrado de los datos de Nora");
    expect(requestTitle(t, erasure, false)).toBe("Borrado de los datos de Nora");
    expect(requestTitle(t, { ...erasure, lastDay: "2026-06-30" }, false)).toBe("Borrado de los datos de Nora");
    expect(requestTitle(t, { ...erasure, lastDay: "2026-11-15" }, false)).toBe("Baja y borrado de los datos de Nora");
    expect(requestTitle(t, request({ member: me }), true)).toBe("Tu baja");
  });
  it("shows the last one of each person, but not one that was taken back", () => {
    expect(lastOfEach([request({ id: "1", status: "cancelled" }), request({ id: "2", status: "rejected" }), request({ id: "3", member: me, status: "rejected" })]).map((r) => r.id)).toEqual(["3"]);
  });
  it("is open while the group has something to do", () => {
    expect((["submitted", "accepted", "rejected", "cancelled", "completed"] as const).filter((status) => requestState(t, es, request({ status })).open)).toEqual(["submitted", "accepted"]);
    expect(said(requestState(t, es, request()).text)).toBe("El grupo tiene hasta el 5 de diciembre");
  });
});

describe("deleting the account", () => {
  const person = (id: string, more = {}) => ({ id, name: id, isMe: false, inGroup: true, onlyGuardian: false, ...more });
  it("warns only of whoever stays in a group without anybody", () => {
    const people = [person("Nora", { onlyGuardian: true }), person("Mario"), person("Ana", { onlyGuardian: true, inGroup: false }), person("Sofía", { onlyGuardian: true, isMe: true })];
    expect(leftAlone({ groups: [{ groupId: "g", groupName: "G", onlyCoordinator: false, people }] }).map((p) => [p.name, p.groupId])).toEqual([["Nora", "g"]]);
    expect(peopleText(t, es, people)).toBe("Tu ficha, Nora, Mario y Ana");
  });
});

describe("the places", () => {
  it("never holds a name, and says «yo» for the holder", () => {
    expect([leavePlace(nora), leavePlace(me)]).toEqual(["/familia/privacidad/baja/nora", "/familia/privacidad/baja/yo"]);
    expect(chosenPlace.salud("nora")).toBe("/familia/nora/salud/quien-la-ve");
  });
  it("takes nothing that is not on the list", () => {
    expect([isChoice("dato"), isChoice("toString"), legalOf("privacidad"), legalOf("constructor")]).toEqual([true, false, "privacy", undefined]);
  });
  it("opens from the notification", async () => {
    expect(await placeOf(readOpened("#screen=privacy"))).toBe("/familia/privacidad");
  });
});
