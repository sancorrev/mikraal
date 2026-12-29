import type { AnnouncementCalendar, FamilyAnnouncement, FamilyBoard, FamilyNotice, FamilyNotices, NoticeMember } from "../../notices/types";
import type { HomeBoard } from "../../home/types";
import { Problem } from "../server";
import { activeChildren, worldOf } from "./state";
import type { FakeAnnouncement, FakeChild, FakeNotice, World } from "./worlds";

/** The fake notices and board of package 11: who sees each one is worked out from the sections, as in the backend. */
const PAGE = 50;
const ZONE = "Europe/Madrid";

const receivers = (w: World): (FakeChild & { isMe: boolean })[] => [
  ...(w.holder && w.holder.groupId === w.activeGroupId ? [{ ...w.holder, isMe: true }] : []),
  ...activeChildren(w).filter((c) => c.myRights.includes("notices")).map((c) => ({ ...c, isMe: false })),
];

function audience(w: World, sectionIds: readonly string[] | undefined): NoticeMember[] {
  return receivers(w).filter((p) => !sectionIds || sectionIds.includes(p.section.id)).map(({ id, name, isMe }) => ({ id, name, isMe }));
}
const reaches = (members: readonly NoticeMember[], memberId?: string) => (memberId ? members.some((m) => m.id === memberId) : members.length > 0);

function filter(sessionId: string | undefined, memberId?: string) {
  const w = worldOf(sessionId);
  if (!w.activeGroupId) throw new Problem(409, "no-active-group");
  if (memberId && !receivers(w).some((p) => p.id === memberId)) throw new Problem(404, "not-found");
  return w;
}

function page<X extends { id: string }>(all: readonly X[], before?: string) {
  const from = before ? all.findIndex((x) => x.id === before) + 1 : 0;
  if (before && from === 0) throw new Problem(404, "not-found");
  return { some: all.slice(from, from + PAGE), hasMore: all.length > from + PAGE };
}

// --- Notices ---

const seenNotice = (w: World, n: FakeNotice): FamilyNotice => ({
  id: n.id, section: n.section, text: n.text, ...(n.sender ? { sender: n.sender } : {}), sentAt: n.sentAt, read: n.read, members: audience(w, [n.section.id]),
});
const noticesFor = (w: World, memberId?: string) =>
  w.notices.map((n) => seenNotice(w, n)).filter((n) => reaches(n.members, memberId)).sort((a, b) => b.sentAt.localeCompare(a.sentAt));

export function notices(sessionId: string | undefined, memberId?: string, before?: string): FamilyNotices {
  const all = noticesFor(filter(sessionId, memberId), memberId);
  const { some, hasMore } = page(all, before);
  return { notices: some, unread: all.filter((n) => !n.read).length, hasMore };
}
export function notice(sessionId: string | undefined, id: string, read = false): FamilyNotice {
  const w = filter(sessionId);
  const found = w.notices.find((n) => n.id === id);
  if (!found || !noticesFor(w).some((n) => n.id === id)) throw new Problem(404, "not-found");
  if (read) found.read = true;
  return seenNotice(w, found);
}

// --- Board ---

const calendarOf = (a: FakeAnnouncement): AnnouncementCalendar => ({
  title: a.title, allDay: !a.startsAt, date: a.date, ...(a.startsAt ? { startsAt: a.startsAt } : {}), ...(a.endsAt ? { endsAt: a.endsAt } : {}),
  timeZone: ZONE, ...(a.place ? { place: a.place } : {}),
});
const seenAnnouncement = (w: World, a: FakeAnnouncement): FamilyAnnouncement => ({
  id: a.id, version: a.version, title: a.title, text: a.text, allSections: !a.sections, sections: a.sections ?? [], date: a.date, pinned: a.date >= w.today,
  publishedAt: a.publishedAt, calendar: calendarOf(a), attachments: a.attachments, members: audience(w, a.sections?.map((s) => s.id)), read: a.read,
  confirmationRequested: a.confirmationRequested, ...(a.confirmed ? { confirmedAt: a.confirmed.at } : {}),
  changedSinceConfirmed: Boolean(a.confirmed && a.confirmed.version !== a.version),
});
const boardFor = (w: World, memberId?: string) => w.announcements.map((a) => seenAnnouncement(w, a)).filter((a) => reaches(a.members, memberId));

export function board(sessionId: string | undefined, memberId?: string, before?: string): FamilyBoard {
  const all = boardFor(filter(sessionId, memberId), memberId);
  const pinned = all.filter((a) => a.pinned).sort((a, b) => a.date.localeCompare(b.date));
  const { some, hasMore } = page(all.filter((a) => !a.pinned).sort((a, b) => b.date.localeCompare(a.date)), before);
  return { pinned: before ? [] : pinned, earlier: some, unread: pinned.filter((a) => !a.read).length, hasMore };
}

function stored(sessionId: string | undefined, id: string) {
  const w = filter(sessionId);
  const found = w.announcements.find((a) => a.id === id);
  if (!found || !boardFor(w).some((a) => a.id === id)) throw new Problem(404, "not-found");
  return { w, found };
}
export function announcement(sessionId: string | undefined, id: string, read = false): FamilyAnnouncement {
  const { w, found } = stored(sessionId, id);
  if (read) found.read = true;
  return seenAnnouncement(w, found);
}
export function confirm(sessionId: string | undefined, id: string, version: unknown): FamilyAnnouncement {
  const { w, found } = stored(sessionId, id);
  if (!found.confirmationRequested) throw new Problem(409, "confirmation-not-requested");
  if (version !== found.version) throw new Problem(409, "announcement-changed");
  if (found.confirmed?.version !== version) found.confirmed = { version: found.version, at: new Date().toISOString() };
  found.read = true;
  return seenAnnouncement(w, found);
}
export function attachmentLink(sessionId: string | undefined, id: string, fileId: string, origin: string) {
  if (!stored(sessionId, id).found.attachments.some((f) => f.id === fileId)) throw new Problem(404, "not-found");
  return { url: `${origin}/fake/v1/files/content`, expiresAt: new Date(Date.now() + 300_000).toISOString() };
}

/** What the home says of all this. */
export function homeBoard(sessionId: string | undefined, memberId?: string): HomeBoard {
  const w = worldOf(sessionId);
  const pinned = boardFor(w, memberId).filter((a) => a.pinned).sort((a, b) => a.date.localeCompare(b.date));
  return {
    pinned: pinned.slice(0, 3).map(({ id, title, date, read }) => ({ id, title, date, read })), pinnedTotal: pinned.length,
    unreadAnnouncements: pinned.filter((a) => !a.read).length, unreadNotices: noticesFor(w, memberId).filter((n) => !n.read).length,
  };
}
export const toConfirm = (sessionId: string | undefined, memberId?: string) =>
  boardFor(worldOf(sessionId), memberId).filter((a) => a.pinned && a.confirmationRequested && (!a.confirmedAt || a.changedSinceConfirmed));

/** What the group does meanwhile: writes something else in an announcement, or withdraws it. */
export function groupDoes(sessionId: string | undefined, { change, withdraw, text }: { change?: unknown; withdraw?: unknown; text?: unknown }) {
  const w = worldOf(sessionId);
  if (withdraw) w.announcements = w.announcements.filter((a) => a.id !== withdraw);
  const found = w.announcements.find((a) => a.id === change);
  if (found) {
    found.version++;
    found.text = typeof text === "string" ? text : `${found.text}\n\nHa cambiado.`;
  }
}
