import type { SectionSummary } from "../enrollment/types";

/** As NoticeMember, NoticeSender, FamilyNotice, FamilyAnnouncement and their pages in contracts/generated/family.yaml (package 11). */
export interface NoticeMember {
  id: string;
  name: string;
  isMe: boolean;
}

export interface FamilyNotice {
  id: string;
  section: SectionSummary;
  /** Written by a person: only ever painted as text. */
  text: string;
  sender?: { name: string; surnames: string };
  sentAt: string;
  read: boolean;
  members: NoticeMember[];
}
export interface FamilyNotices {
  notices: FamilyNotice[];
  /** All the unread ones, not only this page's. */
  unread: number;
  hasMore: boolean;
}

export interface AnnouncementCalendar {
  title: string;
  allDay: boolean;
  /** ISO date. */
  date: string;
  startsAt?: string;
  endsAt?: string;
  /** The group's. */
  timeZone: string;
  place?: string;
}
export interface AnnouncementAttachment {
  id: string;
  name: string;
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  size: number;
}
export interface FamilyAnnouncement {
  id: string;
  /** Of its content. Goes back in the confirmation. */
  version: number;
  title: string;
  /** Written by a person: only ever painted as text. */
  text: string;
  allSections: boolean;
  sections: SectionSummary[];
  /** ISO date. It is pinned until this day ends in the group's zone. */
  date: string;
  pinned: boolean;
  publishedAt: string;
  calendar: AnnouncementCalendar;
  attachments: AnnouncementAttachment[];
  members: NoticeMember[];
  read: boolean;
  confirmationRequested: boolean;
  confirmedAt?: string;
  /** What was confirmed was an earlier content. */
  changedSinceConfirmed: boolean;
}
export interface FamilyBoard {
  /** The soonest first. */
  pinned: FamilyAnnouncement[];
  /** Those already past, the newest first. */
  earlier: FamilyAnnouncement[];
  /** Pinned and not read. */
  unread: number;
  hasMore: boolean;
}

/** `memberId` leaves only what is for one person; `before` is the last one of the page before. */
export interface PageOf {
  memberId?: string;
  before?: string;
}

/** Notices of the sections. Reading one is said apart, and only for this account. */
export interface Notices {
  list(page?: PageOf): Promise<FamilyNotices>;
  view(id: string): Promise<FamilyNotice>;
  read(id: string): Promise<FamilyNotice>;
}

/** The group's board. Errors: not-found (also withdrawn), announcement-changed, confirmation-not-requested. */
export interface Board {
  list(page?: PageOf): Promise<FamilyBoard>;
  view(id: string): Promise<FamilyAnnouncement>;
  read(id: string): Promise<FamilyAnnouncement>;
  confirm(id: string, version: number): Promise<FamilyAnnouncement>;
  /** An address for a few minutes. */
  link(id: string, fileId: string): Promise<{ url: string; expiresAt: string }>;
}
