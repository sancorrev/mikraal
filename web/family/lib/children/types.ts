import type { SectionSummary } from "../enrollment/types";

/** As Right, Child, ChildRecord and SeenGuardian in contracts/generated/family.yaml (package 03). */
export type Right = "view" | "documents" | "sign" | "pay" | "notices" | "pickup";

export interface Child {
  id: string;
  name: string;
  surnames: string;
  section?: SectionSummary;
  /** What the account can do for this child, decided by the group. */
  myRights: Right[];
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
  list(): Promise<Child[]>;
  record(id: string): Promise<ChildRecord>;
}
