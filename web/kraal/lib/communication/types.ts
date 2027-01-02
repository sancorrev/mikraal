import type { Schemas } from "../api/client";

export type Announcement = Schemas["KraalAnnouncement"];
export type AnnouncementDetail = Schemas["KraalAnnouncementDetail"];
export type AnnouncementList = Schemas["KraalAnnouncements"];
export type AnnouncementStatus = Schemas["AnnouncementStatus"];
export type Attachment = Schemas["AnnouncementAttachment"];
export type Confirmation = Schemas["AnnouncementConfirmation"];
export type NewAnnouncement = Schemas["NewAnnouncement"];
export type AnnouncementEdit = Schemas["AnnouncementEdit"];
/** For whom somebody writes on the board: the whole group, or only some sections. */
export type WritesFor = Schemas["AnnouncementWritesFor"];
export type SentNotice = Schemas["KraalNotice"];
export type NoticeList = Schemas["KraalNotices"];
export type NoticeAudience = Schemas["NoticeAudience"];

/** The board: what the group tells the families, with its day. Nobody sees it until it is published. */
export interface Board {
  /** Fifty at a time, the newest first: `before` is the last id there is. */
  list(ask: { status?: AnnouncementStatus; before?: string }, signal: AbortSignal): Promise<AnnouncementList>;
  one(id: string, signal: AbortSignal): Promise<AnnouncementDetail>;
  /** The id is the caller's: sending it again makes no other. */
  create(announcement: NewAnnouncement): Promise<Announcement>;
  edit(id: string, announcement: AnnouncementEdit): Promise<Announcement>;
  /** Now, or at a time by the group's clock: `2026-11-07T09:00`. */
  publish(id: string, version: number, publishAt?: string): Promise<Announcement>;
  /** It also discards a draft. */
  withdraw(id: string): Promise<Announcement>;
  /** Leaves a file ready to be attached. */
  upload(file: File): Promise<Attachment>;
  open(announcementId: string, fileId: string): Promise<Blob>;
}

/** What the scouters of a section send to its families. It goes out at once and there is no way back. */
export interface Notices {
  list(before: string | undefined, signal: AbortSignal): Promise<NoticeList>;
  one(id: string, signal: AbortSignal): Promise<SentNotice>;
  /** The sections this person writes to, and how many each one reaches. */
  audiences(signal: AbortSignal): Promise<NoticeAudience[]>;
  /** The id is the caller's: sending it again sends nothing. */
  send(notice: Schemas["NewNotice"]): Promise<SentNotice>;
}
