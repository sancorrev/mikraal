import type { Schemas } from "../api/client";

export type HealthContent = Schemas["HealthContent"];
export type HealthAnswer = Schemas["HealthAnswer"];
export type HealthField = Schemas["HealthFormField"];
export type HealthContact = Schemas["HealthContact"];
export type HealthChange = Schemas["KraalHealthChange"];
export type HealthChangeSummary = Schemas["HealthChangeSummary"];
export type HealthRecord = Schemas["KraalHealthRecord"];
export type HealthAdjustment = Schemas["HealthAdjustment"];

/** A change as it is reviewed: what it says and the questions of the group, without which the answers have no name. */
export interface OpenedChange {
  change: HealthChange;
  fields: readonly HealthField[];
}

/**
 * What the kraal does with the changes of the health records. The list has no health data. `open` does, and the server
 * writes it down each time: it is called once for each time somebody presses, and never by itself.
 */
export interface HealthDesk {
  inbox(signal: AbortSignal): Promise<HealthChangeSummary[]>;
  open(id: string, signal: AbortSignal): Promise<OpenedChange>;
  /** None of them gives back the content the server answers with: nobody needs it any more. */
  approve(id: string): Promise<void>;
  adjust(id: string, adjustment: HealthAdjustment): Promise<void>;
  reject(id: string, familyMessage: string): Promise<void>;
}

/** The approved record of somebody. As with the changes, each reading is written down and the family sees it. */
export interface HealthRecords {
  open(memberId: string, signal: AbortSignal): Promise<HealthRecord>;
}
