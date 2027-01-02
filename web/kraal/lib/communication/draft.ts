import { sameSections } from "../sections";
import type { Announcement, AnnouncementEdit, Attachment, NewAnnouncement, WritesFor } from "./types";

/** Limits of the contract. */
export const LENGTHS = { title: 120, text: 4000, place: 200, notice: 2000 } as const;

/** What is being written, as it is in the fields. */
export interface AnnouncementDraft {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  place: string;
  text: string;
  files: readonly Attachment[];
  isForAll: boolean;
  sectionIds: ReadonlySet<string>;
  asksToConfirm: boolean;
  reminderOn: string;
}

/** Whoever writes for just one section has it chosen. */
export function firstDraft({ allSections, sections }: WritesFor): AnnouncementDraft {
  const only = !allSections && sections.length === 1 ? sections : [];
  return {
    title: "", date: "", startTime: "", endTime: "", place: "", text: "", files: [],
    isForAll: false, sectionIds: new Set(only.map(({ id }) => id)), asksToConfirm: false, reminderOn: "",
  };
}

export const draftOf = (announcement: Announcement): AnnouncementDraft => ({
  title: announcement.title,
  date: announcement.date,
  startTime: announcement.startTime ?? "",
  endTime: announcement.endTime ?? "",
  place: announcement.place ?? "",
  text: announcement.text,
  files: announcement.attachments,
  isForAll: announcement.allSections,
  sectionIds: new Set(announcement.sections.map(({ id }) => id)),
  asksToConfirm: announcement.requestConfirmation,
  reminderOn: announcement.reminderOn ?? "",
});

export type AnnouncementGap =
  | "no-title" | "no-date" | "past-date" | "no-start" | "end-before-start" | "no-text" | "no-sections" | "early-reminder" | "late-reminder";
export interface MissingInAnnouncement {
  gap: AnnouncementGap;
  field: "title" | "date" | "startTime" | "endTime" | "text" | "sections" | "reminderOn";
}

/**
 * The first thing that is missing, in the order of the form. Days that went by can stay if they are the ones it had.
 * `appears` is the day it is seen for the first time: the group's today, or the one it is scheduled for.
 */
export function announcementGap(draft: AnnouncementDraft, appears: string, before?: AnnouncementDraft): MissingInAnnouncement | undefined {
  const { title, date, startTime, endTime, text, isForAll, sectionIds, reminderOn } = draft;
  if (!title.trim()) return { gap: "no-title", field: "title" };
  if (!date) return { gap: "no-date", field: "date" };
  if (date < appears && date !== before?.date) return { gap: "past-date", field: "date" };
  if (endTime && !startTime) return { gap: "no-start", field: "startTime" };
  if (endTime && endTime <= startTime) return { gap: "end-before-start", field: "endTime" };
  if (!text.trim()) return { gap: "no-text", field: "text" };
  if (!isForAll && sectionIds.size === 0) return { gap: "no-sections", field: "sections" };
  if (reminderOn > date) return { gap: "late-reminder", field: "reminderOn" };
  if (reminderOn && reminderOn <= appears && reminderOn !== before?.reminderOn) return { gap: "early-reminder", field: "reminderOn" };
  return undefined;
}

const contentOf = (draft: AnnouncementDraft) => ({
  title: draft.title.trim(),
  text: draft.text.trim(),
  allSections: draft.isForAll,
  sectionIds: draft.isForAll ? [] : [...draft.sectionIds],
  date: draft.date,
  startTime: draft.startTime || undefined,
  endTime: draft.endTime || undefined,
  place: draft.place.trim() || undefined,
  requestConfirmation: draft.asksToConfirm,
  reminderOn: draft.reminderOn || undefined,
  fileIds: draft.files.map(({ id }) => id),
});
export const newAnnouncementOf = (id: string, draft: AnnouncementDraft): NewAnnouncement => ({ id, ...contentOf(draft) });
export const editOf = (version: number, draft: AnnouncementDraft): AnnouncementEdit => ({ version, ...contentOf(draft) });

const PLAIN = ["title", "date", "startTime", "endTime", "place", "text", "asksToConfirm", "reminderOn"] as const;
const sameFiles = (a: AnnouncementDraft, b: AnnouncementDraft) => a.files.map(({ id }) => id).join() === b.files.map(({ id }) => id).join();
export const isSameDraft = (a: AnnouncementDraft, b: AnnouncementDraft) =>
  PLAIN.every((key) => (typeof a[key] === "string" ? String(a[key]).trim() === String(b[key]).trim() : a[key] === b[key])) && sameFiles(a, b) && sameSections(a, b);

/** Somebody else has saved meanwhile: what was written here stays, and the rest is as they have left it. */
export function rebased(draft: AnnouncementDraft, before: AnnouncementDraft, now: AnnouncementDraft): AnnouncementDraft {
  const own = PLAIN.filter((key) => draft[key] !== before[key]);
  const { isForAll, sectionIds } = sameSections(draft, before) ? now : draft;
  return { ...now, ...Object.fromEntries(own.map((key) => [key, draft[key]])), files: (sameFiles(draft, before) ? now : draft).files, isForAll, sectionIds };
}

// ---- When it is published

export type PublicationGap = "past-date" | "early-reminder" | "no-moment" | "past-moment" | "late-moment" | "moment-after-reminder";

/**
 * Why it cannot be published now (`at` missing) or at a time by the group's clock, `2026-11-07T09:00`. `now` is written
 * the same way.
 */
export function publicationGap({ date, reminderOn }: Pick<Announcement, "date" | "reminderOn">, now: string, at?: { day: string; time: string }): PublicationGap | undefined {
  if (!at) {
    if (date < now.slice(0, 10)) return "past-date";
    return reminderOn && reminderOn <= now.slice(0, 10) ? "early-reminder" : undefined;
  }
  if (!at.day || !at.time) return "no-moment";
  if (`${at.day}T${at.time}` <= now) return "past-moment";
  if (at.day > date) return "late-moment";
  return reminderOn && reminderOn <= at.day ? "moment-after-reminder" : undefined;
}
