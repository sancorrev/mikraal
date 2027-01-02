import type { Schemas } from "../api/client";

export type Round = Schemas["KraalRound"];
export type Preview = Schemas["RenewalPreview"];
export type PreviewMember = Schemas["PreviewMember"];
export type Tracking = Schemas["RenewalTracking"];
export type TrackedMember = Schemas["TrackedMember"];
export type RenewalStatus = TrackedMember["status"];
export type NewRound = Schemas["NewRound"];
export type RoundChange = Schemas["RoundChange"];
export type ReminderResult = Schemas["RenewalReminderResult"];

/** Planning the next round and renewing into it. Only the group's coordination, except for what is said. */
export interface RoundDesk {
  list(signal: AbortSignal): Promise<Round[]>;
  /** With who would renew, while it is planned. */
  one(id: string, signal: AbortSignal): Promise<Round>;
  create(round: NewRound): Promise<Round>;
  change(id: string, change: RoundChange): Promise<Round>;
  cancel(id: string): Promise<Round>;
  setStay(id: string, memberId: string, stays: boolean): Promise<Round>;
  /** With the round as it was reviewed: nobody is told dates that were not seen. */
  openRenewal(round: Pick<Round, "id" | "version">, acceptOverCapacity: boolean): Promise<Round>;
  /** The secretary too, who only gets the figures and whoever does not go on. */
  tracking(id: string, signal: AbortSignal): Promise<Tracking>;
  /** Without members, everybody who has not finished. */
  remind(id: string, memberIds?: string[]): Promise<ReminderResult>;
  extend(id: string, renewalDeadline: string): Promise<Round>;
}
