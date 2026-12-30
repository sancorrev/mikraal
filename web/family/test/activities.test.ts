import { t as text } from "@mikraal/common/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AttemptIds, choicesOf } from "@/lib/activities/attempt";
import { addDays, daysOf, isDay, monthTitle, shortTime, span, spanSentence, timeSentence, todayIn, untilMoment } from "@/lib/activities/days";
import { asks, calendarDetail, calendarPlace, calendarState, candidates, isForHome, kindAndWho, memberState, price } from "@/lib/activities/describe";
import { whyNot } from "@/lib/activities/errors";
import { blanksOf, byDay, byMonth, dayToShow, daysOfMonth, lastOf, moveMonth, onDay } from "@/lib/activities/month";
import type { ActivityMember, CalendarActivity, CalendarMember } from "@/lib/activities/types";
import type { Translate } from "@/lib/health/describe";
import { ApiError } from "@/lib/http";

const t: Translate = (key, values) => text(key, "es-ES", values);
const es = "es-ES";
const MADRID = "Europe/Madrid";
/** The spaces that do not break are of the look, not of what is said. */
const said = (s: string | undefined) => s?.replaceAll("\u00a0", " ");
const outing = { startDate: "2026-11-14", startTime: "09:00", endDate: "2026-11-15", endTime: "13:00" };
const oneDay = { startDate: "2026-11-28", startTime: "09:00", endDate: "2026-11-28", endTime: "18:00" };

const CUBS = { id: "cubs", name: "Manada", type: "cubs" } as unknown as CalendarActivity["sections"][number];
const TROOP = { id: "troop", name: "Tropa", type: "troop" } as unknown as CalendarActivity["sections"][number];
const who = (name: string, more: Partial<CalendarMember> = {}): CalendarMember => ({ id: name, name, isMe: false, canSignUp: true, ...more });
const activity = (more: Partial<CalendarActivity> = {}): CalendarActivity => ({
  id: "a", version: 1, type: "outing", status: "published", title: "Acampada", allSections: false, sections: [CUBS, TROOP], dates: outing, takesSignups: true,
  signUp: { open: true, until: "2026-11-10" }, members: [who("Nora"), who("Mario")], ...more,
});
const state = (more: Partial<CalendarActivity>) => {
  const s = calendarState(t, es, activity(more));
  return [s.tone, said(s.text)];
};

/** The phone is where the group is, but where a test says otherwise. */
beforeEach(() => void vi.stubEnv("TZ", MADRID));
afterEach(() => void vi.unstubAllEnvs());

describe("when it is", () => {
  it("says a span as short as it can be without doubt", () => {
    expect(said(span(t, es, outing))).toBe("Sáb 14 a dom 15 nov");
    expect(said(span(t, es, { startDate: "2026-11-28", endDate: "2026-12-01" }))).toBe("Sáb 28 nov a mar 1 dic");
    expect(said(span(t, es, oneDay))).toBe("Sáb 28 nov");
    expect(said(spanSentence(t, es, outing))).toBe("del sáb 14 al dom 15 de noviembre");
    expect(said(spanSentence(t, es, oneDay))).toBe("el sáb 28 de noviembre");
  });
  it("says the time by what it is", () => {
    expect(timeSentence(t, es, outing, MADRID, "trip")).toBe("Sale el sábado a las 9:00 y vuelve el domingo a las 13:00");
    expect(timeSentence(t, es, oneDay, MADRID, "trip")).toBe("De 9:00 a 18:00");
    expect(timeSentence(t, es, oneDay, MADRID, "cancelled")).toBe("Iba a ser de 9:00 a 18:00");
    expect(timeSentence(t, es, { startDate: "2026-11-28", endDate: "2026-11-28" }, MADRID, "other")).toBe("");
  });
  it("on a phone with another time, says whose it is", () => {
    vi.stubEnv("TZ", "Atlantic/Canary");
    expect(timeSentence(t, es, oneDay, MADRID, "trip")).toBe("De 9:00 a 18:00, hora del grupo");
    expect(said(untilMoment(t, es, "2026-11-06T17:00:00Z", MADRID, new Date("2026-11-05T18:30:00Z")))).toBe("Hasta mañana, vie 6 nov, a las 18:00, hora del grupo");
  });
  it("with a week or more, a weekday alone would be either of two", () => {
    expect(said(timeSentence(t, es, { ...outing, endDate: "2026-11-21" }, MADRID, "trip"))).toContain("sáb 14 nov");
  });
  it("in the list, the hours or how many days", () => {
    expect(shortTime(t, oneDay)).toBe("9:00 a 18:00");
    expect(shortTime(t, outing)).toBe("2 días");
    expect(shortTime(t, { startDate: "2026-11-20", startTime: "18:30", endDate: "2026-11-20" })).toBe("18:30");
    expect(daysOf({ startDate: "2026-12-26", endDate: "2027-01-02" })).toBe(8);
  });
  it("counts the days by the clock of the group, over a change of time and of year", () => {
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    const night = new Date("2026-11-05T23:30:00Z");
    expect(todayIn(MADRID, night)).toBe("2026-11-06");
    expect(todayIn("Atlantic/Canary", night)).toBe("2026-11-05");
  });
  it("an offer says until when, by the clock of the group", () => {
    const now = new Date("2026-11-05T18:30:00Z");
    expect(said(untilMoment(t, es, "2026-11-06T17:00:00Z", MADRID, now))).toBe("Hasta mañana, vie 6 nov, a las 18:00");
    expect(said(untilMoment(t, es, "2026-11-05T21:00:00Z", MADRID, now))).toMatch(/^Hasta hoy, jue 5 nov, a las 22:00/);
    expect(said(untilMoment(t, es, "2026-11-09T17:00:00Z", MADRID, now))).toContain("lun 9 nov");
  });
  it("only a real day is taken from the address", () => {
    expect(["2026-11-14", "2026-02-30", "2026-11", "javascript:alert(1)", null].map(isDay)).toEqual([true, false, false, false, false]);
  });
});

describe("what the calendar says of each activity", () => {
  it("first what waits for an answer, then who goes, then until when", () => {
    expect(state({})).toEqual(["open", "Plazo hasta el 10 nov"]);
    expect(state({ members: [who("Nora", { signupStatus: "accepted", authorization: "signed" }), who("Mario")] })).toEqual(["open", "Nora tiene plaza"]);
    expect(state({ members: [who("Nora", { signupStatus: "accepted", authorization: "to-sign-again" }), who("Mario", { signupStatus: "accepted", authorization: "signed" })] })).toEqual(["asks", "Falta firmar otra vez"]);
    expect(state({ members: [who("Nora", { signupStatus: "accepted", authorization: "to-sign-again" }), who("Mario", { signupStatus: "authorization-pending", authorization: "to-sign" })] })).toEqual(["asks", "Falta tu firma"]);
    expect(state({ members: [who("Nora", { signupStatus: "place-offered" }), who("Mario", { signupStatus: "authorization-pending" })] })).toEqual(["asks", "Hay una plaza para Nora"]);
  });
  it("asks nothing of whoever cannot sign, nor of what was cancelled or is closed", () => {
    expect(asks({ canSignUp: false, status: "place-offered" })).toBeUndefined();
    expect(state({ members: [who("Nora", { canSignUp: false })] })[0]).toBe("plain");
    expect(state({ status: "cancelled", members: [who("Nora", { signupStatus: "accepted", authorization: "to-sign-again" })] })).toEqual(["plain", "Cancelada"]);
    expect(state({ signUp: { open: false } })).toEqual(["plain", undefined]);
  });
  it("opens where it is answered only if there is something to answer", () => {
    const offered = activity({ members: [who("Nora", { signupStatus: "place-offered" })] });
    expect(calendarPlace(offered, calendarState(t, es, offered))).toBe("/calendario/a/firmar");
    expect(calendarPlace(activity(), calendarState(t, es, activity()))).toBe("/calendario/a");
  });
  it("with one section says whose it is, with several which ones", () => {
    expect(calendarDetail(t, es, activity({ sections: [CUBS], dates: oneDay, members: [who("Mario")] }))).toBe("Mario · 9:00 a 18:00");
    expect(calendarDetail(t, es, activity())).toBe("Manada y Tropa · 2 días");
    expect(calendarDetail(t, es, activity({ allSections: true, sections: [], dates: { startDate: "2026-11-20", startTime: "18:30", endDate: "2026-11-20" } }))).toBe("Todo el grupo · 18:30");
    expect(calendarDetail(t, es, activity({ sections: [TROOP], dates: oneDay, members: [who("Sofía", { isMe: true })] }))).toBe("Tú · 9:00 a 18:00");
  });
});

describe("what an activity says of each one", () => {
  const member = (more: Partial<ActivityMember> = {}): ActivityMember => ({ id: "n", name: "Nora", isMe: false, called: true, canSignUp: true, whoCanSign: ["Carla Molina Ruiz"], ...more });
  const signup = (status: NonNullable<ActivityMember["signup"]>["status"], authorization?: "signed" | "to-sign" | "to-sign-again") => ({ id: "s", activityId: "a", memberId: "n", status, authorization, complete: false, canCancel: true });
  const says = (more: Partial<ActivityMember>) => said(memberState(t, es, member(more), activity({ sections: [TROOP] })).text);

  it("how each one is", () => {
    expect(says({})).toBe("Aún no va");
    expect(says({ called: false, canSignUp: false })).toBe("Es solo para Tropa");
    expect(says({ signup: signup("accepted", "signed") })).toBe("Tiene plaza");
    expect(says({ signup: signup("waiting") })).toBe("En lista de espera");
    expect(says({ signup: signup("cancelled") })).toBe("Aún no va");
  });
  it("who has to sign, if it is not this account", () => {
    expect(says({ canSignUp: false, whoCanSign: ["Luis Herrero"], signup: signup("authorization-pending", "to-sign") })).toContain("Luis Herrero");
    expect(says({ signup: signup("authorization-pending", "to-sign") })).toBe("Falta tu firma");
  });
  it("only who is called, can be signed up and is not in it yet can be chosen", () => {
    const members = [member({ id: "1" }), member({ id: "2", canSignUp: false }), member({ id: "3", called: false }), member({ id: "4", signup: signup("waiting") }), member({ id: "5", signup: signup("cancelled") })];
    expect(candidates({ signUp: { open: true, priceCents: 0, full: false }, members }).map((m) => m.id)).toEqual(["1", "5"]);
    expect(candidates({ signUp: { open: false, closedReason: "deadline-passed", priceCents: 0, full: false }, members })).toEqual([]);
  });
  it("what kind it is and for whom", () => {
    expect(kindAndWho(t, es, activity())).toBe("Salida de Manada y Tropa");
    expect(kindAndWho(t, es, activity({ type: "camp" }))).toBe("Campamento de Manada y Tropa");
    expect(kindAndWho(t, es, activity({ type: "meeting", sections: [TROOP] }))).toBe("Tropa");
  });
  it("the price, with cents only if there are", () => {
    expect([1800, 650, 120000].map((c) => said(price(es, c)))).toEqual(["18 €", "6,50 €", "1200 €"]);
  });
});

describe("what comes next, in the home", () => {
  const cancelled = (part: Partial<CalendarActivity>) => isForHome(activity({ status: "cancelled", ...part }));
  it("a cancelled one is there for whoever was going, and takes no place of the others", () => {
    expect(isForHome(activity({}))).toBe(true);
    expect(cancelled({ takesSignups: true, members: [who("Nora")] })).toBe(false);
    expect(cancelled({ takesSignups: true, members: [who("Nora"), who("Mario", { signupStatus: "cancelled" })] })).toBe(true);
    expect(cancelled({ takesSignups: true, members: [who("Nora", { signupStatus: "declined" })] })).toBe(false);
  });
  it("without sign-ups everybody was going: it is always said", () => {
    expect(cancelled({ takesSignups: false, members: [who("Nora")] })).toBe(true);
  });
});

describe("the month", () => {
  const list = [activity({ id: "trip" }), activity({ id: "sale", status: "cancelled", dates: { startDate: "2026-11-13", endDate: "2026-11-13" } })];
  it("starts on Monday and has its own days", () => {
    expect([blanksOf("2026-11"), blanksOf("2026-06"), lastOf("2028-02"), moveMonth("2026-12", 1), moveMonth("2027-01", -1)]).toEqual([6, 0, "2028-02-29", "2027-01", "2026-12"]);
    expect(daysOfMonth("2026-11", [])).toHaveLength(30);
  });
  it("marks the day it starts, follows it the next ones, and leaves out what was cancelled", () => {
    const days = daysOfMonth("2026-11", list);
    expect(days.filter((d) => d.starts.length > 0).map((d) => d.day)).toEqual(["2026-11-14"]);
    expect(days.filter((d) => d.goesOn).map((d) => d.day)).toEqual(["2026-11-15"]);
    // It is still said when that day is opened.
    expect(onDay(list, "2026-11-13").map((a) => a.id)).toEqual(["sale"]);
    expect(onDay(list, "2026-11-15").map((a) => a.id)).toEqual(["trip"]);
  });
  it("opens the next day with something, or the first of another month", () => {
    expect(dayToShow("2026-11", "2026-11-05", list)).toBe("2026-11-14");
    expect(dayToShow("2026-11", "2026-11-20", list)).toBe("2026-11-20");
    expect(dayToShow("2026-12", "2026-11-05", list)).toBe("2026-12-01");
  });
  it("in the list, what already started is under today", () => {
    const days = byDay([activity({ id: "camp", dates: { startDate: "2026-10-30", endDate: "2026-11-08" } }), activity({ id: "today", dates: { startDate: "2026-11-05", endDate: "2026-11-05" } }), activity({ id: "next", dates: { startDate: "2027-01-09", endDate: "2027-01-09" } })], "2026-11-05");
    expect(days.map((d) => [d.day, d.activities.map((a) => a.id)])).toEqual([["2026-11-05", ["camp", "today"]], ["2027-01-09", ["next"]]]);
    expect(byMonth(days).map((m) => monthTitle(es, m.month, "2026-11-05"))).toEqual(["Noviembre", "Enero 2027"]);
  });
});

describe("asking for it again", () => {
  it("the same thing has the same id, and another one its own", () => {
    const ids = new AttemptIds();
    expect(ids.of("signup", "nora")).toBe(ids.of("signup", "nora"));
    expect(ids.of("signup", "nora")).not.toBe(ids.of("signup", "mario"));
    expect(ids.of("signup", "nora")).not.toBe(ids.of("waitlist", "nora"));
  });
  it("offers every way of filling the places that are left", () => {
    expect(choicesOf(["a", "b", "c"], 2)).toEqual([["a", "b"], ["a", "c"], ["b", "c"]]);
    expect(choicesOf(["a", "b"], 1)).toEqual([["a"], ["b"]]);
  });
  it("tells what has to be read again from what can be tried again", () => {
    const failed = (status: number, code: string) => new ApiError(code, status);
    expect(whyNot(failed(409, "text-version-outdated"))).toEqual({ changed: true, why: "sign.changed" });
    expect(whyNot(failed(409, "activity-offer-expired"))).toEqual({ changed: true, why: "answer.expired" });
    expect(whyNot(failed(503, "unavailable")).changed).toBe(false);
  });
});
