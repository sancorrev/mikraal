import { t as text, type MessageKey } from "@mikraal/common/i18n";
import { describe, expect, it } from "vitest";
import { calendarFile } from "@/lib/notices/calendar";
import { announcementTime, byDay, fileText, needsConfirming, paragraphsOf, startOf } from "@/lib/notices/describe";
import type { AnnouncementCalendar, FamilyNotice } from "@/lib/notices/types";

const t = (key: MessageKey, values?: Record<string, string | number>) => text(key, "es-ES", values);
const NOW = new Date("2026-11-05T18:00:00Z");
const event = (changes: Partial<AnnouncementCalendar> = {}): AnnouncementCalendar => ({ title: "Acampada", allDay: true, date: "2026-12-31", timeZone: "Atlantic/Canary", ...changes });
const lines = (e: AnnouncementCalendar) => calendarFile("one", 3, e, NOW).split("\r\n");

describe("the calendar file", () => {
  it("lasts the whole day when there is no time, also over the end of the year", () => {
    expect(lines(event())).toEqual(expect.arrayContaining(["DTSTART;VALUE=DATE:20261231", "DTEND;VALUE=DATE:20270101", "UID:one@mikraal", "SEQUENCE:3", "DTSTAMP:20261105T180000Z", "SUMMARY:Acampada"]));
  });
  it("carries the exact moment, and no end that nobody said", () => {
    const timed = lines(event({ allDay: false, startsAt: "2026-12-31T17:30:00Z" }));
    expect(timed).toContain("DTSTART:20261231T173000Z");
    expect(timed.join("\n")).not.toContain("DTEND");
    expect(lines(event({ allDay: false, startsAt: "2026-12-31T17:30:00Z", endsAt: "2026-12-31T19:00:00Z" }))).toContain("DTEND:20261231T190000Z");
  });
  it("what a person wrote cannot add lines of its own", () => {
    const written = lines(event({ title: "Uno, dos; tres\\\r\nATTACH:https://example.com\nEND:VEVENT", place: "Local\rBEGIN:VALARM" }));
    expect(written.filter((l) => /^(ATTACH|BEGIN:VALARM)/.test(l))).toEqual([]);
    expect(written.filter((l) => l === "END:VEVENT")).toHaveLength(1);
    expect(written).toContain("SUMMARY:Uno\\, dos\\; tres\\\\\\nATTACH:https://example.com\\nEND:VEVENT");
  });
  it("no line is longer than 75 bytes and nothing is lost", () => {
    const title = "Acampada de otoño con muchísimas niñas y niños 🏕️ ".repeat(5).trim();
    const file = calendarFile("one", 1, event({ title }), NOW);
    for (const line of file.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(file.replaceAll("\r\n ", "")).toContain(`SUMMARY:${title}`);
  });
});

describe("how it is told", () => {
  it("the time is the group's, and it says so when the phone is in another zone", () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const there = zone === "Asia/Tokyo" ? "Atlantic/Canary" : "Asia/Tokyo";
    const at = { allDay: false, startsAt: "2026-11-20T17:30:00Z", endsAt: "2026-11-20T19:00:00Z" };
    expect(announcementTime(t, "es-ES", event({ ...at, timeZone: zone }))).not.toContain("hora del grupo");
    expect(announcementTime(t, "es-ES", event({ ...at, timeZone: there }))).toBe(there === "Asia/Tokyo" ? "De 02:30 a 04:00, hora del grupo" : "De 17:30 a 19:00, hora del grupo");
    expect(announcementTime(t, "es-ES", event())).toBe("");
  });
  it("only what is asked for and not confirmed as it is now has to be confirmed", () => {
    const asked = { confirmationRequested: true, changedSinceConfirmed: false };
    expect(needsConfirming(asked)).toBe(true);
    expect(needsConfirming({ ...asked, confirmedAt: "2026-11-05T18:00:00Z" })).toBe(false);
    expect(needsConfirming({ confirmationRequested: true, confirmedAt: "2026-11-05T18:00:00Z", changedSinceConfirmed: true })).toBe(true);
    expect(needsConfirming({ ...asked, confirmationRequested: false })).toBe(false);
  });
  it("the start of a text never cuts a word", () => {
    expect(startOf("Corto.\n\nY ya.")).toBe("Corto. Y ya.");
    const long = startOf("Vamos a montar las patrullas nuevas, así que conviene llegar a la hora. Terminamos a las 13:00, en el mismo sitio.");
    expect(long).toBe("Vamos a montar las patrullas nuevas, así que conviene llegar a la hora…");
  });
  it("paragraphs keep their own line breaks", () => expect(paragraphsOf("Uno\ndos\r\n\r\n\n<b>tres</b>")).toEqual(["Uno\ndos", "<b>tres</b>"]));
  it("the size of a file", () => {
    expect(fileText(t, "es-ES", { id: "1", name: "x", mimeType: "application/pdf", size: 240_000 })).toBe("PDF · 240\u00a0KB");
    expect(fileText(t, "es-ES", { id: "1", name: "x", mimeType: "image/png", size: 1_100_000 })).toBe("Imagen · 1,1\u00a0MB");
    expect(fileText(t, "es-ES", { id: "1", name: "x", mimeType: "application/pdf", size: 12 })).toBe("PDF · 1\u00a0KB");
  });
  it("those of one day go together", () => {
    const at = (sentAt: string) => ({ id: sentAt, sentAt }) as FamilyNotice;
    expect(byDay([at("2026-11-05T12:00:00"), at("2026-11-05T09:00:00"), at("2026-11-04T09:00:00")]).map((d) => d.length)).toEqual([2, 1]);
  });
});
