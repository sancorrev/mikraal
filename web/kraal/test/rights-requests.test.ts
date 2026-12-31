import { describe, expect, it } from "vitest";
import { catalogue, type Translate } from "@/lib/i18n";
import type { Schemas } from "@/lib/api/client";
import { closedOf, dayGap, erasureDay, keptOf, marksOf, termOf } from "@/lib/rights-requests/describe";
import { ask, newWorld, refusal } from "./contract";

const t: Translate = (key, values) => catalogue.text(key, "es-ES", values);
const LUCIA = "0193f1a0-0000-7000-8000-0000000d0060";
const LIST = "/v1/kraal/rights-requests";
const open = (world = newWorld()) => ask<Schemas["RightsRequests"]>("GET", LIST, { world }).requests;

describe("the day it has to be answered", () => {
  const term = (answerBy: string, overdue = false) => termOf(t, { answerBy, overdue }, "2026-11-05");
  it("is said in days, and presses in the last week", () => {
    expect(term("2026-11-26")).toEqual({ text: "Quedan 21 días", isPressing: false });
    expect(term("2026-11-12").isPressing).toBe(true);
    expect(term("2026-11-06").text).toBe("Queda 1 día");
    expect(term("2026-11-05").text).toBe("Es hoy");
    expect(term("2026-11-04", true).text).toBe("Pasó ayer");
    expect(term("2026-11-03", true).text).toBe("Pasó hace 2 días");
  });
  it("in the list, only what presses is marked", () => {
    const [request] = open();
    const mark = (answerBy: string, overdue: boolean) => marksOf(t, { ...request!, answerBy, overdue }, "2026-11-05").map(({ label }) => label);
    expect(mark("2026-12-02", false)).toEqual([]);
    expect(mark("2026-11-09", false)).toEqual(["Quedan 4 días"]);
    expect(mark("2026-11-03", true)).toEqual(["Fuera de plazo"]);
  });
});

describe("the last day in the group", () => {
  const limits = { firstPossibleDay: "2026-09-01", lastPossibleDay: "2027-08-31" };
  it("is from the start of the membership to the end of the round, both included", () => {
    expect(dayGap("", limits)).toBe("day.missing");
    expect(dayGap("2026-08-31", limits)).toBe("day.early");
    expect(dayGap("2027-09-01", limits)).toBe("day.late");
    for (const day of ["2026-09-01", "2027-08-31"]) expect(dayGap(day, limits)).toBeUndefined();
  });
  it("the deletion starts a whole day after it, or after the answer if that is later", () => {
    expect(erasureDay("2026-11-15", "2026-11-05")).toBe("2026-11-17");
    expect(erasureDay("2026-10-01", "2026-11-05")).toBe("2026-11-06");
    expect(erasureDay(undefined, "2026-12-31")).toBe("2027-01-01");
  });
});

describe("what leaving means", () => {
  const summary = (lastDay: string) => ask<Schemas["WithdrawalSummary"]>("GET", `/v1/kraal/members/${LUCIA}/withdrawal-summary`, { world: newWorld(), query: { lastDay } });
  it("what has the same end goes together", () => {
    const kept = keptOf(t, summary("2026-11-15").keeps, "es-ES");
    expect(kept.map(({ what }) => what)).toEqual(["Ficha, documentos, salud y actividades", "Firmas y quién ha consultado los datos", "Pagos y recibos"]);
    expect(kept.map(({ isErasable }) => isErasable)).toEqual([true, false, false]);
  });
  it("only what there is to close is said, in singular when it is one", () => {
    expect(closedOf(t, summary("2026-11-15")).map(({ what }) => what)).toEqual(["2 pagos", "1 inscripción", "1 cambio por revisar", "4 personas de Tropa"]);
    expect(closedOf(t, summary("2027-01-15")).map(({ key }) => key)).not.toContain("signups");
  });
});

describe("answering", () => {
  it("only whoever manages families", () => {
    for (const persona of ["section-coordinator", "scouter"] as const) {
      expect(refusal(() => ask("GET", LIST, { world: newWorld(), persona }))).toBe("forbidden");
      expect(refusal(() => ask("GET", `/v1/kraal/members/${LUCIA}/withdrawal-summary`, { world: newWorld(), persona }))).toBe("forbidden");
    }
  });
  it("accepting needs the last day, takes it out of the inbox and is done once", () => {
    const world = newWorld();
    const { id } = open(world).find(({ member }) => member?.personId === LUCIA)!;
    expect(refusal(() => ask("POST", `${LIST}/${id}/accept`, { world, body: {} }))).toBe("invalid-data");
    const answered = ask<Schemas["RightsRequestDetail"]>("POST", `${LIST}/${id}/accept`, { world, body: { lastDay: "2026-11-15" } });
    expect(answered.request.status).toBe("accepted");
    expect(open(world).map((one) => one.id)).not.toContain(id);
    expect(ask<Schemas["RightsRequests"]>("GET", LIST, { world, query: { status: "closed" } }).requests[0]!.id).toBe(id);
    expect(refusal(() => ask("POST", `${LIST}/${id}/reject`, { world, body: { reason: "No" } }))).toBe("rights-request-closed");
    expect(refusal(() => ask("POST", `/v1/kraal/members/${LUCIA}/withdrawal`, { world, body: { id, lastDay: "2026-11-15" } }))).toBe("member-withdrawn");
  });
});
