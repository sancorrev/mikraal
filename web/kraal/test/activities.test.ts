import { describe, expect, it } from "vitest";
import { addDays, ahead, behind, clock, daysBetween, daysOf, shortDay } from "@/lib/activities/days";
import { forWhom, hasPlaceToOffer, hoursOf, howItGoes, inLine, lacksSignature, money, placed, spanOf, taken, withPlace } from "@/lib/activities/describe";
import { activityGap, centsOf, draftOf, editOf, EMPTY_DRAFT, FIELD_OF, lateGap, newActivityOf, unsavedOf, withPlaces, type ActivityDraft } from "@/lib/activities/draft";
import type { Activity, ActivityList, Candidate, Signup, Signups, SignupSummary } from "@/lib/activities/types";
import type { Schemas } from "@/lib/api/client";
import { todayIn } from "@/lib/dates";
import { activityId } from "@/lib/fake/activities";
import { FAKE_SECTIONS } from "@/lib/fake/people";
import type { PersonaId } from "@/lib/fake/simulation";
import type { World } from "@/lib/fake/world";
import { catalogue, type Translate } from "@/lib/i18n";
import { uuidv7 } from "@/lib/uuid";
import { ask, newWorld, refusal } from "./contract";

const t: Translate = (key, values) => catalogue.text(key, "es-ES", values);
const ES = "es-ES";
const LIST = "/v1/kraal/activities";
const [OUTING, WINDMILLS, CANCELLED, DRAFT, PAST] = [3, 6, 9, 11, 12].map(activityId) as [string, string, string, string, string];
const { cubs, troop } = FAKE_SECTIONS;

describe("the days", () => {
  it("are counted from the first to the last, also across a change of hour", () => {
    expect(daysOf({ startDate: "2026-10-24", endDate: "2026-10-26" })).toBe(3);
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("asks for no more than the server gives", () => {
    for (const span of [ahead("2026-11-05"), behind("2026-11-05")]) expect(daysBetween(span.from, span.to) + 1).toBeLessThanOrEqual(400);
    expect(behind("2026-11-05").to).toBe("2026-11-04");
  });
  it("are short, and the hours without a zero before", () => {
    expect(shortDay("2026-11-14")).toBe("sáb 14 nov");
    expect([clock("09:00"), clock("00:30"), clock("16:30")]).toEqual(["9:00", "0:30", "16:30"]);
  });
});

describe("how it is said", () => {
  it("when it is, without repeating the month", () => {
    expect(spanOf(t, { startDate: "2026-11-28", endDate: "2026-11-28" }, ES)).toBe("Sáb 28 nov");
    expect(spanOf(t, { startDate: "2026-11-14", endDate: "2026-11-15" }, ES)).toBe("Sáb 14 a dom 15 nov");
    expect(spanOf(t, { startDate: "2026-11-28", endDate: "2026-12-01" }, ES)).toBe("Sáb 28 nov a mar 1 dic");
  });
  it("the hours that are known", () => {
    const one = { startDate: "2026-11-14", endDate: "2026-11-14" }, two = { startDate: "2026-11-14", endDate: "2026-11-15" };
    expect(hoursOf(t, one, ES)).toBe("Todo el día");
    expect(hoursOf(t, { ...one, startTime: "09:00" }, ES)).toBe("Desde las 9:00");
    expect(hoursOf(t, { ...one, startTime: "09:00", endTime: "14:00" }, ES)).toBe("De 9:00 a 14:00");
    expect(hoursOf(t, { ...two, startTime: "09:00" }, ES)).toBe("Sale el sábado a las 9:00");
    expect(hoursOf(t, { ...two, startTime: "09:00", endTime: "13:00" }, ES)).toBe("Sale el sábado a las 9:00 y vuelve el domingo a las 13:00");
  });
  it("whom it is for, and what it costs", () => {
    expect(forWhom(t, { type: "outing", allSections: false, sections: [cubs, troop] }, ES)).toBe("Manada y Tropa");
    expect(forWhom(t, { type: "general", allSections: true, sections: [] }, ES)).toBe("todo el grupo");
    expect(forWhom(t, { type: "council", allSections: true, sections: [] }, ES)).toBe("solo el kraal");
    expect([money(t, 0, ES), money(t, 1800, ES), money(t, 1850, ES)].map((text) => text.replace(/\s/g, " "))).toEqual(["Sin coste", "18 €", "18,50 €"]);
  });
});

const NONE: SignupSummary = { accepted: 0, incomplete: 0, authorizationPending: 0, toSign: 0, offered: 0, waiting: 0 };
const activity = (part: Partial<Activity>, signups: Partial<SignupSummary> = {}): Activity => ({
  id: OUTING, version: 1, status: "published", type: "outing", title: "Acampada", allSections: false, sections: [troop], timeZone: "Europe/Madrid", canManage: true,
  dates: { startDate: "2026-11-14", endDate: "2026-11-15" }, signUp: { priceCents: 0, offerHours: 48, waitlist: "arrival" }, signups: { ...NONE, ...signups }, ...part,
});

describe("how each one goes: one thing, the most urgent", () => {
  const said = (one: Activity, today = "2026-11-05") => howItGoes(t, one, today);
  const byChoice = { priceCents: 0, offerHours: 48, waitlist: "coordination" as const, places: 20 };
  it("a place to offer comes before the signatures, and only if it is chosen by hand and there is one free", () => {
    const summary = { accepted: 19, toSign: 2, waiting: 3, freePlaces: 1 };
    expect(said(activity({ signUp: byChoice }, summary))).toEqual({ kind: "action", label: "Plaza por ofrecer" });
    expect(said(activity({ signUp: byChoice }, { ...summary, freePlaces: 0 }))?.label).toBe("2 firmas por llegar");
    expect(hasPlaceToOffer(activity({}, summary))).toBe(false);
  });
  it("for whoever does not manage it, it waits", () => {
    expect(said(activity({ canManage: false }, { accepted: 3, toSign: 1 }))).toEqual({ kind: "neutral", label: "1 firma por llegar" });
  });
  it("settled only if there is somebody, and nothing of what is over", () => {
    expect(said(activity({}, { accepted: 3 }))).toEqual({ kind: "done", label: "Todo firmado" });
    expect(said(activity({}))).toBeUndefined();
    expect(said(activity({}, { accepted: 3, toSign: 3 }), "2026-11-16")).toBeUndefined();
    expect(said(activity({}, { accepted: 3, toSign: 3 }), "2026-11-15")).toBeDefined();
  });
  it("a draft and a cancelled one say it, and one without sign-ups says nothing", () => {
    expect(said(activity({ status: "draft" }))?.label).toBe("Borrador");
    expect(said(activity({ status: "cancelled" }))?.kind).toBe("note");
    expect(said(activity({ signUp: undefined, signups: undefined }))).toBeUndefined();
  });
  it("the offered places are taken, but nobody has them yet", () => {
    const summary = { ...NONE, accepted: 4, authorizationPending: 2, offered: 1 };
    expect([placed(summary), taken(summary)]).toEqual([6, 7]);
  });
});

const draft = (part: Partial<ActivityDraft>): ActivityDraft => ({
  ...EMPTY_DRAFT, title: "Acampada", sectionIds: new Set([troop.id]), startDate: "2026-11-14", startTime: "09:00", endDate: "2026-11-15", endTime: "13:00", place: "Refugio", ...part,
});

describe("writing one", () => {
  it("tells the first thing that is missing, in the order of the form", () => {
    const day = { endDate: "2026-11-14" };
    const cases: [Partial<ActivityDraft>, ReturnType<typeof activityGap>][] = [
      [{}, undefined],
      [{ sectionIds: new Set(), title: "" }, "no-sections"],
      [{ sectionIds: new Set(), isForAll: true }, undefined],
      [{ title: "  " }, "no-title"],
      [{ startDate: "" }, "no-start"],
      [{ endDate: "" }, "no-end"],
      [{ endDate: "2026-11-13" }, "end-before-start"],
      [{ startTime: "" }, "no-start-time"],
      [{ startTime: "", endTime: "" }, undefined],
      [{ ...day, endTime: "09:00" }, "end-time-before-start"],
      [{ ...day, endTime: "09:30" }, undefined],
      [{ place: " " }, "no-place"],
      [{ place: "", takesSignUps: false }, undefined],
      [{ until: "2026-11-15" }, "late-until"],
      [{ until: "2026-11-14" }, undefined],
      [{ places: "0" }, "not-places"],
      [{ places: "1001" }, "not-places"],
      [{ price: "18,555" }, "not-price"],
    ];
    for (const [part, gap] of cases) expect(activityGap(draft(part)), JSON.stringify(part)).toBe(gap);
  });
  it("to publish it, it has to be in time by the group's clock", () => {
    expect(lateGap(draft({}), "2026-11-14")).toBeUndefined();
    expect(lateGap(draft({}), "2026-11-15")).toBe("started");
    expect(lateGap(draft({ takesSignUps: false }), "2026-11-15")).toBeUndefined();
    expect(lateGap(draft({}), "2026-11-16")).toBe("past");
    expect(lateGap(draft({ until: "2026-11-10" }), "2026-11-11")).toBe("past-until");
    expect(FIELD_OF.started).toBe("startDate");
  });
  it("reads a price as it is written here, and never invents one", () => {
    expect(["", "18", "18,5", "18.50", "0,05"].map(centsOf)).toEqual([0, 1800, 1850, 1850, 5]);
    expect(["-1", "18 €", "1.800,00", "99999", "x"].map(centsOf)).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });
  it("a council never takes sign-ups, whatever was marked before", () => {
    expect(newActivityOf("1", draft({ type: "council", places: "20" })).signUp).toBeUndefined();
  });
  it("sections marked and then left for everybody are not sent", () => {
    expect(newActivityOf("1", draft({ isForAll: true }))).toMatchObject({ allSections: true, sectionIds: [] });
  });
  it("what is read and saved without touching it is the same", () => {
    const one = activity({ description: "Dos días", place: "Refugio", dates: { startDate: "2026-11-14", startTime: "09:00", endDate: "2026-11-15" }, signUp: { priceCents: 1850, places: 40, until: "2026-11-10", waitlist: "coordination", offerHours: 24, authorizationDetails: "Se bañarán" } });
    expect(editOf(1, draftOf(one))).toMatchObject({ version: 1, title: one.title, description: one.description, dates: one.dates, place: one.place, signUp: one.signUp, sectionIds: [troop.id] });
    expect(withPlaces(one, "45").signUp).toEqual({ ...one.signUp, places: 45 });
    expect(withPlaces(one, "").signUp?.places).toBeUndefined();
  });
  it("there is an authorization to read only with its title, its days and its place", () => {
    expect(unsavedOf(draft({ sectionIds: new Set() }), OUTING)).toMatchObject({ activityId: OUTING, title: "Acampada", place: "Refugio" });
    for (const part of [{ title: "" }, { place: "" }, { startDate: "" }, { endDate: "2026-11-01" }, { takesSignUps: false }]) expect(unsavedOf(draft(part))).toBeUndefined();
  });
});

describe("the invented server, as the contract says", () => {
  const today = todayIn("Europe/Madrid");
  const list = (persona: PersonaId, world = newWorld()) => ask<ActivityList>("GET", LIST, { world, persona, query: { ...ahead(today) } });
  const signups = (id: string, persona: PersonaId, world = newWorld()) => ask<Signups>("GET", `${LIST}/${id}/signups`, { world, persona });
  const post = <T = Activity>(path: string, world: World, body?: unknown, persona: PersonaId = "group-coordinator") => ask<T>("POST", `${LIST}/${path}`, { world, persona, body });

  it("each one sees theirs: drafts only whoever prepares them, and the treasurer nothing", () => {
    const seen = (persona: PersonaId) => list(persona).activities;
    expect(seen("group-coordinator").map(({ id }) => id)).toContain(DRAFT);
    expect(seen("secretary").some(({ status }) => status === "draft")).toBe(false);
    expect(seen("scouter").every(({ allSections, sections }) => allSections || sections.some(({ id }) => id === troop.id))).toBe(true);
    expect(refusal(() => list("treasurer"))).toBe("forbidden");
    expect(list("section-coordinator").managesFor).toEqual({ allSections: false, sections: [troop] });
    expect(list("scouter").managesFor.sections).toEqual([]);
  });
  it("one of two sections is not managed by whoever coordinates only one", () => {
    const of = (id: string) => list("section-coordinator").activities.find((one) => one.id === id)!.canManage;
    expect([of(OUTING), of(WINDMILLS)]).toEqual([false, true]);
  });
  it("a scouter sees those of their section, the total of all, and neither the reminder nor the health", () => {
    const { signups: theirs, summary, reminder } = signups(OUTING, "scouter");
    expect(theirs.every(({ section }) => section?.id === troop.id)).toBe(true);
    expect(placed(summary)).toBeGreaterThan(withPlace(theirs).length);
    expect(reminder).toBeUndefined();
    expect(theirs.some((one) => "healthRecord" in one)).toBe(false);
    expect(signups(OUTING, "secretary").signups.some((one) => "healthRecord" in one)).toBe(false);
    expect(signups(OUTING, "group-coordinator").signups.every((one) => "healthRecord" in one)).toBe(true);
  });
  it("whoever lacks a signature goes first, and the waiting list last", () => {
    const { signups: all, summary } = signups(OUTING, "group-coordinator");
    expect(all.slice(0, summary.toSign).every(lacksSignature)).toBe(true);
    expect(inLine(signups(WINDMILLS, "group-coordinator").signups)).toHaveLength(3);
  });

  it("prepares, corrects and publishes, once each", () => {
    const world = newWorld();
    const written = draft({ startDate: addDays(today, 10), endDate: addDays(today, 11) });
    const id = uuidv7();
    const make = () => ask<Activity>("POST", LIST, { world, body: newActivityOf(id, written) });
    expect(make().status).toBe("draft");
    expect(make().version).toBe(1);
    const edited = ask<Activity>("PUT", `${LIST}/${id}`, { world, body: editOf(1, { ...written, title: "Otra" }) });
    expect(edited).toMatchObject({ title: "Otra", version: 2 });
    expect(refusal(() => post(`${id}/publish`, world, { version: 1 }))).toBe("activity-changed");
    expect(post(`${id}/publish`, world, { version: 2 }).status).toBe("published");
    expect(refusal(() => ask("PUT", `${LIST}/${id}`, { world, body: editOf(3, { ...written, type: "camp" }) }))).toBe("activity-field-fixed");
    const late = draftOf(edited);
    expect(refusal(() => ask("POST", LIST, { world, persona: "section-coordinator", body: newActivityOf(uuidv7(), { ...late, isForAll: true }) }))).toBe("forbidden");
  });
  it("a new place asks for the signatures again, a new title does not, and it says so before", () => {
    const world = newWorld();
    const read = () => ask<Activity>("GET", `${LIST}/${OUTING}`, { world });
    const before = read();
    const preview = (part: Partial<ActivityDraft>) =>
      post<Schemas["UnsavedActivityAuthorizationPreview"]>("authorization-preview", world, unsavedOf({ ...draftOf(before), ...part }, OUTING)).signaturesToRepeat;
    expect(preview({ title: "Acampada de primavera" })).toBe(0);
    const again = preview({ place: "Otro refugio" });
    expect(again).toBeGreaterThan(0);
    ask("PUT", `${LIST}/${OUTING}`, { world, body: editOf(before.version, { ...draftOf(before), place: "Otro refugio" }) });
    expect(read().signups!.toSign).toBe(before.signups!.toSign + again);
    expect(placed(read().signups!)).toBe(placed(before.signups!));
  });
  it("never fewer places than those taken, and of a cancelled or past one nothing changes", () => {
    const world = newWorld();
    const read = (id: string) => ask<Activity>("GET", `${LIST}/${id}`, { world });
    const save = (id: string, places: string) => () => ask("PUT", `${LIST}/${id}`, { world, body: withPlaces(read(id), places) });
    expect(refusal(save(OUTING, "5"))).toBe("activity-places-taken");
    expect(refusal(save(PAST, "50"))).toBe("activity-finished");
    expect(refusal(() => post(`${CANCELLED}/remind`, world))).toBe("activity-cancelled");
  });
  it("a place is offered once to whoever is chosen, and no more than there are", () => {
    const world = newWorld();
    const line = () => inLine(signups(WINDMILLS, "group-coordinator", world).signups);
    const [first, second] = line();
    const offer = (one: Signup) => () => post<Signup>(`${WINDMILLS}/signups/${one.id}/offer`, world);
    expect(offer(first!)().status).toBe("place-offered");
    expect(offer(first!)().offeredUntil).toBeDefined();
    expect(refusal(offer(second!))).toBe("activity-full");
    expect(line().filter(({ status }) => status === "place-offered")).toHaveLength(1);
  });
  it("reminds each family once a day", () => {
    const world = newWorld();
    const { families } = signups(OUTING, "group-coordinator", world).reminder!;
    const remind = () => post<Schemas["ActivityReminderResult"]>(`${OUTING}/remind`, world);
    expect(remind()).toEqual({ reminded: families, alreadyRemindedToday: 0 });
    expect(remind()).toEqual({ reminded: 0, alreadyRemindedToday: families });
    expect(signups(OUTING, "group-coordinator", world).reminder!.families).toBe(0);
  });
  it("a scouter signs up those of their section, once, and nobody else does", () => {
    const world = newWorld();
    const whom = (persona: PersonaId) => ask<{ members: Candidate[] }>("GET", `${LIST}/${OUTING}/signup-candidates`, { world, persona }).members;
    expect(whom("group-coordinator")).toEqual([]);
    const [first] = whom("scouter");
    expect(first!.section.id).toBe(troop.id);
    const body = { id: uuidv7(), memberId: first!.id };
    const signUp = (persona: PersonaId) => () => post<Signup>(`${OUTING}/signups`, world, body, persona);
    expect(refusal(signUp("secretary"))).toBe("forbidden");
    expect(signUp("scouter")()).toMatchObject({ status: "authorization-pending", origin: "kraal", authorization: "to-sign" });
    expect(signUp("scouter")().id).toBe(body.id);
    expect(whom("scouter").map(({ id }) => id)).not.toContain(first!.id);
  });
  it("a draft that is discarded is gone, and one published is seen as cancelled", () => {
    const world = newWorld();
    post(`${DRAFT}/cancel`, world);
    expect(refusal(() => ask("GET", `${LIST}/${DRAFT}`, { world }))).toBe("not-found");
    expect(post(`${OUTING}/cancel`, world).status).toBe("cancelled");
    expect(list("secretary", world).activities.find(({ id }) => id === OUTING)!.status).toBe("cancelled");
  });
});
