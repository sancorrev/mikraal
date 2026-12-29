import { documentLanguage, type Locale, type MessageKey } from "@mikraal/common/i18n";
import { isToday, momentZone, timeOfDay, weekdayDate, weekdayDateYear } from "../dates";
import { capital } from "../health/describe";
import { joinNames } from "../people";
import type { AnnouncementAttachment, AnnouncementCalendar, FamilyAnnouncement, FamilyNotice } from "./types";

type T = (key: MessageKey, values?: Record<string, string | number>) => string;

/** Those it reaches: «Tropa y Manada», or the whole group. */
export const audience = (t: T, locale: Locale, a: Pick<FamilyAnnouncement, "allSections" | "sections">) =>
  a.allSections ? t("notices.wholeGroup") : joinNames(locale, a.sections.map((s) => s.name));

/** It still has to be confirmed: never done, or done with another content. */
export const needsConfirming = (a: Pick<FamilyAnnouncement, "confirmationRequested" | "confirmedAt" | "changedSinceConfirmed">) =>
  a.confirmationRequested && (!a.confirmedAt || a.changedSinceConfirmed);

/** «Tienes 2 sin leer.» */
export const unreadText = (t: T, count: number) => t(count === 0 ? "notices.unreadNone" : count === 1 ? "notices.unreadOne" : "notices.unreadMany", { count });

/** «Hoy, jue 5 nov», or only the day, in the device's zone: the contract does not give the group's in a notice. */
export function dayTitle(t: T, locale: Locale, at: string) {
  const day = weekdayDate(locale, at);
  return isToday(at) ? t("notices.today", { when: day }) : capital(day, locale);
}
/** «Hoy, 18:10» or «Mar 3 nov, 17:32». */
export function momentText(t: T, locale: Locale, at: string) {
  const time = timeOfDay(locale, at);
  return isToday(at) ? t("notices.today", { when: time }) : `${capital(weekdayDate(locale, at), locale)}, ${time}`;
}

const dayOf = (at: string) => new Date(at).toDateString();
/** Those of the same day together, in the order they came. */
export function byDay(notices: readonly FamilyNotice[]): FamilyNotice[][] {
  const days: FamilyNotice[][] = [];
  for (const n of notices) {
    const last = days.at(-1);
    if (last && dayOf(last[0]!.sentAt) === dayOf(n.sentAt)) last.push(n);
    else days.push([n]);
  }
  return days;
}

/** What somebody wrote, by paragraphs. Its line breaks stay. */
export const paragraphsOf = (text: string) => text.split(/\r?\n\s*\n/).map((p) => p.trim()).filter(Boolean);

const ENOUGH = 72;
/** How a text starts, without cutting a word. */
export function startOf(text: string) {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= ENOUGH) return line;
  const cut = line.slice(0, ENOUGH + 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1)).replace(/[\s.,;:]+$/, "")}…`;
}

/** «Sáb 14 nov 2026». */
export const announcementDay = (locale: Locale, { date }: AnnouncementCalendar) =>
  capital(weekdayDateYear(locale, date), locale);

/** «De 17:30 a 19:00», by the group's clock, and saying so if it is not the device's. */
export function announcementTime(t: T, locale: Locale, { allDay, startsAt, endsAt, timeZone }: AnnouncementCalendar) {
  if (allDay || !startsAt) return "";
  const start = timeOfDay(locale, startsAt, timeZone);
  const time = endsAt ? t("notices.fromTo", { start, end: timeOfDay(locale, endsAt, timeZone) }) : t("notices.at", { time: start });
  return timeOfDay(locale, startsAt, momentZone()) === start ? time : t("notices.groupClock", { time });
}

/** «PDF · 240 KB». */
export function fileText(t: T, locale: Locale, { mimeType, size }: AnnouncementAttachment) {
  const big = size >= 1_000_000;
  const number = new Intl.NumberFormat(documentLanguage(locale), { maximumFractionDigits: big ? 1 : 0 }).format(Math.max(size / (big ? 1_000_000 : 1000), big ? 0 : 1));
  return `${t(mimeType === "application/pdf" ? "notices.pdf" : "notices.image")} · ${number}\u00a0${big ? "MB" : "KB"}`;
}
