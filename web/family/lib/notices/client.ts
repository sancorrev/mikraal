import { familyApi } from "../family-api";
import type { Board, FamilyAnnouncement, FamilyBoard, FamilyNotice, FamilyNotices, Notices, PageOf } from "./types";

function query({ memberId, before }: PageOf = {}) {
  const asked = new URLSearchParams({ ...(memberId ? { memberId } : {}), ...(before ? { before } : {}) }).toString();
  return asked && `?${asked}`;
}

const NOTICES = "/v1/family/notices";
const notice = (id: string) => `${NOTICES}/${encodeURIComponent(id)}`;
/** listMyNotices, viewMyNotice and markNoticeRead, as in the contract. */
export const noticesApi: Notices = {
  list: (page) => familyApi<FamilyNotices>("GET", `${NOTICES}${query(page)}`),
  view: (id) => familyApi<FamilyNotice>("GET", notice(id)),
  read: (id) => familyApi<FamilyNotice>("POST", `${notice(id)}/read`),
};

const BOARD = "/v1/family/announcements";
const announcement = (id: string) => `${BOARD}/${encodeURIComponent(id)}`;
/** listMyAnnouncements, viewMyAnnouncement, markAnnouncementRead, confirmAnnouncementReading and familyAnnouncementFileLink. */
export const boardApi: Board = {
  list: (page) => familyApi<FamilyBoard>("GET", `${BOARD}${query(page)}`),
  view: (id) => familyApi<FamilyAnnouncement>("GET", announcement(id)),
  read: (id) => familyApi<FamilyAnnouncement>("POST", `${announcement(id)}/read`),
  confirm: (id, version) => familyApi<FamilyAnnouncement>("POST", `${announcement(id)}/confirm`, { version }),
  link: (id, fileId) => familyApi<{ url: string; expiresAt: string }>("GET", `${announcement(id)}/attachments/${encodeURIComponent(fileId)}/link`),
};
