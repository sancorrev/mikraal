import { describe, expect, it, vi } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { answeredAt, parseDay } from "@/lib/fake/clock";
import { NEXT_ROUND } from "@/lib/fake/rounds";
import { catalogue, type Translate } from "@/lib/i18n";
import { attendedAt } from "@/lib/requests/areas";
import { nextRoundOf, renewalInSummary } from "@/lib/rounds/current";
import { canStay, changesSection, everybody, followed, lastThing, placeInWords, placeStatus } from "@/lib/rounds/describe";
import { changeOf, draftOf, newRoundOf, nextName, nextRound, plan, rebased, roundGap, type RoundDraft } from "@/lib/rounds/draft";
import type { PreviewMember, Round } from "@/lib/rounds/types";
import { uuidv7 } from "@/lib/uuid";
import { ask as asking, newWorld as startWorld, refusal } from "./contract";

const t: Translate = (key, values) => catalogue.text(key, "es-ES", values);
const at = (day: string) => <T>(work: () => T): T => answeredAt(parseDay(day), work);
/** Prepared, and being renewed. */
const before = at("2027-05-20");
const during = at("2027-06-30");
const ROUNDS = "/v1/kraal/rounds";
const next = (action = "") => `${ROUNDS}/${NEXT_ROUND}${action}`;
type Tracking = Schemas["RenewalTracking"];

const section = (id: string, name: string): Schemas["SectionSummary"] => ({ id, name, type: "cubs" });
const [cubs, troop] = [section("c", "Manada"), section("t", "Tropa")];
const round = (part: Partial<Round> = {}): Round => ({
  id: "r", version: 1, name: "2026–27", validFrom: "2026-09-01", validTo: "2027-08-31", status: "open", capacities: [{ section: cubs, capacity: 24 }, { section: troop }], ...part,
});

describe("writing a round", () => {
  it("the next one goes after the last, a year long and with today's places", () => {
    expect(["2026–27", "2026-2027", "2099/00", "Ronda 12"].map(nextName)).toEqual(["2027–28", "2027-2028", "2100/01", ""]);
    const last = round({ name: "2027–28", validFrom: "2027-09-01", validTo: "2028-08-31", status: "planned", capacities: [{ section: cubs, capacity: 99 }] });
    expect(nextRound(round(), last)).toEqual({ name: "2028–29", validFrom: "2028-09-01", validTo: "2029-08-31", renewalDeadline: "", places: { c: "24", t: "" } });
    expect(nextRound(round(), round({ validTo: "2028-02-28" }))).toMatchObject({ validFrom: "2028-02-29", validTo: "2029-02-27" });
  });
  it("the first thing to put right", () => {
    const fine: RoundDraft = { name: "2027–28", validFrom: "2027-09-01", validTo: "2028-08-31", renewalDeadline: "2027-07-15", places: { c: "24", t: "" } };
    const gap = (part: Partial<RoundDraft>) => roundGap({ ...fine, ...part }, ["c", "t"], "2027-06-01");
    expect(gap({})).toBeUndefined();
    expect(gap({ name: " " })?.gap).toBe("no-name");
    expect([gap({ validFrom: "" }), gap({ validTo: "" }), gap({ validTo: "2027-09-01" })].map((one) => one?.gap)).toEqual(["no-start", "no-end", "end-before-start"]);
    expect([gap({ validTo: "2028-10-01" }), gap({ validTo: "2028-10-02" })?.gap]).toEqual([undefined, "too-long"]);
    expect(gap({ validFrom: "2027-01-31", validTo: "2028-03-01" })?.gap).toBe("too-long");
    expect([gap({ renewalDeadline: "" }), gap({ renewalDeadline: "2027-05-31" }), gap({ renewalDeadline: "2028-09-01" })].map((one) => one?.gap)).toEqual(["no-deadline", "past-deadline", "late-deadline"]);
    expect(gap({ places: { c: "0", t: "-1" } })).toEqual({ field: "t", gap: "wrong-places" });
  });
  it("no places written is no cap, not zero places", () => {
    expect(changeOf({ ...draftOf(round()), name: " A ", places: { c: " 0 ", t: " " } }, round({ version: 3 }))).toMatchObject({ version: 3, name: "A", sections: [{ sectionId: "c", capacity: 0 }, { sectionId: "t", capacity: null }] });
  });
  it("planned again after losing the answer, it ends up as it is written now", async () => {
    const server = draftOf(round({ renewalDeadline: "2027-07-15" }));
    const as = (draft: RoundDraft) => round({ name: draft.name, renewalDeadline: draft.renewalDeadline });
    const desk = { create: vi.fn(async () => as(server)), change: vi.fn(async (_: string, change: Schemas["RoundChange"]) => round({ name: change.name })) };
    await plan(desk, "r", server);
    expect(desk.change).not.toHaveBeenCalled();
    expect((await plan(desk, "r", { ...server, name: "Otra" })).name).toBe("Otra");
  });
});

describe("somebody else changed it meanwhile", () => {
  const read = round({ renewalDeadline: "2027-07-15" });
  it("what was written stays, and the rest is as the other one left it", () => {
    const now = round({ version: 2, name: "Otra", renewalDeadline: "2027-07-31", capacities: [{ section: cubs, capacity: 30 }, { section: troop, capacity: 9 }] });
    const written = { ...draftOf(read), name: "Mía", places: { c: "24", t: "40" } };
    expect(rebased(written, read, now)).toEqual({ name: "Mía", validFrom: "2026-09-01", validTo: "2027-08-31", renewalDeadline: "2027-07-31", places: { c: "30", t: "40" } });
  });
  it("the server saves nothing over an older one, unless it is the same again", () => {
    const world = before(startWorld);
    const one = before(() => asking<Round>("GET", next(), { world }));
    const save = (name: string) => before(() => asking<Round>("PUT", next(), { world, body: changeOf({ ...draftOf(one), name }, one) }));
    expect(save("Una").version).toBe(2);
    expect(save("Una").version).toBe(2);
    expect(refusal(() => save("Otra"))).toBe("round-changed");
    expect(refusal(() => before(() => asking("POST", next("/open-renewal"), { world, body: { version: 1, acceptOverCapacity: true } })))).toBe("round-changed");
  });
});

describe("what the roster says of the next round", () => {
  const planned = (id: string, validFrom: string, part: Partial<Round> = {}) => round({ id, validFrom, status: "planned", ...part });
  const said = (all: Round[]) => {
    const one = nextRoundOf(all, "2027-06-30");
    return one.is === "missing" ? [one.is, one.running?.id] : [one.is, one.round.id];
  };
  it("the one being renewed first, then the one that is prepared", () => {
    const opened = { renewalOpenedAt: "2027-06-01T10:00:00Z", renewalDeadline: "2027-06-15" };
    expect(said([round()])).toEqual(["missing", undefined]);
    expect(said([planned("b", "2028-09-01"), planned("a", "2027-09-01"), round()])).toEqual(["prepared", "a"]);
    expect(said([planned("b", "2028-09-01", opened), planned("a", "2027-09-01"), round()])).toEqual(["renewing", "b"]);
    expect(said([planned("c", "2027-09-01", { status: "cancelled" }), round(opened)])).toEqual(["missing", "r"]);
    expect(said([planned("a", "2027-09-01"), round({ ...opened, renewalDeadline: "2027-06-30" })])).toEqual(["renewing", "r"]);
  });
});

describe("before opening it", () => {
  const member = (part: Partial<PreviewMember>): PreviewMember => ({ id: "m", name: "Hugo", surnames: "Gil", roundAge: 12, from: cubs, to: troop, stays: false, outcome: "renews", ...part });
  it("what happens to each one", () => {
    const said = (part: Partial<PreviewMember>) => [placeStatus(t, member(part)).label, placeInWords(t, member(part)), canStay(member(part)), changesSection(member(part))];
    expect(said({})).toEqual(["Cambia de sección", "De Manada a Tropa", true, true]);
    expect(said({ to: cubs })).toEqual(["Sigue igual", "Sigue en Manada", false, false]);
    expect(said({ to: cubs, stays: true })).toEqual(["Se queda este año", "Sigue en Manada", false, true]);
    expect(said({ to: undefined, outcome: "over-age" })).toEqual(["Supera la edad de Manada", "Ahora en Manada", false, true]);
    expect(said({ to: undefined, outcome: "no-section" })).toEqual(["Sin sección para su edad", "Ahora en Manada", true, true]);
    expect(said({ from: undefined })).toEqual(["Entra en una sección", "A Tropa", false, true]);
  });
  it("keeping somebody makes room, and the server counts it again", () => {
    const world = before(startWorld);
    const read = () => before(() => asking<Round>("GET", next(), { world })).preview!;
    const over = () => read().sections.find(({ section: one }) => one.name === "Tropa")!;
    expect([over().expected, over().overCapacity, read().toResolve]).toEqual([7, true, 1]);
    expect(refusal(() => before(() => asking("POST", next("/open-renewal"), { world, body: {} })))).toBe("renewal-over-capacity");
    for (const { id } of read().members.filter((one) => one.to?.name === "Tropa" && canStay(one)).slice(0, 2)) before(() => asking("PUT", next(`/members/${id}/stay`), { world, body: { stays: true } }));
    expect(over().overCapacity).toBe(false);
    const open = () => before(() => asking<Round>("POST", next("/open-renewal"), { world, body: {} }));
    expect(open().renewalOpenedAt).toBeDefined();
    const opened = before(() => asking<Round>("GET", next(), { world }));
    const dates = changeOf(draftOf(opened), opened);
    expect(refusal(() => before(() => asking("PUT", next(), { world, body: dates })))).toBe("renewal-already-open");
  });
  it("planning another one, that cannot fall on it, and cancelling it", () => {
    const world = before(startWorld);
    const all = before(() => asking<Schemas["KraalRounds"]>("GET", ROUNDS, { world })).rounds;
    const draft = { ...nextRound(all.at(-1)!, all[0]!), renewalDeadline: "2028-07-15" };
    const body = newRoundOf(uuidv7(), draft);
    expect(before(() => asking<Round>("POST", ROUNDS, { world, body }))).toMatchObject({ name: "2028–29", status: "planned" });
    expect(refusal(() => before(() => asking("POST", ROUNDS, { world, body: { ...body, id: uuidv7() } })))).toBe("round-overlaps");
    expect(before(() => asking<Round>("POST", `${ROUNDS}/${body.id}/cancel`, { world })).status).toBe("cancelled");
  });
});

describe("following it", () => {
  it("what asks for something first, and the last thing of each one", () => {
    const tracking = during(() => asking<Tracking>("GET", next("/tracking"), { world: startWorld() }));
    const all = followed(tracking);
    expect(all).toHaveLength(everybody(tracking.totals));
    expect([all[0]?.status, all.at(-1)?.status]).toEqual(["not_continuing", "completed"]);
    const last = (name: string) => lastThing(t, all.find((one) => one.name === name)!, "Europe/Madrid", "es-ES");
    expect(["Irene", "Nora", "Noa", "Iker", "Vera"].map(last)).toEqual(["Lo dijo el jue 24 jun", "Renovada el dom 20 jun", "Último paso, el lun 28 jun", "Recordado el lun 21 jun", "Sin recordar"]);
  });
  it("one reminder a day, and never to whoever does not go on", () => {
    const world = during(startWorld);
    const remind = (memberIds?: string[]) => during(() => asking<Schemas["RenewalReminderResult"]>("POST", next("/remind"), { world, body: { memberIds } }));
    const read = () => during(() => asking<Tracking>("GET", next("/tracking"), { world }));
    const leaving = followed(read()).find(({ status }) => status === "not_continuing")!;
    expect(remind([leaving.id])).toEqual({ reminded: 0, alreadyRemindedToday: 0 });
    const reached = read().remindableAccounts!;
    expect(remind()).toEqual({ reminded: reached, alreadyRemindedToday: 0 });
    expect(read().remindableAccounts).toBe(0);
    expect(remind()).toEqual({ reminded: 0, alreadyRemindedToday: reached });
  });
  it("its term only gets longer", () => {
    const world = during(startWorld);
    const extend = (renewalDeadline: string) => during(() => asking<Round>("PUT", next("/renewal-deadline"), { world, body: { renewalDeadline } }));
    expect(extend("2027-07-31").renewalDeadline).toBe("2027-07-31");
    expect(refusal(() => extend("2027-07-20"))).toBe("invalid-request");
  });
  it("the secretary sees the figures and only who leaves; the rest of the kraal, nothing", () => {
    const world = during(startWorld);
    const tracking = during(() => asking<Tracking>("GET", next("/tracking"), { world, persona: "secretary" }));
    expect(tracking).toMatchObject({ fullView: false, totals: { notContinuing: 2, renewed: 4 } });
    expect(tracking.remindableAccounts).toBeUndefined();
    expect(new Set(followed(tracking).map(({ status }) => status))).toEqual(new Set(["not_continuing"]));
    expect(refusal(() => during(() => asking("GET", ROUNDS, { world, persona: "secretary" })))).toBe("forbidden");
    for (const persona of ["section-coordinator", "scouter", "treasurer"] as const) expect(refusal(() => during(() => asking("GET", next("/tracking"), { world, persona })))).toBe("forbidden");
  });
  it("the summary leads to it, and to nowhere while nothing is open", () => {
    const summary = (when: typeof before) => when(() => asking<Schemas["KraalSummary"]>("GET", "/v1/kraal/summary", { world: startWorld(), persona: "secretary" }));
    expect(renewalInSummary(summary(during))).toEqual({ roundId: NEXT_ROUND, notContinuing: 2 });
    expect(attendedAt(summary(during).areas.find(({ key }) => key === "renewal-not-continuing")!)).toBe(`/censo/renovacion/${NEXT_ROUND}`);
    expect(renewalInSummary(summary(before))).toBeUndefined();
    expect(attendedAt(summary(before).areas.find(({ key }) => key === "renewal-not-continuing")!)).toBeUndefined();
  });
});
