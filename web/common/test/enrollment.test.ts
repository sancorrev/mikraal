import { describe, expect, it } from "vitest";
import { ageInRound, daysInMonth, formatDate, parseDate, roundStartYear, sectionFor, withParts } from "../src/enrollment";

const SECTIONS = [
  { type: "squirrels", name: "Ardillas", minAge: 4, maxAge: 5 },
  { type: "beavers", name: "Castores", minAge: 6, maxAge: 7 },
  { type: "cubs", name: "Manada", minAge: 8, maxAge: 11 },
  { type: "troop", name: "Tropa", minAge: 12, maxAge: 14 },
  { type: "ventures", name: "Esculta", minAge: 15, maxAge: 16 },
  { type: "rovers", name: "Clan", minAge: 17, maxAge: 21 },
];

describe("section of the round (package 04, S45)", () => {
  it("reads the start year of the round", () => {
    expect(roundStartYear("2026–27")).toBe(2026);
    expect(roundStartYear(undefined)).toBeUndefined();
  });
  it("born in 2014, round 2026–27: 12 years, troop", () => {
    expect(ageInRound("2026–27", 2014)).toBe(12);
    expect(sectionFor(SECTIONS, "2026–27", 2014)?.type).toBe("troop");
  });
  it("born in 2023: no section, so the waiting list, without error", () => {
    expect(sectionFor(SECTIONS, "2026–27", 2023)).toBeUndefined();
  });
  it("goes by birth year, not by birthday", () => {
    expect(sectionFor(SECTIONS, "2026–27", 2005)?.type).toBe("rovers");
    expect(sectionFor(SECTIONS, "2026–27", 2004)).toBeUndefined();
  });
  it("a group without that section sends it to the waiting list", () => {
    expect(sectionFor(SECTIONS.slice(1, 5), "2026–27", 2022)).toBeUndefined();
  });
});

describe("dates of the wheel", () => {
  it("knows the days of each month, leap years included", () => {
    expect(daysInMonth(2014, 5)).toBe(31);
    expect(daysInMonth(2014, 4)).toBe(30);
    expect(daysInMonth(2016, 2)).toBe(29);
    expect(daysInMonth(2015, 2)).toBe(28);
  });
  it("shrinks the day when the month or year has fewer", () => {
    expect(withParts({ year: 2014, month: 3, day: 31 }, { month: 4 })).toEqual({ year: 2014, month: 4, day: 30 });
    expect(withParts({ year: 2016, month: 2, day: 29 }, { year: 2015 })).toEqual({ year: 2015, month: 2, day: 28 });
  });
  it("reads and writes ISO dates, and refuses ones that do not exist", () => {
    expect(parseDate("2014-05-14")).toEqual({ year: 2014, month: 5, day: 14 });
    expect(formatDate({ year: 2014, month: 5, day: 4 })).toBe("2014-05-04");
    expect(parseDate("2015-02-29")).toBeUndefined();
    expect(parseDate("14/05/2014")).toBeUndefined();
  });
});
