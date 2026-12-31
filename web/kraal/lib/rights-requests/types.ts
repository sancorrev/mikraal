import type { Schemas } from "../api/client";

/** What a family asks about leaving the group and about its data. */
export type RightsRequest = Schemas["RightsRequest"];
export type RightsRequestDetail = Schemas["RightsRequestDetail"];
export type WithdrawalSummary = Schemas["WithdrawalSummary"];
export type KeptData = Schemas["KeptData"];

export interface RightsDesk {
  open(signal: AbortSignal): Promise<RightsRequest[]>;
  /** The newest first; `before` is the last one of the previous page. */
  closed(signal: AbortSignal, before?: string): Promise<{ requests: RightsRequest[]; hasMore: boolean }>;
  one(id: string, signal?: AbortSignal): Promise<RightsRequestDetail>;
  /** `lastDay` only while the member is in the group. A deletion cannot be undone. */
  accept(id: string, lastDay?: string): Promise<RightsRequestDetail>;
  reject(id: string, reason: string): Promise<RightsRequestDetail>;
  /** What leaving that day closes and what is kept. Without a day, today. */
  summary(memberId: string, lastDay: string | undefined, signal: AbortSignal): Promise<WithdrawalSummary>;
  /** Without the family having asked for it. The same `id` when trying again. */
  withdraw(memberId: string, withdrawal: { id: string; lastDay: string }): Promise<unknown>;
}
