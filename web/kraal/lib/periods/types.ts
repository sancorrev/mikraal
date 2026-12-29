import type { Schemas } from "../api/client";

export type Period = Schemas["KraalUpdatePeriod"];
export type NewPeriod = Schemas["NewUpdatePeriod"];
export type Tracking = Schemas["UpdateTracking"];
export type Confirmation = Schemas["TrackedConfirmation"];
export type PendingMember = Schemas["PendingMember"];
export type ReminderResult = Schemas["UpdateReminderResult"];

/** The periods in which the group asks the families to review their data. The server decides who manages them. */
export interface PeriodDesk {
  list(signal: AbortSignal): Promise<Period[]>;
  /** The id is the caller's: opening it again with the same one does not open another. */
  open(period: NewPeriod): Promise<Period>;
  tracking(id: string, signal?: AbortSignal): Promise<Tracking>;
  /** Everybody who has not answered. The server leaves out whoever has already had one today. */
  remind(id: string): Promise<ReminderResult>;
  close(id: string): Promise<Period>;
}
