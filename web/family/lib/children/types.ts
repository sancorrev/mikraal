import type { SectionSummary } from "../enrollment/types";

/** As Right, MyChildren, Child, ChildRecord and SeenGuardian in contracts/generated/family.yaml (package 03). */
export type Right = "view" | "documents" | "sign" | "pay" | "notices" | "pickup";

export interface Child {
  id: string;
  name: string;
  surnames: string;
  section?: SectionSummary;
  /** What the account can do for this child, decided by the group. */
  myRights: Right[];
  /** Missing without the right to see the record, and when it could not be worked out. */
  documents?: DocumentCount;
}

/** How somebody's documents are, in three numbers. */
export interface DocumentCount {
  upToDate: number;
  total: number;
  /** Those the account has to deliver or sign now. */
  yours: number;
}

export interface MyChildren {
  children: Child[];
  /** What could not be worked out: `documents`. */
  unavailable?: string[];
}

export interface SeenGuardian {
  personId: string;
  name: string;
  surnames: string;
  relationship?: string;
  rights: Right[];
  isMe: boolean;
}

export interface ChildRecord extends Child {
  /** ISO date. */
  birthDate: string;
  /** Name of the first round. */
  inGroupSince?: string;
  adult: boolean;
  managedByHolder: boolean;
  guardians: SeenGuardian[];
  authorizedToPickUp: { personId: string; name: string; surnames: string }[];
  address?: { line: string; postalCode: string; municipality: string; province?: string };
  phone?: string;
  school?: string;
  pendingDataFields?: string[];
  version: number;
}

/** The account's children in the active group. Errors are `ApiError`: offline, server, missing-right, not-found. */
export interface Children {
  list(): Promise<MyChildren>;
  record(id: string): Promise<ChildRecord>;
}
