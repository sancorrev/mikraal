/** As FamilyHealthRecord, FamilyHealthChange, HealthContent and HealthAccesses in contracts/generated/family.yaml (package 07). */

/** «No» and «unanswered» are different answers and are never confused. */
export type HealthAnswer = "yes" | "no" | "unanswered";

export interface HealthAllergy {
  what: string;
  reaction?: string;
  action?: string;
}

export interface HealthMedicine {
  name: string;
  dose?: string;
  schedule?: string;
  carriesIt: boolean;
}

export interface HealthBlock {
  answer: HealthAnswer;
  /** Only with «yes». */
  details?: string;
}

export interface HealthContact {
  name: string;
  phone: string;
  relationship?: string;
}

export interface HealthExtraAnswer {
  fieldId: string;
  answer?: HealthAnswer;
  text?: string;
}

/** What the family writes, kept and shown as written. */
export interface HealthContent {
  allergies: { answer: HealthAnswer; items: HealthAllergy[] };
  medication: { answer: HealthAnswer; items: HealthMedicine[] };
  diet: HealthBlock;
  conditions: HealthBlock;
  observations: HealthBlock;
  /** In the order they are called. */
  emergencyContacts: HealthContact[];
  extraFields?: HealthExtraAnswer[];
}

/** A question the group adds to the record. */
export interface HealthFormField {
  id: string;
  label: string;
  kind: "text" | "yes-no";
}

export interface HealthChange {
  id: string;
  status: "submitted" | "approved" | "adjusted" | "rejected" | "withdrawn";
  submittedAt: string;
  submitted: HealthContent;
  /** What remained, if approved or adjusted. */
  result?: HealthContent;
  /** The paths the group changed when adjusting it. */
  changes?: string[];
  /** The group's message, shown as written. */
  familyMessage?: string;
  resolvedAt?: string;
}

export interface HealthDeclaration {
  version: string;
  language: string;
  wording: "guardian" | "adult" | "on-behalf";
  text: string;
  sha256: string;
}

export interface HealthRecord {
  memberId: string;
  approved?: { content: HealthContent; reviewedAt: string; outcome: "approved" | "adjusted" };
  pendingChange?: HealthChange;
  lastResolution?: HealthChange;
  form: { fields: HealthFormField[] };
  /** The guardians, to start the contacts from: without a phone, which the contract does not give. */
  suggestedContacts: { name: string; surnames: string; relationship?: string }[];
  declaration: HealthDeclaration;
  canSubmit: boolean;
  /** What there was cannot be read any more: the round's key was destroyed. */
  unreadable?: boolean;
}

export interface NewHealthChange {
  id: string;
  content: HealthContent;
  declaration: Omit<HealthDeclaration, "text">;
}

/** Somebody of the group opened it. The contract does not say of which section. */
export interface HealthAccess {
  at: string;
  name: string;
  surnames: string;
  position: "section_coordinator" | "group_coordinator";
}

/**
 * The health record of a child or, with `ME`, one's own. Only in memory, asked for when its screen opens. Errors are
 * `ApiError`: offline, server, missing-right, not-found, text-version-outdated, text-mismatch, invalid-request.
 */
export interface Health {
  record(whose: string, language: string): Promise<HealthRecord>;
  accesses(whose: string): Promise<HealthAccess[]>;
  /** Repeating it with the same id is the same change. Another one takes the place of the one under review. */
  send(whose: string, change: NewHealthChange): Promise<HealthChange>;
}
