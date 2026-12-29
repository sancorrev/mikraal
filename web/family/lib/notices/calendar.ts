import type { AnnouncementCalendar } from "./types";

/**
 * «Añadir al calendario»: the event as an iCalendar file (RFC 5545), made at the moment and never kept. What a person
 * wrote goes escaped, so it cannot add lines of its own.
 */
const written = (text: string) => text.replace(/\\/g, "\\\\").replace(/([;,])/g, "\\$1").replace(/\r\n|\r|\n/g, "\\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
const day = (iso: string) => iso.replaceAll("-", "");
const nextDay = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const moment = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");

/** No line longer than 75 bytes: the rest goes on in the next one, after a space. */
function folded(line: string) {
  const bytes = new TextEncoder();
  const parts: string[] = [];
  let part = "";
  for (const c of line) {
    if (bytes.encode(part + c).length > (parts.length === 0 ? 75 : 74)) {
      parts.push(part);
      part = "";
    }
    part += c;
  }
  return [...parts, part].join("\r\n ");
}

export function calendarFile(id: string, version: number, { title, allDay, date, startsAt, endsAt, place }: AnnouncementCalendar, now = new Date()): string {
  const when = allDay || !startsAt
    ? [`DTSTART;VALUE=DATE:${day(date)}`, `DTEND;VALUE=DATE:${day(nextDay(date))}`]
    : [`DTSTART:${moment(startsAt)}`, ...(endsAt ? [`DTEND:${moment(endsAt)}`] : [])];
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//mikraal//familias//ES", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${id}@mikraal`, `SEQUENCE:${version}`, `DTSTAMP:${moment(now.toISOString())}`, ...when, `SUMMARY:${written(title)}`,
    ...(place ? [`LOCATION:${written(place)}`] : []),
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(folded).join("\r\n");
}

/** Gives the file to the phone, which opens it with its own calendar. Its name says nothing of what it is about. */
export function addToCalendar(...event: Parameters<typeof calendarFile>) {
  const url = URL.createObjectURL(new Blob([calendarFile(...event)], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "evento.ics";
  link.click();
  // Some browsers read it after this turn.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
