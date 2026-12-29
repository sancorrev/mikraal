import type { SectionSummary } from "../enrollment/types";

/** As MyRenewal, FamilyRenewal and RenewalStepAnswer in contracts/generated/family.yaml (package 10). */
export type SavedStep = "decision" | "data" | "health" | "documents";
export type RenewalStepName = SavedStep | "consents";
export type RenewalAnswer = "continues" | "not-continuing" | "unchanged" | "changed" | "reviewed" | "later";

export interface RenewalActor {
  name: string;
  isMe: boolean;
  capacity: "guardian" | "holder" | "on-behalf";
  at: string;
}

export interface RenewalStep {
  answer: RenewalAnswer;
  /** The request that carries what changed. */
  changeRequestId?: string;
  by: RenewalActor;
}

export type ConsentAnswer = "signed" | "yes" | "no";

export interface RenewalConsent {
  documentTypeId: string;
  name: string;
  answerKind: "acknowledge" | "yes-no";
  /** Without it the renewal cannot be finished. */
  mandatory: boolean;
  versionId: string;
  wording: "guardian" | "adult" | "on-behalf";
  /** The one that counts in the new round. One of the round before never comes here. */
  answer?: ConsentAnswer;
  by?: RenewalActor;
}

export interface RenewalMember {
  member: { id: string; name: string; surnames: string };
  /** The account's own record. */
  isMe: boolean;
  from?: SectionSummary;
  to: SectionSummary;
  status: "pending" | "in_progress" | "completed" | "not_continuing";
  /** Where to go on, decided by the server. */
  currentStep: RenewalStepName | "summary";
  /** Goes back with each answer: it says what the person had in front of them. */
  version: number;
  steps: Partial<Record<SavedStep, RenewalStep>>;
  consents: RenewalConsent[];
  missing: ("decision" | "data" | "health" | "consents")[];
  canAct: boolean;
  canSign: boolean;
  canAnswerHealth: boolean;
  /** This account has opened the health record since the renewal began. */
  healthOpened: boolean;
  whoCanSign: string[];
  sharedWith: string[];
  completedAt?: string;
  completedBy?: RenewalActor;
  /** The group has already dealt with the withdrawal: nothing can be changed. */
  withdrawn: boolean;
}

export interface RenewalText {
  versionId: string;
  wording: RenewalConsent["wording"];
  language: string;
  text: string;
  /** Digest of `text`, sent back when signing. */
  sha256: string;
}

export interface FamilyRenewal {
  roundId: string;
  /** «2027–28». */
  roundName: string;
  validFrom: string;
  validTo: string;
  /** ISO day, the last one. */
  deadline: string;
  /** False once the deadline has passed. */
  open: boolean;
  members: RenewalMember[];
  texts: RenewalText[];
}

export interface RenewalSignature {
  /** UUIDv7 made by the app: signing again with it never makes a second one. */
  id: string;
  versionId: string;
  language: string;
  wording: string;
  sha256: string;
  /** Only and always for `yes-no`. */
  answer?: "yes" | "no";
}

export type StepAnswer =
  | { step: SavedStep; answer: RenewalAnswer; changeRequestId?: string }
  | { step: "consents"; signatures: RenewalSignature[] };

/**
 * Errors are `ApiError`: offline, server, not-found, missing-right, renewal-changed, renewal-closed,
 * renewal-already-completed, renewal-incomplete, member-withdrawn, health-record-not-opened, text-version-outdated.
 */
export interface Renewals {
  /** Nothing if the group has no renewal open, or nobody of the family renews. */
  mine(language: string): Promise<FamilyRenewal | undefined>;
  save(memberId: string, version: number, answer: StepAnswer): Promise<RenewalMember>;
  complete(memberId: string): Promise<RenewalMember>;
}
