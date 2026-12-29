import type { ChildRecord } from "../children/types";

/** As FamilyDataChanges, FamilyDataChange, NewDataChange and MemberData in contracts/generated/family.yaml (package 08). */
export type DataField = "name" | "surnames" | "birthDate" | "address" | "phone" | "school";

export type Address = NonNullable<ChildRecord["address"]>;

/** What changes by request. In a change only the listed fields count; one listed without a value is cleared. */
export interface MemberData {
  name?: string;
  surnames?: string;
  /** ISO date. */
  birthDate?: string;
  address?: Address;
  phone?: string;
  school?: string;
}

export interface FieldDecision {
  field: DataField;
  decision: "approve" | "reject";
  /** For the family. Only when rejected. */
  reason?: string;
}

export interface DataChange {
  id: string;
  status: "submitted" | "approved" | "adjusted" | "rejected" | "withdrawn";
  fields: DataField[];
  before: MemberData;
  /** What the family sent, kept also when rejected. */
  value: MemberData;
  decisions: FieldDecision[];
  submittedAt: string;
  submittedBy: { name: string; isMe: boolean };
  resolvedAt?: string;
}

export interface DataChanges {
  /** The open one first, then the last ones resolved. */
  changeRequests: DataChange[];
  /** What the record says now. */
  current?: MemberData;
  schoolAsked: boolean;
}

export interface NewDataChange {
  id: string;
  fields: DataField[];
  before: MemberData;
  value: MemberData;
}

/**
 * Asking to change somebody's data, by the place of their record. A new request takes the place of the open one.
 * Errors are `ApiError`: offline, server, missing-right, not-found, invalid-request.
 */
export interface DataChangesApi {
  of(whose: string): Promise<DataChanges>;
  send(whose: string, change: NewDataChange): Promise<DataChange>;
}
