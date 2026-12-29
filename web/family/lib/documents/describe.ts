import type { MessageKey } from "@mikraal/common/i18n";
import type { DocumentCount } from "../children/types";
import type { ChangeRequest, DocumentOverview, FamilyDocument, Reviewer } from "./types";

/** The blocks of a child's documents (17). The server decides the state; this only puts each one in its place. */
export type Block = "rejected" | "to-do" | "in-review" | "up-to-date" | "optional";

export function blockOf(d: FamilyDocument): Block {
  if (d.lastRejected) return "rejected";
  if (d.actionNeeded) return "to-do";
  if (d.openRequest) return "in-review";
  if (d.status === "up-to-date" || d.status === "expiring-soon") return "up-to-date";
  return d.status === "in-review" ? "in-review" : "optional";
}

/** Somebody of the family has to do something with it: whoever can, by their rights. */
export const isWaiting = (d: FamilyDocument) => Boolean(d.lastRejected) || d.actionNeeded;

/** The three numbers of the account's own documents: everything waiting is theirs to do. */
export const countOf = ({ upToDate, total, documents }: DocumentOverview): DocumentCount => ({ upToDate, total, yours: documents.filter(isWaiting).length });

export const isSigned = (d: FamilyDocument) => d.type.documentClass === "read-and-sign";

/** «la coordinación de Tropa», «la secretaría»… */
export function reviewerKey(reviewer: Reviewer, section: string | undefined): MessageKey {
  if (reviewer === "secretary") return "reviewer.secretary";
  if (reviewer === "group_coordinator") return "reviewer.group";
  return section ? "reviewer.section" : "reviewer.ownSection";
}

/** Who in the group can open it, joined as «coordinación de Tropa y del grupo» when both coordinations can. */
export function viewerKeys(visibleTo: readonly Reviewer[], section: string | undefined): MessageKey[] {
  const inSection = visibleTo.includes("section_coordinator");
  const inGroup = visibleTo.includes("group_coordinator");
  const keys: MessageKey[] = visibleTo.includes("secretary") ? ["viewer.secretary"] : [];
  if (inSection && inGroup) keys.push(section ? "viewer.sectionAndGroup" : "viewer.ownSectionAndGroup");
  else if (inSection) keys.push(section ? "viewer.section" : "viewer.ownSection");
  else if (inGroup) keys.push("viewer.group");
  return keys;
}

export interface HistoryEntry {
  id: string;
  label: MessageKey;
  at: string;
  message?: string;
}

const RESOLVED: Partial<Record<ChangeRequest["status"], MessageKey>> = {
  approved: "document.history.approved",
  adjusted: "document.history.adjusted",
  rejected: "document.history.rejected",
  withdrawn: "document.history.withdrawn",
};

/** Each request makes one line when it was sent and another when it was resolved, most recent first. */
export function historyOf(requests: readonly ChangeRequest[]): HistoryEntry[] {
  return requests
    .flatMap((r) => {
      const label = RESOLVED[r.status];
      const sent: HistoryEntry = { id: `${r.id}-sent`, label: "document.history.sent", at: r.submittedAt };
      return label && r.resolvedAt ? [{ id: r.id, label, at: r.resolvedAt, message: r.familyMessage }, sent] : [sent];
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}
