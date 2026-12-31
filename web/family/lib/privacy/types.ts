/** As Privacy, DataExport, FamilyRightsRequest and the rest of package 14 in contracts/generated/family.yaml. */
export type DataCategory = "profile" | "documents" | "health" | "signatures" | "payments" | "activities" | "audit";

export interface RetentionRule {
  category: DataCategory;
  keepFor: number;
  unit: "rounds" | "years";
  /** `keep` stays, seen by nobody, until its term ends. */
  onErasure: "erase" | "keep";
}

export interface PrivacyPerson {
  id: string;
  name: string;
  surnames: string;
  /** The account's own record. */
  isMe: boolean;
  /** False once the withdrawal has taken effect. */
  inGroup: boolean;
  lastDay?: string;
  canAsk: boolean;
  /** When this account cannot. */
  whoCanAsk: string[];
  openRequestId?: string;
}

export interface Privacy {
  answerWithinMonths: number;
  copyAvailableHours: number;
  /** The terms are still to be validated by a professional. */
  draft: boolean;
  retention: RetentionRule[];
  people: PrivacyPerson[];
}

export type RightsMember = Pick<PrivacyPerson, "id" | "name" | "surnames" | "isMe">;

export interface DataExport {
  id: string;
  /** Without it, the whole family and the account. */
  member?: RightsMember;
  status: "preparing" | "ready" | "failed" | "expired";
  requestedAt: string;
  readyAt?: string;
  expiresAt?: string;
  size?: number;
  filesLeftOut?: number;
}

export type RightsRequestKind = "withdrawal" | "erasure";
export type RightsRequestStatus = "submitted" | "accepted" | "rejected" | "cancelled" | "completed";

export interface RightsRequest {
  id: string;
  kind: RightsRequestKind;
  status: RightsRequestStatus;
  member: RightsMember;
  submittedAt: string;
  submittedByMe: boolean;
  submittedByName?: string;
  /** Last day the group has to answer. */
  answerBy: string;
  resolvedAt?: string;
  lastDay?: string;
  /** Why the group said no, as it wrote it. */
  reason?: string;
  canCancel: boolean;
}

export interface AffectedPerson {
  id: string;
  name: string;
  isMe: boolean;
  inGroup: boolean;
  /** Nobody else would be left to answer for them. */
  onlyGuardian: boolean;
}
export interface AccountDeletionPreview {
  groups: { groupId: string; groupName: string; onlyCoordinator: boolean; people: AffectedPerson[] }[];
}

export type LegalDocument = "notice" | "privacy" | "cookies";
export interface LegalText {
  document: LegalDocument;
  version: string;
  draft: boolean;
  language: string;
  title: string;
  paragraphs: string[];
}

/** Errors are `ApiError`: offline, server, missing-right, rights-request-open, rights-request-closed, member-withdrawn, data-export-expired, data-export-not-ready, too-many-requests. */
export interface PrivacyRights {
  view(): Promise<Privacy>;
  /** The newest first. */
  copies(): Promise<DataExport[]>;
  /** Of one person or, without `memberId`, of everybody and the account. The same `id` when trying again. */
  askCopy(copy: { id: string; memberId?: string }): Promise<DataExport>;
  download(id: string): Promise<Blob>;
  /** The newest first, also those of another guardian. */
  requests(): Promise<RightsRequest[]>;
  ask(request: { id: string; memberId: string; kind: RightsRequestKind }): Promise<RightsRequest>;
  cancel(id: string): Promise<RightsRequest>;
  whatDeletingMeans(): Promise<AccountDeletionPreview>;
}
