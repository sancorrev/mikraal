import type { SectionType } from "../groups/types";

/** As the schemas of the same name in contracts/generated/family.yaml (package 04). */
export type ForWhom = "child" | "self";
export type EnrollmentStatus = "draft" | "submitted" | "waitlisted" | "admitted" | "rejected" | "withdrawn";
export type Relationship = "mother" | "father" | "legal-guardian";

export interface EnrolledMemberData {
  name?: string;
  surnames?: string;
  /** ISO date. */
  birthDate?: string;
  /** Optional free text, as «Lucía, en Tropa». */
  siblingsInGroup?: string;
}

export interface EnrollmentGuardian {
  name: string;
  surnames: string;
  relationship?: string;
  /** Of the other guardians, to invite them. The one filling in comes from their account. */
  email?: string;
  isMe: boolean;
}

/** What the app sends. No health data and no documents: those come once there is a place. */
export interface EnrollmentDraft {
  /** UUIDv7 made by the app: saving and submitting again with it never makes a second one. */
  id: string;
  groupId: string;
  linkCode?: string;
  forWhom: ForWhom;
  member?: EnrolledMemberData;
  guardians?: EnrollmentGuardian[];
}

export interface SectionSummary {
  id: string;
  name: string;
  type: SectionType;
}

export interface Enrollment {
  id: string;
  group: { id: string; name: string };
  forWhom: ForWhom;
  status: EnrollmentStatus;
  member: EnrolledMemberData;
  roundName?: string;
  expectedSection?: SectionSummary;
  guardians: EnrollmentGuardian[];
  groupMessage?: string;
  submittedAt?: string;
  waitlistedSince?: string;
  decidedAt?: string;
  version: number;
}

/**
 * Applications of this account. Errors are `ApiError`: offline, server, enrollment-closed,
 * application-limit-reached, transition-not-allowed, enrollment-incomplete, not-found.
 */
export interface Enrollments {
  /** Creates or replaces the draft while it is still a draft. */
  save(draft: EnrollmentDraft): Promise<Enrollment>;
  /** Submitting again returns the same application. */
  submit(id: string): Promise<Enrollment>;
  view(id: string): Promise<Enrollment>;
  list(): Promise<Enrollment[]>;
}
