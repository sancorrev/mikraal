import type { FamilySignature } from "../signatures/types";

/** As FamilyDocument, FamilyDocumentDetail, FamilyChangeRequest and FileUpload in contracts/generated/family.yaml (package 05). */
export type DocumentStatus = "missing" | "in-review" | "up-to-date" | "expiring-soon" | "expired";
export type Reviewer = "section_coordinator" | "secretary" | "group_coordinator";

export interface DocumentFile {
  id: string;
  name: string;
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  size: number;
}

export interface DocumentContent {
  files: DocumentFile[];
  expiresOn?: string;
}

export interface ChangeRequest {
  id: string;
  memberId: string;
  documentTypeId: string;
  status: "submitted" | "approved" | "adjusted" | "rejected" | "withdrawn";
  submittedAt: string;
  submitted: DocumentContent;
  /** What remained, if approved or adjusted. */
  result?: DocumentContent;
  /** The group's reason or comment, shown as written. */
  familyMessage?: string;
  resolvedAt?: string;
}

export interface FamilyDocumentType {
  id: string;
  name: string;
  explanation: string;
  /** `provide`, `read-and-sign` or `form`; another one is shown as a generic document. */
  documentClass: string;
  category: "medical" | "administrative";
  validity: "round" | "expiry-date" | "permanent";
  mandatory: boolean;
  requiresSignature: boolean;
  answerKind?: "acknowledge" | "yes-no";
}

export interface FamilyDocument {
  type: FamilyDocumentType;
  status: DocumentStatus;
  actionNeeded: boolean;
  requested: boolean;
  counts: boolean;
  expiresOn?: string;
  openRequest?: ChangeRequest;
  /** The last request, if it was rejected and nothing newer was sent. */
  lastRejected?: ChangeRequest;
  signature?: FamilySignature;
}

export interface DocumentOverview {
  memberId: string;
  upToDate: number;
  total: number;
  /** What needs action, first. */
  documents: FamilyDocument[];
}

export interface FamilyDocumentDetail {
  document: FamilyDocument;
  reviewer: Reviewer;
  visibleTo: Reviewer[];
  current?: { content: DocumentContent; approvedAt: string; outcome: "approved" | "adjusted" };
  /** Most recent first. */
  history: ChangeRequest[];
  signatures?: FamilySignature[];
}

export interface NewChangeRequest {
  /** UUIDv7 made by the app: sending again with it never makes a second one. */
  id: string;
  memberId: string;
  documentTypeId: string;
  /** The pages, in order. */
  fileIds: string[];
  /** Only and always for types with an expiry date. */
  expiresOn?: string;
}

export interface NewFile {
  id: string;
  memberId: string;
  documentTypeId: string;
  mimeType: string;
  size: number;
  name: string;
}

export interface FileUpload {
  id: string;
  /** Never logged nor kept. */
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresAt: string;
}

/** Looking at the documents of a child, by their id, or of the account's own record, with `ME`. Errors are `ApiError`: offline, server, missing-right, not-found. */
export interface Documents {
  of(whose: string): Promise<DocumentOverview>;
  detail(whose: string, typeId: string): Promise<FamilyDocumentDetail>;
  /** An address to open one file, for a few minutes. It is recorded on the server: only when the person asks for it. */
  link(fileId: string): Promise<{ url: string; expiresAt: string }>;
}

/**
 * Delivering a document. More errors: file-type-not-allowed, file-too-large, file-not-uploaded, file-not-available,
 * expiry-date-required, document-already-expired, document-type-archived, change-request-already-resolved.
 */
export interface Deliveries {
  startUpload(file: NewFile): Promise<FileUpload>;
  submit(request: NewChangeRequest): Promise<ChangeRequest>;
  withdraw(requestId: string): Promise<ChangeRequest>;
}
