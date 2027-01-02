import type { Status } from "@/components/StatusChip";
import { addDays, clock, dayOf, shortDay } from "../activities/days";
import type { Locale, Translate } from "../i18n";
import type { Announcement, AnnouncementStatus, Attachment, SentNotice } from "./types";

type Whom = Pick<Announcement, "allSections" | "sections">;
/** «Manada y Tropa» or «todo el grupo», in the middle of a sentence. */
export const whomIn = (t: Translate, { allSections, sections }: Whom, locale: Locale) =>
  allSections ? t("activities.for.group") : new Intl.ListFormat(locale, { type: "conjunction" }).format(sections.map(({ name }) => name));
/** The same, to start with. */
export function whom(t: Translate, announcement: Whom, locale: Locale) {
  const text = whomIn(t, announcement, locale);
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** «sáb 7 nov, 9:00», of a time by the group's clock: `2026-11-07T09:00`. */
export const localMoment = (at: string, locale: Locale) => `${shortDay(at.slice(0, 10), locale)}, ${clock(at.slice(11, 16))}`;
/** What time it is in the group, written like that. */
export function clockIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short", timeZone }).format(now).replace(" ", "T");
}

export function announcementState(t: Translate, { status, pinned, publishAt }: Pick<Announcement, "status" | "pinned" | "publishAt">, locale: Locale): Status {
  switch (status) {
    case "draft":
      return { kind: "action", label: t("board.state.draft") };
    case "scheduled":
      return { kind: "neutral", label: t("board.state.scheduled"), detail: publishAt && localMoment(publishAt, locale) };
    case "published":
      return pinned ? { kind: "done", label: t("board.state.pinned") } : { kind: "note", label: t("board.state.over") };
    case "withdrawn":
      return { kind: "note", label: t("board.state.withdrawn") };
  }
}

export const STATUSES = ["draft", "scheduled", "published", "withdrawn"] as const satisfies readonly AnnouncementStatus[];

/** What is still to come, the soonest first; then what went by, the latest first. */
export const byDay = <One extends Pick<Announcement, "date">>(all: readonly One[], today: string): One[] => [
  ...all.filter(({ date }) => date >= today).sort((a, b) => a.date.localeCompare(b.date)),
  ...all.filter(({ date }) => date < today).sort((a, b) => b.date.localeCompare(a.date)),
];

/** «A las 9:00», «De 9:00 a 13:00»; without a time there is nothing to say. */
export function hours(t: Translate, { startTime, endTime }: Pick<Announcement, "startTime" | "endTime">): string | undefined {
  if (!startTime) return undefined;
  return endTime ? t("activities.hours.sameDay", { start: clock(startTime), end: clock(endTime) }) : t("board.at", { time: clock(startTime) });
}

/** «PDF, 240 KB». */
export function fileKind(t: Translate, { mimeType, size }: Pick<Attachment, "mimeType" | "size">, locale: Locale): string {
  const isBig = size >= 1_000_000;
  const amount = new Intl.NumberFormat(locale, { maximumFractionDigits: isBig ? 1 : 0 }).format(Math.max(1, size / (isBig ? 1_000_000 : 1000)));
  return t("board.file.kind", { kind: t(mimeType === "application/pdf" ? "board.file.pdf" : "board.file.picture"), size: `${amount} ${isBig ? "MB" : "KB"}` });
}


export const personName = (person: { name: string; surnames: string } | undefined) => person && `${person.name} ${person.surnames}`;

/** Of those it was sent to. Whoever joined later can read it too, and nobody reads more than there is. */
export const readOf = ({ read, recipients }: Pick<SentNotice, "read" | "recipients">) => ({ read: Math.min(read, recipients), recipients });

/** «Hoy, 18:10», «Ayer, 21:15», «mié 4 nov, 19:03», in the group's time zone. */
export function when(t: Translate, moment: string, { today, timeZone }: { today: string; timeZone: string }, locale: Locale): string {
  const day = dayOf(moment, timeZone);
  const time = clock(clockIn(timeZone, new Date(moment)).slice(11, 16));
  if (day === today) return t("when.today", { time });
  if (day === addDays(today, -1)) return t("when.yesterday", { time });
  const isThisYear = day.slice(0, 4) === today.slice(0, 4);
  return t("when.day", { day: isThisYear ? shortDay(day, locale) : `${shortDay(day, locale)} ${day.slice(0, 4)}`, time });
}
