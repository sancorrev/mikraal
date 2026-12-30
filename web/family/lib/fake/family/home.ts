import type { FamilyHome, HomeInReview, HomeMember, HomePendingItem } from "../../home/types";
import { list as enrollments } from "../enrollments";
import { Problem } from "../server";
import { activitiesToAnswer } from "./activities";
import { homeBoard, toConfirm } from "./board";
import { openChangeOf } from "./data-changes";
import { documentOf } from "./documents";
import { pendingOf } from "./health";
import { paymentsForHome } from "./payments";
import { renewal } from "./renewal";
import { updatePeriods } from "./update-periods";
import { activeChildren, myName, personWith, worldOf } from "./state";

/** What each kind weighs in the queue of the example. The real order is the backend's. */
const ORDER = ["activity-place-offered", "renewal", "update-confirmation", "payment-rejected", "document-rejected", "document-expired", "signature-pending", "activity-to-sign", "activity-to-sign-again", "payment-to-send", "reading-confirmation", "document-missing", "enrollment-draft"];

/** viewFamilyHome: from the real state each time, joining the same document of several children in one row. */
export function home(sessionId: string | undefined, memberId?: string): FamilyHome {
  const w = worldOf(sessionId);
  const own = w.activeGroupId && w.holder?.groupId === w.activeGroupId ? [personWith(w, w.holder.id)] : [];
  const isMe = (c: { id: string }) => c.id === w.holder?.id;
  const all = [...own, ...activeChildren(w).filter((c) => c.myRights.some((r) => r !== "notices" && r !== "pickup"))];
  if (memberId && !all.some((c) => c.id === memberId)) throw new Problem(404, "not-found");
  const rows = new Map<string, HomePendingItem>();
  const inGroupHands: HomeInReview[] = [];

  if (!w.failing.includes("documents")) {
    for (const child of all.filter((c) => !memberId || c.id === memberId)) {
      const member: HomeMember = { id: child.id, name: child.name, isMe: isMe(child) };
      for (const type of w.types) {
        const d = documentOf(w, child, type);
        const reference = { id: type.id, name: type.name };
        const signing = type.documentClass === "read-and-sign";
        const screen = signing ? "signature" : "document";
        const target = { screen, memberIds: [child.id], referenceId: type.id, forMe: isMe(child) };
        if (d.openRequest) inGroupHands.push({ kind: "document-in-review", members: [member], reference, since: d.openRequest.submittedAt, target });
        if (!(d.actionNeeded || d.lastRejected) || !child.myRights.includes(signing ? "sign" : "documents")) continue;
        const kind = signing ? "signature-pending" : d.lastRejected ? "document-rejected" : d.status === "expired" ? "document-expired" : "document-missing";
        // What is one's own is never joined with the children's.
        const key = `${kind}/${type.id}/${isMe(child)}`;
        const same = rows.get(key);
        if (same) {
          same.members.push(member);
          same.target.memberIds.push(child.id);
          same.members.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
        } else rows.set(key, { kind, members: [member], reference, deadline: null, overdue: false, mandatory: true, since: null, target });
      }
    }
  }
  for (const child of all.filter((c) => (!memberId || c.id === memberId) && c.myRights.includes("view"))) {
    const change = pendingOf(w, child);
    // Never what it says: only that there is one.
    const target = { screen: "health", memberIds: [child.id], referenceId: null, forMe: isMe(child) };
    const asked = openChangeOf(w, child);
    const members = [{ id: child.id, name: child.name, isMe: isMe(child) }];
    if (asked) inGroupHands.push({ kind: "data-change-in-review", members, reference: null, since: asked.submittedAt, target: { ...target, screen: "data-change", referenceId: asked.id } });
    if (change) inGroupHands.push({ kind: "health-in-review", members, reference: null, since: change.submittedAt, target });
  }
  for (const period of updatePeriods(sessionId).updatePeriods) {
    const left = period.members.filter((m) => m.canConfirm && !m.confirmation && (!memberId || m.member.id === memberId));
    if (left.length === 0) continue;
    const members = left.map((m) => ({ id: m.member.id, name: m.member.name, isMe: m.isMe }));
    const target = { screen: "update-period", memberIds: left.map((m) => m.member.id), referenceId: period.id, forMe: left.every((m) => m.isMe) };
    rows.set(period.id, { kind: "update-confirmation", members, reference: null, deadline: period.deadline, overdue: false, mandatory: false, since: period.openedAt, target });
  }
  const renewing = renewal(sessionId).renewal;
  const unfinished = renewing?.open ? renewing.members.filter((m) => m.canAct && (m.status === "pending" || m.status === "in_progress") && (!memberId || m.member.id === memberId)) : [];
  if (renewing && unfinished.length > 0) {
    const members = unfinished.map((m) => ({ id: m.member.id, name: m.member.name, isMe: m.isMe }));
    const target = { screen: "renewal", memberIds: unfinished.map((m) => m.member.id), referenceId: renewing.roundId, forMe: unfinished.every((m) => m.isMe) };
    rows.set(renewing.roundId, { kind: "renewal", members, reference: null, deadline: renewing.deadline, overdue: false, mandatory: true, since: null, target });
  }
  if (!w.failing.includes("activities")) for (const item of activitiesToAnswer(sessionId, memberId)) rows.set(`${item.kind}/${item.reference?.id}/${item.target.forMe}`, item);
  if (!w.failing.includes("payments")) {
    const { pending, inReview } = paymentsForHome(sessionId, memberId);
    for (const item of pending) rows.set(item.target.referenceId!, item);
    inGroupHands.push(...inReview);
  }
  if (!w.failing.includes("board")) {
    for (const a of toConfirm(sessionId, memberId)) {
      const target = { screen: "announcement", memberIds: a.members.map((m) => m.id), referenceId: a.id, forMe: a.members.every((m) => m.isMe) };
      rows.set(a.id, { kind: "reading-confirmation", members: a.members, reference: { id: a.id, name: a.title }, deadline: a.date, overdue: false, mandatory: false, since: a.publishedAt, target });
    }
  }
  if (!w.failing.includes("enrollments") && !memberId) {
    for (const e of enrollments(sessionId).enrollments) {
      const members = [{ id: null, name: e.member.name ?? null, isMe: e.forWhom === "self" }];
      const reference = { id: e.id, name: e.group.name };
      const target = { screen: "enrollment", memberIds: [], referenceId: e.id, forMe: false };
      if (e.status === "draft") rows.set(e.id, { kind: "enrollment-draft", members, reference, deadline: null, overdue: false, mandatory: false, since: null, target });
      if (e.status === "submitted" || e.status === "waitlisted") inGroupHands.push({ kind: "enrollment-in-review", members, reference, since: e.submittedAt ?? "", target });
    }
  }
  const items = [...rows.values()].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  const complete = w.failing.length === 0;
  const group = w.groups.find((g) => g.id === w.activeGroupId);
  return {
    greetingName: myName(sessionId).name || null,
    group: group ?? null,
    people: all.map((c) => ({ id: c.id, name: c.name, isMe: isMe(c) })),
    showSelector: all.length > 1,
    selectedMemberId: memberId ?? null,
    pending: { total: items.length, items },
    inGroupHands: inGroupHands.sort((a, b) => a.since.localeCompare(b.since)),
    board: w.activeGroupId && !w.failing.includes("board") ? homeBoard(sessionId, memberId) : null,
    complete,
    unavailable: w.failing,
    upToDate: complete && items.length === 0,
    generatedAt: new Date().toISOString(),
  };
}
